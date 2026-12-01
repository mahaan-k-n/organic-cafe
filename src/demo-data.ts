// Demo-only sample data: events on the community board, sample farms, two fresh bakes, sample shop goods and one pre-order.
// Used by `npm run demo` and by the in-browser version. Names say "Sample" where the owner must give the real thing. Never used in real setups.
import type { Db } from './db.ts';

export async function seedDemo(db: Db): Promise<void> {
  // Demo only: a few things on the community board, relative to now, so the pitch shows a living board. Not used in real setups.
  const at = (days: number, hour: number) => { const d = new Date(Date.now() + 5.5 * 3600_000); d.setUTCDate(d.getUTCDate() + days); d.setUTCHours(hour, 0, 0, 0); return new Date(d.getTime() - 5.5 * 3600_000); };
  for (const [kind, title, host, where, blurb, starts, cap, fee] of [
    ['music', 'Acoustic evening with Abel', 'Abel', 'First floor', 'Guitar, voice and floor cushions. Come early for a spot upstairs.', at(0, 19), null, 0],
    ['workshop', 'Sound healing circle', 'Mira', 'First floor', 'Singing bowls and breath, 90 minutes. Bring a shawl.', at(1, 17), 15, 800],
    ['takeover', 'Kitchen Takeover: Lebanese mezze', 'Chef Rami', 'Courtyard', 'A guest chef cooks a one-night menu. Bridging borders with food.', at(3, 19), 30, 650],
    ['market', "Farmers' market and organic produce", 'Namma Farms', 'Courtyard', 'Ghee, millets, cacao and seasonal vegetables from the farm.', at(5, 10), null, 0],
  ] as const) await db.query('insert into event (kind, title, host, where_note, blurb, starts_at, capacity, fee_paise) values ($1,$2,$3,$4,$5,$6,$7,$8)', [kind, title, host, where, blurb, starts, cap, fee * 100]);
  // Demo only: sample farms (the owner replaces these with the real ones) and two bakes just out of the oven.
  for (const [name, place, grows, links] of [
    ['Sample egg farm', 'Hunsur', 'Free-range eggs', [['shakshouka', 'Eggs'], ['carrotcake', 'Eggs']]],
    ['Sample millet growers', 'H.D. Kote', 'Ragi, jowar and foxtail millet', [['muesli', 'Millets']]],
    ['Sample cacao estate', 'Coorg', 'Cacao and coffee', [['veganchoc', 'Cacao'], ['choctart', 'Cacao']]],
  ] as const) {
    const f = await db.query<{ id: number }>('insert into farm (name, place, grows) values ($1,$2,$3) returning id', [name, place, grows]);
    for (const [item, what] of links) await db.query('insert into item_source (item_id, farm_id, what) select $1,$2,$3 where exists (select 1 from menu_item where id = $1)', [item, f.rows[0]!.id, what]);
  }
  await db.query("update pack_stock set baked_at = now() - interval '8 minutes' where item_id = 'carrotcake'");
  await db.query("update pack_stock set baked_at = now() - interval '26 minutes', stock = 3 where item_id = 'choctart'");
  // Demo only: two sample shop products (names say "sample"; the owner adds the real ones with real prices) and one pre-order.
  await db.query("insert into menu_category (id, name, sort) values ('shop', 'Take it home', 90) on conflict (id) do nothing");
  for (const [id, name, desc, rupees, stock] of [
    ['shop_sampleghee', 'Sample A2 ghee, 250 ml', 'Demo product. The owner adds the real shop goods and prices.', 450, 6],
    ['shop_samplemillet', 'Sample millet mix, 500 g', 'Demo product. The owner adds the real shop goods and prices.', 220, 10],
  ] as const) {
    await db.query("insert into menu_item (id, category_id, name, description, price_paise, prep_min, eat_min, is_pack) values ($1,'shop',$2,$3,$4,0,0,true) on conflict (id) do nothing", [id, name, desc, rupees * 100]);
    await db.query('insert into pack_stock (item_id, stock, made_on) values ($1,$2,current_date) on conflict (item_id) do nothing', [id, stock]);
  }
  {
    const p = await db.query<{ id: number }>("insert into preorder (device, place_id, name, contact, pickup_on, slot, note) values ('demo-device-0000000000', 'F02', 'Maya', '+44 7700 900123', (now() at time zone 'Asia/Kolkata')::date + 1, 'morning', 'Flight at noon') returning id");
    await db.query("insert into preorder_line (preorder_id, item_id, qty, price_paise) select $1, id, case id when 'cookie' then 6 else 1 end, price_paise from menu_item where id in ('cookie', 'shop_sampleghee')", [p.rows[0]!.id]);
  }
  await db.query("update setting set value = '\"TOCB-Guest\"'::jsonb where key = 'wifiName'").catch(() => {});
}
