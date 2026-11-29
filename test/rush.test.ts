import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { start } from './helpers.ts';
import type { Harness } from './helpers.ts';
import { signPlace } from '../src/qr.ts';
import { forecast, rushScore } from '../src/rush.ts';

let h: Harness; let owner: string, chef: string, waiter: string, cashier: string;
before(async () => {
  h = await start(); owner = await h.login('owner', '482916');
  for (const [handle, role, pin] of [['chef', 'kitchen', '615243'], ['asha', 'waiter', '739402'], ['bala', 'billing', '358019']] as const)
    assert.equal((await h.req('POST', '/api/staff', { cookie: owner, body: { handle, name: handle, role, pin } })).status, 201);
  chef = await h.login('chef', '615243'); waiter = await h.login('asha', '739402'); cashier = await h.login('bala', '358019');
});
after(async () => { await h.stop(); });

const code = (p: string) => signPlace(p, h.app.config.qrSecret);
let n = 0; const key = () => `rush-test-${Date.now()}-${++n}`;
const clear = async () => { await h.db.query("update orders set status='cancelled' where status in ('new','cooking','ready','served')"); };

test('rush score: formula cases', () => {
  const z = { q: 0, used: 0, tables: 8, bays: 0, nBays: 6, waiting: 0 };
  assert.deepEqual(rushScore(z), { score: 0, level: 'quiet', projected: 0, projectedLevel: 'quiet' });
  assert.equal(rushScore({ ...z, q: 15, used: 8, bays: 6, waiting: 1 }).score, 100);
  assert.deepEqual([rushScore({ ...z, q: 7.5, used: 4, bays: 3 }).score, rushScore({ ...z, q: 7.5, used: 4, bays: 3 }).level], [50, 'busy']);   // 30 + 14 + 6
  assert.equal(rushScore({ ...z, waiting: 1 }).score, 8);
  assert.equal(rushScore({ ...z, q: 10 }).level, 'steady'); assert.equal(rushScore({ ...z, q: 15 }).level, 'busy'); assert.equal(rushScore({ ...z, q: 15, used: 6 }).level, 'slammed');
  assert.equal(rushScore({ ...z, q: 15, used: 8, bays: 6 }).level, 'slammed');
  assert.equal(rushScore({ ...z, q: 3 }).projected, 12);                                                // no buses: the projection is the present
  const t = { ...z, nBays: 0 };                                                                         // TOCB: no bays, tables carry their share
  assert.equal(rushScore({ ...t, used: 8 }).score, 40); assert.equal(rushScore({ ...t, q: 15, used: 8 }).score, 100); assert.equal(rushScore({ ...t, used: 4 }).score, 20);
});

test('forecast matches the prototype for every weekday and closing time', () => {
  const src = fs.readFileSync(new URL('../web/core.js', import.meta.url), 'utf8');
  const store: Record<string, string> = {}; const win: any = { localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } } };
  win.window = win; win.addEventListener = () => {}; win.BroadcastChannel = class { postMessage() {} addEventListener() {} };
  vm.runInNewContext(src, { ...win, document: {}, location: { search: '' }, console, Date, Math, JSON, setTimeout, setInterval: () => 0, clearInterval() {} });
  for (const ban of [19, 20, 21, 22]) { win.KC.setting('banStart', ban); for (let d = 0; d < 7; d++) assert.equal(JSON.stringify(forecast(d, ban)), JSON.stringify(win.KC.forecast(d)), `ban ${ban} day ${d}`); }
});

test('rush meter endpoints: public is trimmed, staff is full, and load raises the score', async () => {
  await clear();
  const quiet = (await h.req('GET', '/api/staff/rush', { cookie: chef })).body;
  assert.equal(quiet.level, 'quiet'); assert.equal(quiet.tables, 8); assert.equal(quiet.bays, 6);
  for (const p of ['T01', 'T02', 'T03', 'T04', 'P1', 'P2']) for (let i = 0; i < 2; i++) await h.req('POST', '/api/orders', { body: { t: code(p), idem: key(), mode: 'dine', items: [{ id: 'vbiryani', qty: 3 }, { id: 'masala', qty: 2 }] } });
  const busy = (await h.req('GET', '/api/staff/rush', { cookie: chef })).body;
  assert.ok(busy.score > quiet.score + 25, JSON.stringify(busy)); assert.equal(busy.tablesUsed, 4); assert.equal(busy.baysUsed, 2); assert.ok(busy.wait > quiet.wait);
  const pub = await h.req('GET', '/api/rush');
  assert.deepEqual(Object.keys(pub.body).sort(), ['backlog', 'level', 'score', 'wait']);
  assert.equal((await h.req('GET', '/api/staff/rush')).status, 401);
  const f = await h.req('GET', '/api/staff/forecast?day=6', { cookie: cashier });
  assert.equal(f.status, 200); assert.equal(f.body.hours.length, 16); assert.equal(f.body.basis, 'model');
  assert.equal((await h.req('GET', '/api/staff/forecast?day=9', { cookie: cashier })).status, 400);
  assert.equal((await h.req('GET', '/api/staff/forecast', { cookie: waiter })).status, 403);
});
