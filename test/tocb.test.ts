// The Organic Café & Bakehouse: the real menu, places and rules the café runs on (data/menu.json).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.ts';
import type { Harness } from './helpers.ts';
import { MENU_FILE } from '../src/seed.ts';
import { signPlace } from '../src/qr.ts';

let h: Harness; let owner: string;
before(async () => {
  h = await start({ menu: MENU_FILE }); owner = await h.login('owner', '482916');
  await h.db.query("update setting set value = '0'::jsonb where key = 'lunchFrom'");   // lunch open, so tests do not depend on the clock; the lunch test sets its own hour
});
after(async () => { await h.stop(); });
const code = (p: string) => signPlace(p, h.app.config.qrSecret);
let n = 0; const key = () => `tocb-${Date.now()}-${++n}`;
const quote = (items: Array<{ id: string; qty: number }>, place = 'G01') => h.req('POST', '/api/quote', { body: { t: code(place), items } });

test('the menu is the printed card: categories, prices from the card, eggs marked', async () => {
  const r = await h.req('GET', '/api/menu');
  assert.equal(r.status, 200);
  const by = new Map(r.body.items.map((i: any) => [i.id, i]));
  assert.ok(r.body.items.length >= 130, 'about 137 dishes on the card');
  assert.deepEqual(r.body.categories.map((c: any) => c.id).slice(0, 3), ['eggs', 'bfast', 'bowl']);
  for (const [id, rupees] of [['shakshouka', 220], ['mezze', 620], ['masalachai', 50], ['burrito', 320], ['thali', 280], ['xegg', 60], ['moka', 180]] as const)
    assert.equal((by.get(id) as any).pricePaise, rupees * 100, id);
  assert.equal((by.get('ros') as any).veg, false); assert.equal((by.get('millet') as any).veg, true);   // egg dishes carry the egg mark
  assert.deepEqual((by.get('ftoast') as any).allergens.sort(), ['dairy', 'egg', 'gluten']);
  assert.equal(r.body.thali, null); assert.deepEqual(Object.keys(r.body.builders).sort(), ['bowl', 'brekkie', 'brew', 'buddha', 'eggs', 'paratha', 'pizza', 'teapot']);
  assert.equal(r.body.settings.cafe, 'The Organic Café & Bakehouse'); assert.equal(r.body.settings.gstRate, 0);
});

test('22 tables on two floors plus the counter; no parking bays or bus area', async () => {
  const p = await h.db.query('select id, kind, label from place order by sort');
  const tables = p.rows.filter((x) => x.kind === 'table');
  assert.equal(tables.length, 22);
  assert.equal(tables.filter((x) => x.id.startsWith('G')).length, 12); assert.equal(tables.filter((x) => x.id.startsWith('F')).length, 10);
  assert.equal(tables.find((x) => x.id === 'F10')!.label, 'First floor 10');
  assert.deepEqual(p.rows.filter((x) => x.kind !== 'table').map((x) => x.id), ['COUNTER']);
  assert.equal((await h.req('GET', `/api/place?t=${encodeURIComponent(code('F03'))}`)).status, 200);
});

test('pizza is priced by crust; one sauce; at most five toppings', async () => {
  const wheat = await quote([{ id: 'bld_pizza_wheat_marinara_spinach-mushroom', qty: 1 }]);
  assert.equal(wheat.status, 200, wheat.raw); assert.equal(wheat.body.total, 45000);
  const sour = await quote([{ id: 'bld_pizza_sour_half_zucchini-spinach-peppers-mushroom-olives', qty: 2 }]);
  assert.equal(sour.body.total, 2 * 49500);
  assert.equal((await quote([{ id: 'bld_pizza_sour_half_zucchini-spinach-peppers-mushroom-olives-corn', qty: 1 }])).status, 400);   // six toppings
  assert.equal((await quote([{ id: 'bld_pizza_sour_bbq_none', qty: 1 }])).status, 400);
  assert.equal((await quote([{ id: 'bld_paratha_paneer', qty: 3 }])).body.total, 3 * 18000);
});

test('no GST: a bill is the card price, numbered TOCB-, and the receipt has no GST line', async () => {
  const o = await h.req('POST', '/api/orders', { body: { t: code('G05'), idem: key(), mode: 'dine', items: [{ id: 'shakshouka', qty: 1 }, { id: 'cappuccino', qty: 2 }] } });
  assert.equal(o.status, 201, o.raw);
  for (const _ of [1, 2, 3]) assert.equal((await h.req('POST', `/api/staff/orders/${o.body.order.id}/advance`, { cookie: owner })).status, 200);
  const b = await h.req('POST', '/api/staff/bills', { cookie: owner, body: { idem: key(), place: 'G05', mode: 'upi', ref: 'UPI1' } });
  assert.equal(b.status, 201, b.raw);
  assert.match(b.body.bill.no, /^TOCB-\d{4}$/); assert.equal(b.body.bill.total, 22000 + 2 * 16000); assert.equal(b.body.bill.gst, 0);
  const rc = await h.req('POST', `/api/orders/${o.body.order.id}/receipt/send`, { body: { channel: 'whatsapp', to: '9876543210' } });
  assert.equal(rc.status, 200, rc.raw);
  assert.match(rc.body.text, /^The Organic Café & Bakehouse, Gokulam 3rd Stage, Mysuru/); assert.doesNotMatch(rc.body.text, /GST/); assert.match(rc.body.text, /Total: Rs 540/);
});

test('bakery is counted stock and stops at zero', async () => {
  const before = (await h.db.query("select stock from pack_stock where item_id = 'keylime'")).rows[0].stock as number;
  assert.equal(before, 8);
  const ok = await h.req('POST', '/api/orders', { body: { t: code('F01'), idem: key(), mode: 'dine', items: [{ id: 'keylime', qty: 8 }] } });
  assert.equal(ok.status, 201, ok.raw);
  const no = await h.req('POST', '/api/orders', { body: { t: code('F02'), idem: key(), mode: 'dine', items: [{ id: 'keylime', qty: 1 }] } });
  assert.equal(no.status, 409); assert.equal(no.body.error.items[0].reason, 'out_of_stock');
});

test('the card marks reach the phone: vegan, seasonal, calories and protein', async () => {
  const by = new Map((await h.req('GET', '/api/menu')).body.items.map((i: any) => [i.id, i]));
  assert.deepEqual((by.get('pumpkin') as any).tags.sort(), ['seasonal', 'vegan']);
  assert.deepEqual((by.get('pancakes') as any).tags, ['vegan-option']);
  assert.equal((by.get('protbrew') as any).kcal, 450); assert.equal((by.get('protbrew') as any).protein, 22);
  assert.equal((by.get('moringa') as any).lunch, true); assert.equal((by.get('ros') as any).lunch, false);
});

test('lunch dishes (soups to rice bowls, and pizza) are refused before lunch and served after', async () => {
  const setLunch = (h0: number) => h.db.query("update setting set value = $1::jsonb where key = 'lunchFrom'", [String(h0)]);
  await setLunch(24);                                                   // an hour that never comes: lunch is closed
  const q = await quote([{ id: 'moringa', qty: 1 }, { id: 'ros', qty: 1 }]);
  assert.equal(q.body.allAvailable, false); assert.equal(q.body.lines[0].reason, 'lunch_only'); assert.equal(q.body.lines[1].ok, true);
  const no = await h.req('POST', '/api/orders', { body: { t: code('G07'), idem: key(), mode: 'dine', items: [{ id: 'bld_pizza_wheat_marinara_none', qty: 1 }] } });
  assert.equal(no.status, 409); assert.equal(no.body.error.items[0].reason, 'lunch_only');
  assert.equal((await h.req('POST', '/api/orders', { body: { t: code('G07'), idem: key(), mode: 'dine', items: [{ id: 'ros', qty: 1 }] } })).status, 201);   // breakfast is all day
  await setLunch(0);
  assert.equal((await h.req('POST', '/api/orders', { body: { t: code('G08'), idem: key(), mode: 'dine', items: [{ id: 'moringa', qty: 1 }, { id: 'bld_pizza_wheat_marinara_none', qty: 1 }] } })).status, 201);
  assert.equal((await h.req('PATCH', '/api/staff/settings', { cookie: owner, body: { lunchFrom: 30 } })).status, 400);
  await setLunch(0);
});

test('dietary passport: the guest diet travels with the order and the kitchen sees a banner', async () => {
  const diet = { vegan: true, noOnionGarlic: true, glutenFree: true, milk: 'oat', spice: 'mild' };
  const o = await h.req('POST', '/api/orders', { body: { t: code('F05'), idem: key(), mode: 'dine', items: [{ id: 'pumpkin', qty: 1 }, { id: 'cappuccino', qty: 1 }], diet } });
  assert.equal(o.status, 201, o.raw);
  assert.deepEqual(o.body.order.dietBanner, ['VEGAN', 'GLUTEN-FREE', 'NO ONION / GARLIC', 'OAT MILK', 'MILD']);
  const k = await h.req('GET', '/api/staff/kitchen', { cookie: owner });
  const t = JSON.stringify(k.body);
  assert.match(t, /NO ONION \/ GARLIC/);
  const g = await h.req('GET', `/api/orders/${o.body.order.id}`);
  assert.deepEqual(g.body.order.diet, { vegan: true, glutenFree: true, noOnionGarlic: true, milk: 'oat', spice: 'mild' });
  // cow milk is the default and is not printed; unknown keys or values are refused
  const cow = await h.req('POST', '/api/orders', { body: { t: code('F06'), idem: key(), mode: 'dine', items: [{ id: 'latte', qty: 1 }], diet: { milk: 'cow', eggFree: true } } });
  assert.deepEqual(cow.body.order.dietBanner, ['NO EGG']);
  for (const bad of [{ keto: true }, { milk: 'soy' }, { vegan: 'yes' }, { spice: 'extra' }, 'vegan'])
    assert.equal((await h.req('POST', '/api/orders', { body: { t: code('F06'), idem: key(), mode: 'dine', items: [{ id: 'latte', qty: 1 }], diet: bad } })).status, 400, JSON.stringify(bad));
  const by = new Map((await h.req('GET', '/api/menu')).body.items.map((i: any) => [i.id, i]));
  assert.equal((by.get('cappuccino') as any).onionGarlic, 'no'); assert.equal((by.get('rajma') as any).onionGarlic, 'ask');
});

test('make-it-yours builders: card prices, free swaps, limits, egg mark', async () => {
  const one = async (id: string) => { const q = await quote([{ id, qty: 1 }]); return q.status === 200 && q.body.lines[0].ok ? q.body.total : q.status; };
  assert.equal(await one('bld_brew_cappuccino_oat_jaggery_none'), 16000);            // plant milk and jaggery: free until the owner prices them
  assert.equal(await one('bld_brew_icedmocha_almond_none_hazelnut'), 20000);
  assert.equal(await one('bld_brew_cappuccino_soy_none_none'), 400);                 // no soy milk on the card
  assert.equal(await one('bld_teapot_bluepea_honey'), 8000);
  assert.equal(await one('bld_bowl_dragon_granola-banana-chia-nibs_none'), 28000);
  assert.equal(await one('bld_bowl_cacao_granola-banana-chia-nibs-flax_none'), 400);  // five toppings: the limit is four
  assert.equal(await one('bld_eggs_scrambled_bread_egg-cheese'), 18000 + 6000 + 3000); // extra egg 60, extra cheese 30, as on the card
  assert.equal(await one('bld_eggs_masala_nobread_none'), 18000);
  const by = new Map((await h.req('GET', '/api/menu')).body.items.map((i: any) => [i.id, i]));
  assert.equal(by.has('eggsway'), false); assert.equal(by.has('greentea'), false);     // these became builders
  const o = await h.req('POST', '/api/orders', { body: { t: code('G11'), idem: key(), mode: 'dine', items: [{ id: 'bld_eggs_poached_bread_none', qty: 1 }] } });
  assert.equal(o.status, 201, o.raw); assert.match(JSON.stringify(o.body.order.items[0]), /Poached/);
  const menu = (await h.req('GET', '/api/menu')).body;
  assert.equal(menu.builders.eggs.groups[0].opts.every((x: any) => x.veg === false), true);   // every egg style carries the egg mark
});

test('service from the cushion: comfort calls, Wi-Fi only with a table code, keep my table', async () => {
  for (const kind of ['fan', 'cushion', 'dogbowl', 'wifi']) assert.equal((await h.req('POST', '/api/calls', { body: { t: code('F02'), kind } })).status, 200, kind);
  assert.equal((await h.req('POST', '/api/calls', { body: { t: code('F02'), kind: 'massage' } })).status, 400);
  assert.equal((await h.req('POST', '/api/calls', { body: { t: code('F02'), kind: 'fan', note: 'hot' } })).status, 400);   // only an issue takes words
  const fl = await h.req('GET', '/api/staff/floor', { cookie: owner });
  assert.deepEqual(fl.body.places.find((p: any) => p.id === 'F02').calls.sort(), ['cushion', 'dogbowl', 'fan', 'wifi']);
  assert.equal((await h.req('POST', '/api/staff/calls/answer', { cookie: owner, body: { place: 'F02' } })).body.answered, 4);
  // Wi-Fi: not on the public menu, only for a table's code, and only once the owner sets it
  assert.equal((await h.req('GET', `/api/place?t=${encodeURIComponent(code('F02'))}`)).body.wifi, null);
  assert.equal((await h.req('PATCH', '/api/staff/settings', { cookie: owner, body: { wifiName: 'TOCB-Guest', wifiPass: 'grow-the-pie' } })).status, 200);
  assert.deepEqual((await h.req('GET', `/api/place?t=${encodeURIComponent(code('F02'))}`)).body.wifi, { name: 'TOCB-Guest', pass: 'grow-the-pie' });
  assert.doesNotMatch(JSON.stringify((await h.req('GET', '/api/menu')).body), /grow-the-pie/);
  // keep my table
  const a = await h.req('POST', '/api/away', { body: { t: code('G09'), minutes: 30 } });
  assert.equal(a.status, 200); assert.ok(Date.parse(a.body.awayUntil) > Date.now() + 29 * 60000);
  assert.equal((await h.req('GET', '/api/staff/floor', { cookie: owner })).body.places.find((p: any) => p.id === 'G09').awayUntil, a.body.awayUntil);
  assert.equal((await h.req('POST', '/api/away', { body: { t: code('G09'), minutes: 45 } })).status, 400);
  assert.equal((await h.req('POST', '/api/away', { body: { t: code('G09'), minutes: 0 } })).body.awayUntil, null);
  assert.equal((await h.req('GET', '/api/staff/floor', { cookie: owner })).body.places.find((p: any) => p.id === 'G09').awayUntil, null);
});

test("something's wrong: reaches the manager at once, needs a resolution to close, and is logged", async () => {
  assert.equal((await h.req('POST', '/api/calls', { body: { t: code('G10'), kind: 'issue' } })).status, 400);          // a topic is needed
  const r = await h.req('POST', '/api/calls', { body: { t: code('G10'), kind: 'issue', topic: 'food', note: 'Soup is cold' } });
  assert.equal(r.status, 200);
  const al = (await h.req('GET', '/api/staff/floor', { cookie: owner })).body.alerts.find((x: any) => x.kind === 'issue');
  assert.ok(al, 'alert at once, not after two minutes'); assert.match(al.message, /Ground 10: something's wrong \(food\): "Soup is cold"/);
  assert.equal((await h.req('POST', '/api/staff/calls/answer', { cookie: owner, body: { place: 'G10', kind: 'issue' } })).status, 400);
  assert.equal((await h.req('POST', '/api/staff/calls/answer', { cookie: owner, body: { place: 'G10' } })).body.answered, 0);   // a plain "answer all" does not close it
  assert.equal((await h.req('POST', '/api/staff/calls/answer', { cookie: owner, body: { place: 'G10', kind: 'issue', resolution: 'Soup reheated, apologised' } })).body.answered, 1);
  const log = (await h.req('GET', '/api/staff/issues', { cookie: owner })).body.issues[0];
  assert.equal(log.label, 'Ground 10'); assert.equal(log.topic, 'food'); assert.equal(log.resolution, 'Soup reheated, apologised'); assert.ok(log.done_at);
});
