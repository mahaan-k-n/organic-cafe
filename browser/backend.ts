// The TOCB server, running inside the page. The route handlers, rules, prices and database schema are the real ones from
// src/ (the same code the tests check); Postgres is PGlite, kept in this browser's storage. The screens talk to it through
// window.TOCB instead of the network: request() for the API, stream() for the live updates the real server sends over SSE.
import { PGlite } from '@electric-sql/pglite';
import { usePGlite, Pool } from './pg.ts';
import { loadConfig } from '../src/config.ts';
import { migrate } from '../src/migrate.ts';
import { ensureOwner, seedMenu } from '../src/seed.ts';
import { seedDemo } from '../src/demo-data.ts';
import { buildApp } from '../src/app.ts';
import { signPlace } from '../src/qr.ts';
import type { Writer } from './fastify.ts';
import { EventEmitter } from 'events';

const DB_NAME = 'idb://tocb-demo-v1';
const JAR_KEY = 'tocb.demo.cookies';
const SECRET = 'tocb-browser-demo-qr-secret-0001';   // a demo in one browser: the table codes only need to be stable here

type Step = (msg: string, pct: number) => void;
type Resp = { status: number; headers: Record<string, string>; body: string };

let jar: Record<string, string> = {};
try { jar = JSON.parse(localStorage.getItem(JAR_KEY) || '{}'); } catch { jar = {}; }
const saveJar = () => { try { localStorage.setItem(JAR_KEY, JSON.stringify(jar)); } catch { /* private mode: the login lasts this visit */ } };

export async function boot(opts: { wasmUrl: string; dataUrl: string; onStep?: Step; fresh?: boolean }) {
  const step: Step = opts.onStep ?? (() => {});
  step('Loading the database engine', 5);
  const [wasm, data] = await Promise.all([
    fetch(opts.wasmUrl).then((r) => { if (!r.ok) throw new Error('database engine missing'); return r.arrayBuffer(); }).then((b) => WebAssembly.compile(b)),
    opts.dataUrl.endsWith('.js')
      ? import(/* @vite-ignore */ opts.dataUrl).then((m: { DATA: string }) => new Blob([Uint8Array.from(atob(m.DATA), (c) => c.charCodeAt(0))]))
      : fetch(opts.dataUrl).then((r) => { if (!r.ok) throw new Error('database files missing'); return r.blob(); }),
  ]);
  step('Starting Postgres in this browser', 35);
  let lite: PGlite, kept = true;
  try {
    if (opts.fresh) await deleteDb();
    lite = new PGlite(DB_NAME, { wasmModule: wasm, fsBundle: data, relaxedDurability: true } as any); await lite.waitReady;
  } catch (e) {   // no IndexedDB (private window, blocked storage): run in memory for this visit
    console.warn('TOCB: storage unavailable, running in memory', e); kept = false;
    lite = new PGlite({ wasmModule: wasm, fsBundle: data } as any); await lite.waitReady;
  }
  usePGlite(lite);
  const db = new Pool() as any;
  const isNew = !(await db.query("select to_regclass('public.menu_item') is not null as ok")).rows[0].ok;
  step(isNew ? 'Creating the café: tables, menu and sample data' : 'Opening the café', 60);
  await migrate(db);
  if (isNew) { await seedMenu(db); await ensureOwner(db, 'owner', 'Owner', '482916'); await seedDemo(db); }
  const config = { ...loadConfig({ NODE_ENV: 'development', LOG_LEVEL: 'silent', QR_SECRET: SECRET, GUEST_ORDERS_PER_MINUTE: '1000', LOGIN_PER_MINUTE: '1000', PUBLIC_PER_MINUTE: '100000', STREAM_CHECK_MS: '20000' }) };
  const app: any = await buildApp(db, config);
  step('Ready', 100);

  const keep = (out: { cookies: Array<{ name: string; value: string; clear: boolean }> }) => {
    if (!out.cookies.length) return;
    for (const c of out.cookies) { if (c.clear) delete jar[c.name]; else jar[c.name] = c.value; }
    saveJar();
  };
  const noWrite: Writer = { writeHead() {}, write() {}, end() {} };

  return {
    persistent: kept,
    /** One API call, answered by the real route. */
    async request(method: string, url: string, body?: unknown): Promise<Resp> {
      const out = await app.handle({ method, url, body, cookies: { ...jar } }, noWrite);
      if (!out) return { status: 500, headers: {}, body: '' };
      keep(out);
      return { status: out.status, headers: { ...out.headers, date: new Date().toUTCString() }, body: out.body };
    },
    /** A live stream (the real SSE route), parsed into events. Returns close(). */
    stream(url: string, on: (event: string, data: string) => void, onError?: (status: number) => void) {
      const close = new EventEmitter(); let buf = '', closed = false;
      const raw: Writer & { close: EventEmitter } = {
        close,
        writeHead() {},
        write(chunk: string) {
          buf += chunk;
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i); buf = buf.slice(i + 2);
            let ev = 'message', data = '';
            for (const line of block.split('\n')) { if (line.startsWith('event: ')) ev = line.slice(7); else if (line.startsWith('data: ')) data += line.slice(6); }
            if (data && !closed) setTimeout(() => on(ev, data), 0);
          }
        },
        end() { closed = true; },
      };
      void app.handle({ method: 'GET', url, cookies: { ...jar } }, raw).then((out: any) => { if (out && onError) onError(out.status); });
      return () => { if (!closed) { closed = true; close.emit('close'); } };
    },
    /** The signed code printed on a table's sticker; the phone screen uses it as if it had been scanned. */
    token: (place: string) => signPlace(place, SECRET),
    async places() { return (await db.query('select id, label, kind from place where active order by kind, id')).rows as Array<{ id: string; label: string; kind: string }>; },
    signedIn: () => !!jar.tocb_sid,
    async reset() { try { await lite.close(); } catch { /* closing anyway */ } await deleteDb(); jar = {}; saveJar(); },
  };
}

function deleteDb() {
  return new Promise<void>((res) => {
    try { const r = indexedDB.deleteDatabase('/pglite/' + DB_NAME.slice(6)); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch { res(); }
  });
}
