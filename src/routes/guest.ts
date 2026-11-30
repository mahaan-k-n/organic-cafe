import type { FastifyInstance, FastifyReply } from 'fastify';
import { bad, HttpError, obj, str } from '../http.ts';
import { loadCatalog } from '../items.ts';
import { cleanDiet } from '../diet.ts';
import { cleanCart, placeOrder, quote, viewOrder } from '../orders.ts';
import type { OrderView } from '../orders.ts';
import { verifyPlaceToken } from '../qr.ts';
import { Limiter } from '../limits.ts';
import { announce, changes } from '../events.ts';
import { CALL_KINDS, ISSUE_TOPICS } from '../floor.ts';
import type { App } from '../app.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PUBLIC_SETTINGS = ['cafe', 'gstRate', 'gstMode', 'banStart', 'ordersOpen', 'googleReviewUrl', 'lunchFrom'];

/** Everything a guest's phone may do. No login: a guest proves where they are with the signed code printed on the table or bay. */
export async function guestRoutes(app0: FastifyInstance): Promise<void> {
  const app = app0 as App;
  const orderLimit = new Limiter(app.config.guestOrdersPerMinute, 60_000);
  const streams = new Map<string, number>();   // open live-status connections per phone, so one device cannot hold hundreds
  const quoteLimit = new Limiter(app.config.guestOrdersPerMinute * 6, 60_000);

  const placeFromToken = async (t: unknown) => {
    if (typeof t !== 'string') throw bad('invalid', 'The table or bay code is missing');
    const id = verifyPlaceToken(t, app.config.qrSecret);
    if (!id) throw new HttpError(403, 'bad_code', 'This code is not valid. Please scan the code on your table or bay again.');
    const r = await app.db.query<{ id: string; kind: string; label: string }>('select id, kind, label from place where id = $1 and active', [id]);
    if (!r.rows[0] || r.rows[0].kind === 'counter') throw new HttpError(403, 'bad_code', 'This code is not valid. Please scan the code on your table or bay again.');
    return r.rows[0];
  };

  app.get('/api/menu', async (_req, reply) => {
    const cat = await loadCatalog(app.db);
    const [cats, st, stock] = await Promise.all([
      app.db.query('select id, name from menu_category order by sort'),
      app.db.query('select key, value from setting where key = any($1)', [PUBLIC_SETTINGS]),
      app.db.query<{ item_id: string; stock: number; baked_at: Date | null }>('select item_id, stock, baked_at from pack_stock'),
    ]);
    const stockOf = new Map(stock.rows.map((s) => [s.item_id, s.stock]));
    const bakedOf = new Map(stock.rows.map((s) => [s.item_id, s.baked_at]));
    const src = await app.db.query<{ item_id: string; what: string; name: string; place: string | null }>('select s.item_id, s.what, f.name, f.place from item_source s join farm f on f.id = s.farm_id where f.active order by f.name');
    const full = await app.db.query('select id, was_price_paise, spice, allergens, includes, popular, chef_pick, back_at, tags, kcal, protein_g, lunch, onion_garlic from menu_item');
    const extra = new Map(full.rows.map((r) => [r.id, r]));
    const items = [...cat.items.values()].filter((i) => i.active).map((i) => {
      const x = extra.get(i.id);
      return { id: i.id, name: i.name, nameKn: i.kn, desc: i.desc, pricePaise: i.price, wasPricePaise: x?.was_price_paise ?? null, cat: i.cat, veg: i.veg, prep: i.prep, eat: i.eat, pack: i.pack,
        spice: x?.spice ?? 0, allergens: x?.allergens ?? [], includes: x?.includes ?? [], popular: !!x?.popular, chefPick: !!x?.chef_pick, soldOut: i.soldOut, backAt: i.backAt,
        tags: x?.tags ?? [], kcal: x?.kcal ?? null, protein: x?.protein_g ?? null, lunch: !!x?.lunch, onionGarlic: x?.onion_garlic ?? 'ask',
        from: src.rows.filter((r) => r.item_id === i.id).map((r) => ({ what: r.what, farm: r.name, place: r.place })),
        ...(i.pack ? { stock: stockOf.get(i.id) ?? 0, bakedAt: bakedOf.get(i.id)?.toISOString() ?? null } : {}) };
    });
    reply.header('cache-control', 'no-cache');
    return {
      categories: cats.rows, items,
      builders: cat.builders, thali: cat.thali,
      settings: Object.fromEntries(st.rows.map((r) => [r.key, r.value])),
    };
  });

  app.get('/api/place', async (req) => {
    const p = await placeFromToken((req.query as Record<string, unknown>).t);
    const [calls, st, wifi] = await Promise.all([
      app.db.query<{ kind: string }>('select kind from call where place_id = $1 and done_at is null', [p.id]),
      app.db.query<{ away_until: Date | null }>('select away_until from place_state where place_id = $1', [p.id]),
      app.db.query<{ key: string; value: unknown }>("select key, value from setting where key in ('wifiName', 'wifiPass')"),
    ]);
    const w = new Map(wifi.rows.map((r) => [r.key, String(r.value ?? '')]));
    const away = st.rows[0]?.away_until;
    // the Wi-Fi details are only given to someone holding a table's code, never on the public menu
    return { place: p, openCalls: calls.rows.map((c) => c.kind), wifi: w.get('wifiName') ? { name: w.get('wifiName'), pass: w.get('wifiPass') ?? '' } : null,
      awayUntil: away && away.getTime() > Date.now() ? away.toISOString() : null };
  });

  // The guest opened the page at this table: staff see it as "browsing" for a few minutes.
  app.post('/api/scan', async (req) => {
    if (!quoteLimit.allow('s:' + req.ip)) throw new HttpError(429, 'slow_down', 'Too many requests. Please wait a moment.');
    const p = await placeFromToken(obj(req.body).t);
    await app.db.query('insert into place_state (place_id, scan_at) values ($1, now()) on conflict (place_id) do update set scan_at = now()', [p.id]);
    announce('floor');
    return { ok: true };
  });

  // "Call a waiter", water, napkins, the bill. A repeat press while one is open changes nothing.
  app.post('/api/calls', async (req) => {
    const b = obj(req.body);
    if (!orderLimit.allow('c:' + req.ip)) throw new HttpError(429, 'slow_down', 'Please wait a moment before asking again.');
    const p = await placeFromToken(b.t);
    const kind = b.kind === undefined ? 'waiter' : b.kind;
    if (typeof kind !== 'string' || !CALL_KINDS.includes(kind)) throw bad('invalid', `kind must be one of ${CALL_KINDS.join(', ')}`);
    // "something's wrong" carries a topic and the guest's own words, for the manager only
    let topic: string | null = null, note = '';
    if (kind === 'issue') {
      if (typeof b.topic !== 'string' || !(ISSUE_TOPICS as readonly string[]).includes(b.topic)) throw bad('invalid', `topic must be one of ${ISSUE_TOPICS.join(', ')}`);
      topic = b.topic; note = b.note === undefined ? '' : str(b.note, 'note', 0, 300).trim();
    } else if (b.topic !== undefined || b.note !== undefined) throw bad('invalid', 'Only a "something\'s wrong" call takes a topic and a note');
    const r = await app.db.query('insert into call (place_id, kind, topic, note) values ($1, $2, $3, $4) on conflict (place_id, kind) where done_at is null do nothing returning id', [p.id, kind, topic, note]);
    if (r.rowCount) announce('floor');
    return { ok: true, already: !r.rowCount };
  });

  // "Keep my table": the guest steps out and is back in 15, 30 or 60 minutes (0 = I'm back). Staff see "back by".
  app.post('/api/away', async (req) => {
    const b = obj(req.body);
    if (!orderLimit.allow('a:' + req.ip)) throw new HttpError(429, 'slow_down', 'Please wait a moment.');
    const p = await placeFromToken(b.t);
    if (p.kind !== 'table') throw bad('invalid', 'Only a table can be kept');
    if (![0, 15, 30, 60].includes(b.minutes as number)) throw bad('invalid', 'minutes must be 0, 15, 30 or 60');
    const until = b.minutes ? new Date(Date.now() + (b.minutes as number) * 60000) : null;
    await app.db.query('insert into place_state (place_id, away_until) values ($1, $2) on conflict (place_id) do update set away_until = $2', [p.id, until]);
    announce('floor');
    return { ok: true, awayUntil: until ? until.toISOString() : null };
  });

  app.post('/api/quote', async (req) => {
    if (!quoteLimit.allow('q:' + req.ip)) throw new HttpError(429, 'slow_down', 'Too many requests. Please wait a moment.');
    const b = obj(req.body);
    const p = await placeFromToken(b.t);
    return quote(app.db, b.items, p.kind);
  });

  app.post('/api/orders', async (req, reply) => {
    const b = obj(req.body);
    if (!orderLimit.allow('o:' + req.ip)) throw new HttpError(429, 'slow_down', 'Too many orders from this phone. Please wait a minute.');
    const p = await placeFromToken(b.t);
    const idem = str(b.idem, 'idem', 8, 80);
    const mode = b.mode === 'take' ? 'take' : b.mode === 'dine' || b.mode === undefined ? 'dine' : (() => { throw bad('invalid', 'mode must be dine or take'); })();
    const note = b.note === undefined || b.note === null ? '' : str(b.note, 'note', 0, 200);
    const car = b.car === undefined || b.car === null ? '' : str(b.car, 'car', 0, 40);
    const phone = b.phone === undefined || b.phone === null ? '' : str(b.phone, 'phone', 0, 10);
    if (phone && !/^[6-9][0-9]{9}$/.test(phone)) throw bad('invalid_phone', 'Please enter a 10-digit mobile number');
    const budget = b.budget === undefined || b.budget === null ? 0 : b.budget;
    if (typeof budget !== 'number' || !Number.isInteger(budget) || budget < 0 || budget > 240) throw bad('invalid', 'budget must be minutes from 0 to 240');
    if (b.group !== undefined) throw bad('invalid', 'Group and bus orders are not taken here');
    const out = await placeOrder(app.db, { placeId: p.id, mode, idem, note, car, budget, phone, items: cleanCart(b.items), diet: cleanDiet(b.diet), source: 'guest' });
    const order = await viewOrder(app.db, out.id);
    reply.status(out.replayed ? 200 : 201);
    return { order, replayed: out.replayed };
  });

  // The order id is a random UUID: knowing it is the right to see that order (and nothing else).
  const need = async (id: string): Promise<OrderView> => {
    if (!UUID.test(id)) throw new HttpError(404, 'not_found', 'Order not found');
    const o = await viewOrder(app.db, id);
    if (!o) throw new HttpError(404, 'not_found', 'Order not found');
    return o;
  };
  const guestView = (o: OrderView) => ({ ...o });

  app.get('/api/orders/:id', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    return { order: guestView(await need((req.params as { id: string }).id)) };
  });

  // Live status over Server-Sent Events. The phone falls back to polling the route above if this drops.
  app.get('/api/orders/:id/stream', async (req, reply: FastifyReply) => {
    const id = (req.params as { id: string }).id;
    if ((streams.get(req.ip) ?? 0) >= 6) throw new HttpError(429, 'slow_down', 'Too many open connections from this phone.');
    let last = JSON.stringify(guestView(await need(id)));
    reply.hijack();
    streams.set(req.ip, (streams.get(req.ip) ?? 0) + 1);
    const res = reply.raw;
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.write(`retry: 3000\nevent: order\ndata: ${last}\n\n`);
    let closed = false; let busy = false;
    const push = async () => {
      if (closed || busy) return; busy = true;
      try {
        const o = await viewOrder(app.db, id); if (!o) return end();
        const s = JSON.stringify(guestView(o));
        if (s !== last) { last = s; res.write(`event: order\ndata: ${s}\n\n`); }
        if (['served', 'paid', 'cancelled'].includes(o.status)) end();
      } catch { /* a missed push is repaired by the next change, the next tick, or the phone's poll */ } finally { busy = false; }
    };
    const onChange = (k: string) => { if (k === 'orders') void push(); };
    const tick = setInterval(() => { if (!closed) { void push(); res.write(': keep-alive\n\n'); } }, 20_000);
    const end = () => { if (closed) return; closed = true; const n = (streams.get(req.ip) ?? 1) - 1; if (n <= 0) streams.delete(req.ip); else streams.set(req.ip, n); clearInterval(tick); changes.off('change', onChange); res.end(); };
    changes.on('change', onChange);
    req.raw.on('close', end);
  });
}
