// TOCB farm to fork and fresh bakes: the owner records the farms and which dishes use them; guests see where food
// comes from; a fresh batch out of the oven is stamped so the phone can say "fresh, 12 min ago".
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.ts';
import type { Harness } from './helpers.ts';
import { MENU_FILE } from '../src/seed.ts';

let h: Harness; let owner: string; let waiter: string;
before(async () => {
  h = await start({ menu: MENU_FILE }); owner = await h.login('owner', '482916');
  await h.req('POST', '/api/staff', { cookie: owner, body: { handle: 'ravi', name: 'Ravi', role: 'waiter', pin: '739264' } });
  waiter = await h.login('ravi', '739264');
});
after(async () => { await h.stop(); });
const item = async (id: string) => (await h.req('GET', '/api/menu')).body.items.find((i: any) => i.id === id);

test('only the owner adds farms; bad input is refused; guests see active farms', async () => {
  assert.equal((await h.req('POST', '/api/staff/farms', { cookie: waiter, body: { name: 'Hill farm' } })).status, 403);
  assert.equal((await h.req('POST', '/api/staff/farms', { cookie: owner, body: { name: '' } })).status, 400);
  assert.equal((await h.req('POST', '/api/staff/farms', { cookie: owner, body: { name: 'x'.repeat(61) } })).status, 400);
  const a = await h.req('POST', '/api/staff/farms', { cookie: owner, body: { name: 'Hill farm', place: 'Hunsur', grows: 'Eggs, greens' } });
  assert.equal(a.status, 200, a.raw);
  const farms = (await h.req('GET', '/api/farms')).body.farms;
  assert.equal(farms.length, 1); assert.equal(farms[0].place, 'Hunsur'); assert.deepEqual(farms[0].items, []);
});

test('linking dishes shows the source on the menu; hiding the farm hides it; unknown dishes are refused whole', async () => {
  const id = (await h.req('GET', '/api/farms')).body.farms[0].id;
  const put = (items: unknown, cookie = owner) => h.req('PUT', `/api/staff/farms/${id}/items`, { cookie, body: { items } });
  assert.equal((await put([{ id: 'carrotcake', what: 'Carrots' }], waiter)).status, 403);
  assert.equal((await put([{ id: 'carrotcake', what: 'Carrots' }, { id: 'nope', what: 'x' }])).status, 400);
  assert.deepEqual((await item('carrotcake')).from, []);                       // the refused list changed nothing
  assert.equal((await put([{ id: 'carrotcake', what: 'Carrots' }, { id: 'carrotcake', what: 'Eggs' }])).status, 400);
  assert.equal((await put([{ id: 'carrotcake', what: 'Carrots' }])).status, 200);
  assert.deepEqual((await item('carrotcake')).from, [{ what: 'Carrots', farm: 'Hill farm', place: 'Hunsur' }]);
  assert.deepEqual((await h.req('GET', '/api/farms')).body.farms[0].items, [{ id: 'carrotcake', what: 'Carrots' }]);
  assert.equal((await h.req('PATCH', `/api/staff/farms/${id}`, { cookie: owner, body: { active: false } })).status, 200);
  assert.deepEqual((await item('carrotcake')).from, []);
  assert.equal((await h.req('GET', '/api/farms')).body.farms.length, 0);
  assert.equal((await h.req('GET', '/api/staff/farms', { cookie: owner })).body.farms.length, 1);   // still there for the owner
  assert.equal((await h.req('PATCH', '/api/staff/farms/9999', { cookie: owner, body: { active: true } })).status, 404);
});

test('a fresh batch adds stock and stamps the bake time; a plain restock keeps the old stamp', async () => {
  const before = await item('carrotcake');
  assert.equal(before.bakedAt, null);
  assert.equal((await h.req('POST', '/api/staff/supply/restock', { cookie: owner, body: { id: 'carrotcake', qty: 6, fresh: 'yes' } })).status, 400);
  const r = await h.req('POST', '/api/staff/supply/restock', { cookie: owner, body: { id: 'carrotcake', qty: 6, fresh: true } });
  assert.equal(r.status, 200, r.raw); assert.equal(r.body.stock, before.stock + 6);
  const fresh = await item('carrotcake');
  assert.ok(Date.now() - Date.parse(fresh.bakedAt) < 60_000);
  await h.req('POST', '/api/staff/supply/restock', { cookie: owner, body: { id: 'carrotcake', qty: 1 } });
  assert.equal((await item('carrotcake')).bakedAt, fresh.bakedAt);
  assert.equal((await item('shakshouka')).bakedAt, undefined);              // only counted goods carry a bake time
});
