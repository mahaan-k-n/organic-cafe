// TOCB kitchen sections: each line goes to its section (chai, coffee, paratha, bowls...), each section marks its own lines
// done, and the order is ready when every cooked line is done. Also the two new bowl builders.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { start } from './helpers.ts';
import type { Harness } from './helpers.ts';
import { MENU_FILE } from '../src/seed.ts';
import { signPlace } from '../src/qr.ts';
import { cleanStations, stationOf, FALLBACK_STATIONS } from '../src/stations.ts';

let h: Harness; let chef: string; let owner: string;
before(async () => {
  h = await start({ menu: MENU_FILE }); owner = await h.login('owner', '482916');
  await h.req('POST', '/api/staff', { cookie: owner, body: { handle: 'ravi', name: 'Ravi', role: 'kitchen', pin: '739264' } });
  chef = await h.login('ravi', '739264');
});
after(async () => { await h.stop(); });
const code = (p: string) => signPlace(p, h.app.config.qrSecret);
const BUDDHA = 'bld_buddha_quinoa_tofu-egg_beet-avocado_tahini_seeds', BREKKIE = 'bld_brekkie_chia_oat_banana-mango_chia_none';
const place = (items: Array<{ id: string; qty: number }>) => h.req('POST', '/api/orders', { body: { t: code('G04'), idem: randomUUID(), mode: 'dine', items } });
const done = (o: any) => Object.fromEntries(o.items.map((i: any) => [i.id, i.done]));
const mark = (id: string, st: string, done: unknown, cookie = chef) => h.req('POST', `/api/staff/orders/${id}/stations/${st}`, { cookie, body: { done } });

test('the bowls are priced by the server from their parts, and a bad bowl is refused', async () => {
  const q = (items: unknown) => h.req('POST', '/api/orders', { body: { t: code('G06'), idem: randomUUID(), mode: 'dine', items } });
  const ok = await q([{ id: BUDDHA, qty: 1 }, { id: BREKKIE, qty: 1 }]);
  assert.equal(ok.status, 201, ok.raw);
  assert.equal(ok.body.order.total, 24000 + 6000 + 24000);                     // quinoa 240 + extra egg 60, chia pudding 240
  assert.equal((await q([{ id: 'bld_buddha_quinoa_tofu-egg-paneer_beet_tahini_seeds', qty: 1 }])).status, 400);   // three proteins
  assert.equal((await q([{ id: 'bld_brekkie_chia_soy_banana_chia_none', qty: 1 }])).status, 400);                  // no such milk
  const menu = (await h.req('GET', '/api/menu')).body;
  assert.ok(menu.builders.buddha && menu.builders.brekkie);
  const honey = menu.builders.brekkie.groups.find((g: any) => g.k === 'sweet').opts.find((o: any) => o.k === 'honey');
  assert.equal(honey.vg, false);                                               // flagged for vegans in the builder
});

test('each line is stamped with its section; bakes need no section', async () => {
  const r = await place([{ id: 'masalachai', qty: 2 }, { id: 'cappuccino', qty: 1 }, { id: 'bld_paratha_paneer', qty: 1 }, { id: BUDDHA, qty: 1 }, { id: BREKKIE, qty: 1 }, { id: 'cookie', qty: 1 }]);
  assert.equal(r.status, 201, r.raw);
  const st = Object.fromEntries(r.body.order.items.map((i: any) => [i.id, [i.station, i.done]]));
  assert.deepEqual(st.masalachai, ['chai', false]); assert.deepEqual(st.cappuccino, ['coffee', false]);
  assert.deepEqual(st.bld_paratha_paneer, ['indian', false]); assert.deepEqual(st[BUDDHA], ['cold', false]); assert.deepEqual(st[BREKKIE], ['juice', false]);
  assert.equal(st.cookie[1], true);                                            // counted goods are handed over, not cooked
  const k = (await h.req('GET', '/api/staff/kitchen', { cookie: chef })).body;
  assert.deepEqual(k.stations.map((s: any) => s.id), ['chai', 'coffee', 'juice', 'pizza', 'wok', 'indian', 'eggs', 'cold']);
});

test('sections finish their own lines; the first starts the order; the last makes it ready; undo works until ready', async () => {
  const id = (await place([{ id: 'masalachai', qty: 1 }, { id: 'bld_paratha_potato', qty: 1 }, { id: 'cookie', qty: 1 }])).body.order.id;
  assert.equal((await mark(id, 'pizza', true)).status, 404);                   // nothing for the pizzeria here
  assert.equal((await mark(id, 'chai', 'yes')).status, 400);
  assert.equal((await h.req('POST', `/api/staff/orders/${id}/stations/chai`, { body: { done: true } })).status, 401);
  let o = (await mark(id, 'chai', true)).body.order;
  assert.equal(o.status, 'cooking');
  assert.deepEqual(done(o), { masalachai: true, bld_paratha_potato: false, cookie: true });
  o = (await mark(id, 'chai', false)).body.order;                              // a mis-tap: chai is not done after all
  assert.equal(done(o).masalachai, false); assert.equal(o.status, 'cooking');
  await mark(id, 'chai', true);
  o = (await mark(id, 'indian', true)).body.order;
  assert.equal(o.status, 'ready'); assert.ok(o.readyAt);
  assert.equal((await mark(id, 'indian', false)).status, 409);                // ready: reopen from the pass
  assert.equal((await h.req('POST', `/api/staff/orders/${id}/back`, { cookie: chef })).status, 200);
  const back = (await h.req('GET', `/api/staff/orders/${id}`, { cookie: chef })).body.order ?? (await h.req('GET', `/api/staff/orders/${id}`, { cookie: chef })).body;
  assert.equal(back.status, 'cooking');
  assert.deepEqual(back.items.filter((i: any) => !i.pack).map((i: any) => i.done), [false, false]);   // every section looks again
});

test('two sections finishing at the same moment still make the order ready exactly once', async () => {
  const id = (await place([{ id: 'masalachai', qty: 1 }, { id: 'cappuccino', qty: 1 }])).body.order.id;
  const [a, b] = await Promise.all([mark(id, 'chai', true), mark(id, 'coffee', true)]);
  assert.equal(a!.status, 200); assert.equal(b!.status, 200);
  const o = (await h.req('GET', `/api/staff/orders/${id}`, { cookie: chef })).body;
  assert.equal((o.order ?? o).status, 'ready');
});

test('section matching: item, then builder, then category, then the default; bad settings fall back safely', () => {
  const st = cleanStations([{ id: 'chai', name: 'Chai', cats: ['hot'] }, { id: 'indian', name: 'Indian', items: ['dosa'], builders: ['paratha'] }, { id: 'cold', name: 'Cold', default: true }, { id: 'BAD ID', name: 'x' }]);
  assert.deepEqual(st.map((s) => s.id), ['chai', 'indian', 'cold']);
  assert.equal(stationOf(st, 'dosa', 'bfast'), 'indian'); assert.equal(stationOf(st, 'bld_paratha_gobi', 'bfast'), 'indian');
  assert.equal(stationOf(st, 'masalachai', 'hot'), 'chai'); assert.equal(stationOf(st, 'mezze', 'med'), 'cold');
  assert.equal(cleanStations('nonsense'), FALLBACK_STATIONS);
  assert.equal(stationOf(FALLBACK_STATIONS, 'latte', 'coffee'), 'b'); assert.equal(stationOf(FALLBACK_STATIONS, 'idli', 'bfast'), 'k');
});
