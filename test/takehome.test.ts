// TOCB take it home: shop goods the owner adds, and "Leaving Mysore?" pre-orders that are billed at pickup.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.ts';
import type { Harness } from './helpers.ts';
import { MENU_FILE } from '../src/seed.ts';
import { signPlace } from '../src/qr.ts';

let h: Harness; let owner: string; let waiter: string;
before(async () => {
  h = await start({ menu: MENU_FILE }); owner = await h.login('owner', '482916');
  await h.req('POST', '/api/staff', { cookie: owner, body: { handle: 'asha', name: 'Asha', role: 'waiter', pin: '739264' } });
  waiter = await h.login('asha', '739264');
});
after(async () => { await h.stop(); });
const code = (p: string) => signPlace(p, h.app.config.qrSecret);
const dev = (n: number) => `device-${n}-abcdefghijklmnop`;
const day = (n: number) => new Date(Date.now() + 5.5 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);   // a date in Mysore
let ghee = '';

test('the owner adds a shop product; it is on the menu under Take it home with counted stock', async () => {
  assert.equal((await h.req('POST', '/api/staff/shop-items', { cookie: waiter, body: { name: 'Ghee', priceRupees: 450, stock: 5 } })).status, 403);
  assert.equal((await h.req('POST', '/api/staff/shop-items', { cookie: owner, body: { name: 'Ghee', priceRupees: 450.5, stock: 5 } })).status, 400);
  const r = await h.req('POST', '/api/staff/shop-items', { cookie: owner, body: { name: 'A2 Ghee 250 ml', desc: 'From the farm', priceRupees: 450, stock: 5 } });
  assert.equal(r.status, 200, r.raw); ghee = r.body.id;
  const again = await h.req('POST', '/api/staff/shop-items', { cookie: owner, body: { name: 'A2 Ghee 250 ml', priceRupees: 460, stock: 1 } });
  assert.notEqual(again.body.id, ghee);                                         // same name gets its own id
  const m = (await h.req('GET', '/api/menu')).body;
  const it = m.items.find((i: any) => i.id === ghee);
  assert.equal(it.cat, 'shop'); assert.equal(it.pricePaise, 45000); assert.equal(it.stock, 5); assert.equal(it.pack, true);
});

test('pre-orders: need a table code, only bakes and shop goods, a day within two weeks, and at most three open', async () => {
  const send = (b: Record<string, unknown>) => h.req('POST', '/api/preorders', { body: { t: code('G02'), device: dev(1), name: 'Lena', contact: '+49 151 000', pickupOn: day(1), slot: 'morning', items: [{ id: 'carrotcake', qty: 2 }, { id: ghee, qty: 1 }], ...b } });
  assert.equal((await send({ t: null })).status, 403);
  assert.equal((await send({ items: [{ id: 'shakshouka', qty: 1 }] })).status, 400);
  assert.equal((await send({ pickupOn: day(-1) })).status, 400);
  assert.equal((await send({ pickupOn: day(15) })).status, 400);
  assert.equal((await send({ slot: 'night' })).status, 400);
  assert.equal((await send({ items: [{ id: 'cookie', qty: 21 }] })).status, 400);
  const ok = await send({});
  assert.equal(ok.status, 200, ok.raw);
  assert.equal(ok.body.preorder.totalPaise, 2 * 18000 + 45000);
  assert.equal(ok.body.preorder.pickupOn, day(1));
  await send({}); await send({});
  assert.equal((await send({})).status, 409);                                   // three open already
  const mine = (await h.req('GET', `/api/preorders?device=${dev(1)}`)).body.preorders;
  assert.equal(mine.length, 3);
  // cancel one: allowed while new, and frees a slot; another phone cannot cancel it
  assert.equal((await h.req('POST', `/api/preorders/${mine[2].id}/cancel`, { body: { device: dev(2) } })).status, 409);
  assert.equal((await h.req('POST', `/api/preorders/${mine[2].id}/cancel`, { body: { device: dev(1) } })).status, 200);
  assert.equal((await send({})).status, 200);
});

test('the counter marks it ready, then collect bills it once as a counter sale at today\'s price and takes stock', async () => {
  const list = (await h.req('GET', '/api/staff/preorders', { cookie: waiter })).body.preorders;
  const p = list[0];
  assert.equal((await h.req('PATCH', `/api/staff/preorders/${p.id}`, { cookie: waiter, body: { status: 'ready' } })).status, 200);
  assert.equal((await h.req('POST', `/api/preorders/${p.id}/cancel`, { body: { device: dev(1) } })).status, 409);   // already being packed
  assert.equal((await h.req('POST', `/api/staff/preorders/${p.id}/collect`, { cookie: waiter, body: { mode: 'bitcoin' } })).status, 400);
  const stockBefore = (await h.req('GET', '/api/menu')).body.items.find((i: any) => i.id === ghee).stock;
  const both = await Promise.all([1, 2].map(() => h.req('POST', `/api/staff/preorders/${p.id}/collect`, { cookie: waiter, body: { mode: 'upi' } })));
  const a = both[0]!, b = both[1]!;
  assert.equal(a.status, 200, a.raw); assert.equal(b.status, 200, b.raw);
  assert.equal(a.body.bill.no, b.body.bill.no);                                 // a double tap bills it once
  assert.match(a.body.bill.no, /^TOCB-/);
  assert.equal((await h.req('GET', '/api/menu')).body.items.find((i: any) => i.id === ghee).stock, stockBefore - 1);
  const later = await h.req('POST', `/api/staff/preorders/${p.id}/collect`, { cookie: waiter, body: { mode: 'upi' } });
  assert.equal(later.status, 200); assert.equal(later.body.bill.no, a.body.bill.no);   // a retry a moment later: same bill, nothing billed twice
  const after = (await h.req('GET', '/api/staff/preorders', { cookie: waiter })).body.preorders.find((x: any) => x.id === p.id);
  assert.equal(after.status, 'collected');
  assert.equal((await h.req('PATCH', `/api/staff/preorders/${p.id}`, { cookie: waiter, body: { status: 'cancelled' } })).status, 409);
});

test('collect is refused when the bake is out of stock, and the pre-order stays open', async () => {
  const p = (await h.req('GET', '/api/staff/preorders', { cookie: owner })).body.preorders.find((x: any) => x.status === 'new');
  const s = (await h.req('GET', '/api/menu')).body.items.find((i: any) => i.id === 'carrotcake').stock;
  // sell the whole tray at the counter first
  await h.req('POST', '/api/staff/counter-sale', { cookie: owner, body: { idem: 'sell-all-carrot', items: [{ id: 'carrotcake', qty: s }], mode: 'cash' } });
  const r = await h.req('POST', `/api/staff/preorders/${p.id}/collect`, { cookie: owner, body: { mode: 'cash' } });
  assert.equal(r.status, 409);
  assert.equal((await h.req('GET', '/api/staff/preorders', { cookie: owner })).body.preorders.find((x: any) => x.id === p.id).status, 'new');
});
