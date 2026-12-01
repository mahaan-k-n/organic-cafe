// Stand-in for the `pg` client in the browser build: the same Pool / client calls, answered by PGlite (Postgres compiled
// to WebAssembly, running in the page). PGlite has one connection, so a transaction holds it; other queries wait for it.
import type { PGlite } from '@electric-sql/pglite';

type Res = { rows: any[]; rowCount: number; fields: Array<{ name: string }> };
let db: PGlite | null = null;
export function usePGlite(p: PGlite) { db = p; }

let held: Promise<void> = Promise.resolve();   // the open transaction, if any
let inTx = false;

async function run(text: string, params?: unknown[]): Promise<Res> {
  if (!db) throw new Error('database not started');
  const vals = params?.map((v) => (v instanceof Uint8Array ? v : v));
  const r = params && params.length ? await db.query(text, vals as any[]) : await multi(text);
  // pg counts the rows a SELECT returns; PGlite says 0 affected for a SELECT, so returned rows win when there are any
  return { rows: r.rows as any[], rowCount: r.rows.length || ((r as any).affectedRows ?? 0), fields: (r as any).fields ?? [] };
}
async function multi(text: string) {   // a statement without parameters may be a whole migration file
  const all = await db!.exec(text);
  return all[all.length - 1] ?? { rows: [], affectedRows: 0, fields: [] };
}

class Client {
  private done = false;
  private free: () => void;
  constructor(free: () => void) { this.free = free; }
  query(text: string | { text: string; values?: unknown[] }, params?: unknown[]) {
    return typeof text === 'string' ? run(text, params) : run(text.text, text.values);
  }
  release() { if (this.done) return; this.done = true; inTx = false; this.free(); }
}

export class Pool {
  constructor(_o?: unknown) {}
  on() { return this; }
  async connect(): Promise<Client> {
    let free!: () => void;
    const prev = held; held = new Promise<void>((r) => (free = r));
    await prev; inTx = true;
    return new Client(free);
  }
  async query(text: string | { text: string; values?: unknown[] }, params?: unknown[]): Promise<Res> {
    // Code inside a transaction sometimes reads through the pool. Waiting for the transaction would never end, so after a
    // short wait the query runs on the one connection (inside the open transaction, like a read on the same client).
    if (inTx) await Promise.race([held, new Promise((r) => setTimeout(r, 40))]);
    return typeof text === 'string' ? run(text, params) : run(text.text, text.values);
  }
  async end() {}
}
export default { Pool };
