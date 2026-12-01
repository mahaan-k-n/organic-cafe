// Take it home: shop goods on the menu (the owner adds them with a price and stock), and "Leaving Mysore?"
// pre-orders. Guests ask from their table; the counter gets them ready and bills them at pickup as a normal counter sale,
// so the invoice is gapless and stock is checked like any other sale. Prices are always the server's.
import type { FastifyInstance } from 'fastify';
import { audit } from '../audit.ts';
import { HttpError, bad, obj, str } from '../http.ts';
import { need, FRONT } from '../guards.ts';
import { announce } from '../events.ts';
import { tx } from '../db.ts';
import { verifyPlaceToken } from '../qr.ts';
import { Limiter } from '../limits.ts';
import { counterSale } from '../billing.ts';
import type { App } from '../app.ts';

const SLOTS = ['morning', 'afternoon', 'evening'];
const TAKE_CATS = ['bake', 'shop'];          // what can be pre-ordered: bakes and shop goods
const MAX_OPEN = 3, AHEAD_DAYS = 14;
const optText = (v: unknown, name: string, max: number) => (v === undefined || v === null || v === '' ? null : str(v, name, 0, max).trim() || null);
const TODAY = "(now() at time zone 'Asia/Kolkata')::date";

type Line = { item: string; name: string; qty: number; pricePaise: number };
const view = (r: Record<string, any>, lines: Line[]) => ({
  id: Number(r.id), name: r.name, contact: r.contact, place: r.place_id, pickupOn: r.pickup_on, slot: r.slot, note: r.note, status: r.status,
  createdAt: r.created_at.toISOString(), lines, totalPaise: lines.reduce((s, l) => s + l.qty * l.pricePaise, 0),
});

export async function takehomeRoutes(app: FastifyInstance & App) {
  const limit = new Limiter(app.config.guestOrdersPerMinute, 60_000);
  const placeOf = (t: unknown) => {
    const id = typeof t === 'string' ? verifyPlaceToken(t, app.config.qrSecret) : null;
    if (!id) throw new HttpError(403, 'bad_code', 'Please scan the code on your table to do this.');
    return id;
  };
  const load = async (where: string, args: unknown[]) => {
    const p = await app.db.query(`select id, name, contact, place_id, to_char(pickup_on, 'YYYY-MM-DD') pickup_on, slot, note, status, created_at from preorder where ${where} order by pickup_on, slot, id`, args);
    if (!p.rowCount) return [];
    const l = await app.db.query('select l.preorder_id, l.item_id, m.name, l.qty, l.price_paise from preorder_line l join menu_item m on m.id = l.item_id where l.preorder_id = any($1) order by m.name', [p.rows.map((r) => r.id)]);
    return p.rows.map((r) => view(r, l.rows.filter((x) => x.preorder_id === r.id).map((x) => ({ item: x.item_id, name: x.name, qty: x.qty, pricePaise: x.price_paise }))));
  };

  // ── guests ──
  app.get('/api/preorders', async (req) => {
    const device = str((req.query as Record<string, unknown>).device, 'device', 16, 64);
    return { preorders: await load(`device = $1 and (status in ('new','ready') or pickup_on >= ${TODAY} - 1)`, [device]) };
  });

  app.post('/api/preorders', async (req) => {
    const b = obj(req.body);
    const place = placeOf(b.t);
    if (!limit.allow('p:' + req.ip)) throw new HttpError(429, 'slow_down', 'Please wait a moment.');
    const device = str(b.device, 'device', 16, 64), name = str(b.name, 'name', 1, 60).trim(), contact = str(b.contact, 'contact', 3, 80).trim();
    if (!name) throw bad('invalid', 'Please add your name');
    if (contact.length < 3) throw bad('invalid', 'Please add a phone number or email');
    const day = str(b.pickupOn, 'pickupOn', 10, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw bad('invalid', 'pickupOn must be YYYY-MM-DD');
    if (typeof b.slot !== 'string' || !SLOTS.includes(b.slot)) throw bad('invalid', 'slot must be morning, afternoon or evening');
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 20) throw bad('invalid', 'Pick between 1 and 20 things');
    const want = new Map<string, number>();
    for (const x of b.items) {
      const o = obj(x), id = str(o.id, 'id', 1, 40), qty = o.qty;
      if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > 20) throw bad('invalid', 'Quantity must be 1 to 20');
      if (want.has(id)) throw bad('invalid', 'An item is listed twice');
      want.set(id, qty);
    }
    const note = optText(b.note, 'note', 300);
    const id = await tx(app.db, async (c) => {
      const d = (await c.query<{ ok: boolean }>(`select $1::date between ${TODAY} and ${TODAY} + ${AHEAD_DAYS} ok`, [day])).rows[0]!;
      if (!d.ok) throw bad('invalid', `Pick a day from today to ${AHEAD_DAYS} days ahead`);
      await c.query('select pg_advisory_xact_lock(hashtext($1))', ['pre:' + device]);   // one phone at a time, so the open limit holds
      const open = Number((await c.query("select count(*) n from preorder where device = $1 and status in ('new','ready')", [device])).rows[0]!.n);
      if (open >= MAX_OPEN) throw new HttpError(409, 'too_many', `You already have ${MAX_OPEN} pre-orders waiting. Collect or cancel one first.`);
      const items = await c.query<{ id: string; price_paise: number }>('select id, price_paise from menu_item where id = any($1) and active and category_id = any($2)', [[...want.keys()], TAKE_CATS]);
      if (items.rowCount !== want.size) throw bad('invalid', 'Only bakes and shop goods can be pre-ordered');
      const r = await c.query<{ id: number }>('insert into preorder (device, place_id, name, contact, pickup_on, slot, note) values ($1,$2,$3,$4,$5,$6,$7) returning id', [device, place, name, contact, day, b.slot, note]);
      const pid = r.rows[0]!.id;
      for (const it of items.rows) await c.query('insert into preorder_line (preorder_id, item_id, qty, price_paise) values ($1,$2,$3,$4)', [pid, it.id, want.get(it.id), it.price_paise]);
      return pid;
    });
    announce('community');
    return { ok: true, preorder: (await load('id = $1', [id]))[0] };
  });

  app.post('/api/preorders/:id/cancel', async (req) => {
    const id = Number((req.params as { id: string }).id), b = obj(req.body);
    if (!Number.isInteger(id) || id < 1) throw bad('invalid', 'Bad id');
    const device = str(b.device, 'device', 16, 64);
    const r = await app.db.query("update preorder set status = 'cancelled', updated_at = now() where id = $1 and device = $2 and status = 'new'", [id, device]);
    if (!r.rowCount) throw new HttpError(409, 'cannot_cancel', 'This pre-order is already being packed. Please ask at the counter.');
    announce('community');
    return { ok: true };
  });

  // ── staff ──
  app.get('/api/staff/preorders', { onRequest: need(...FRONT, 'kitchen') }, async () => ({ preorders: await load(`status in ('new','ready') or (status = 'collected' and updated_at > now() - interval '1 day')`, []) }));

  app.patch('/api/staff/preorders/:id', { onRequest: need(...FRONT, 'kitchen') }, async (req) => {
    const id = Number((req.params as { id: string }).id), b = obj(req.body);
    if (!Number.isInteger(id) || id < 1) throw bad('invalid', 'Bad id');
    if (b.status !== 'ready' && b.status !== 'cancelled' && b.status !== 'new') throw bad('invalid', 'status must be new, ready or cancelled');
    const r = await app.db.query("update preorder set status = $2, updated_at = now() where id = $1 and status in ('new','ready')", [id, b.status]);
    if (!r.rowCount) throw new HttpError(409, 'closed', 'This pre-order is already collected or cancelled');
    await audit(app.db, { actorId: req.user!.id, actorRole: req.user!.role, action: 'preorder.' + b.status, entity: 'preorder', entityId: String(id), ip: req.ip });
    announce('community');
    return { ok: true };
  });

  /** Bills a pre-order at pickup as a counter sale (today's prices, stock checked), then marks it collected. */
  app.post('/api/staff/preorders/:id/collect', { onRequest: need(...FRONT) }, async (req) => {
    const id = Number((req.params as { id: string }).id), b = obj(req.body);
    if (!Number.isInteger(id) || id < 1) throw bad('invalid', 'Bad id');
    if (typeof b.mode !== 'string' || !['cash', 'upi', 'card'].includes(b.mode)) throw bad('invalid', 'payment mode must be cash, upi or card');
    const p = (await load('id = $1', [id]))[0];
    if (!p) throw new HttpError(404, 'not_found', 'No such pre-order');
    // already collected: a repeat tap or a retry gets the same bill back (the sale below replays on its fixed key)
    if (p.status === 'cancelled') throw new HttpError(409, 'closed', 'This pre-order was cancelled');
    // the idempotency key is fixed per pre-order, so a double tap or a retry bills it once
    const out = await counterSale(app.db, { idem: 'preorder-' + id, items: p.lines.map((l) => ({ id: l.item, qty: l.qty })), note: `Pre-order #${id} · ${p.name}`, phone: '',
      payments: { single: b.mode as 'cash' | 'upi' | 'card', ref: '' }, discount: null, reason: null, actor: req.user! });
    await app.db.query("update preorder set status = 'collected', order_id = $2, updated_at = now() where id = $1 and status <> 'collected'", [id, out.orderId]);
    if (!out.replayed) await audit(app.db, { actorId: req.user!.id, actorRole: req.user!.role, action: 'preorder.collect', entity: 'preorder', entityId: String(id), detail: { bill: out.bill.no }, ip: req.ip });
    announce('community');
    return { ok: true, bill: out.bill };
  });

  /** The owner adds a shop product (ghee, millet mix...) with its price and opening stock. */
  app.post('/api/staff/shop-items', { onRequest: need('owner') }, async (req) => {
    const b = obj(req.body);
    const name = str(b.name, 'name', 1, 80).trim(); if (!name) throw bad('invalid', 'name is required');
    const desc = optText(b.desc, 'desc', 200) ?? '';
    const rupees = b.priceRupees, stock = b.stock ?? 0;
    if (typeof rupees !== 'number' || !Number.isInteger(rupees) || rupees < 1 || rupees > 100_000) throw bad('invalid', 'priceRupees must be a whole number from 1 to 100000');
    if (typeof stock !== 'number' || !Number.isInteger(stock) || stock < 0 || stock > 10_000) throw bad('invalid', 'stock must be 0 to 10000');
    if (b.veg !== undefined && typeof b.veg !== 'boolean') throw bad('invalid', 'veg must be true or false');
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'item';
    const id = await tx(app.db, async (c) => {
      await c.query("insert into menu_category (id, name, sort) values ('shop', 'Take it home', 90) on conflict (id) do nothing");
      let iid = 'shop_' + slug, n = 1;
      while ((await c.query('select 1 from menu_item where id = $1', [iid])).rowCount) iid = `shop_${slug}${++n}`;
      await c.query("insert into menu_item (id, category_id, name, description, price_paise, veg, prep_min, eat_min, is_pack) values ($1,'shop',$2,$3,$4,$5,0,0,true)", [iid, name, desc, rupees * 100, b.veg !== false]);
      await c.query('insert into pack_stock (item_id, stock, made_on) values ($1,$2,current_date)', [iid, stock]);
      return iid;
    });
    await audit(app.db, { actorId: req.user!.id, actorRole: req.user!.role, action: 'shop.add', entity: 'menu_item', entityId: id, detail: { name, priceRupees: rupees, stock }, ip: req.ip });
    announce('menu');
    return { ok: true, id };
  });
}
