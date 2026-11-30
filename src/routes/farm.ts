import type { FastifyInstance } from 'fastify';
// Farm to fork: the farms and makers TOCB buys from, and which dishes use them. Guests read; only the owner changes them.
import { audit } from '../audit.ts';
import { announce } from '../events.ts';
import { need } from '../guards.ts';
import { bad, HttpError, obj, str } from '../http.ts';
import { tx } from '../db.ts';
import type { App } from '../app.ts';

const opt = (v: unknown, name: string, max: number): string | null => (v === undefined || v === null || v === '' ? null : str(v, name, 1, max));
const idOf = (v: unknown): number => { const n = Number(v); if (!Number.isInteger(n) || n < 1) throw bad('invalid', 'id must be a positive whole number'); return n; };

export async function farmRoutes(app: FastifyInstance & App): Promise<void> {
  const list = async (all: boolean) => {
    const f = await app.db.query(`select id, name, place, grows, note, active from farm ${all ? '' : 'where active'} order by name`);
    const s = await app.db.query('select s.farm_id, s.item_id, s.what from item_source s join menu_item m on m.id = s.item_id where m.active order by m.name');
    return f.rows.map((r) => ({ id: r.id, name: r.name, place: r.place, grows: r.grows, note: r.note, active: r.active,
      items: s.rows.filter((x) => x.farm_id === r.id).map((x) => ({ id: x.item_id, what: x.what })) }));
  };
  app.get('/api/farms', async (_req, reply) => { reply.header('cache-control', 'no-cache'); return { farms: await list(false) }; });
  app.get('/api/staff/farms', { onRequest: need('owner', 'billing', 'kitchen') }, async () => ({ farms: await list(true) }));

  app.post('/api/staff/farms', { onRequest: need('owner') }, async (req) => {
    const b = obj(req.body);
    const name = str(b.name, 'name', 1, 60).trim(); if (!name) throw bad('invalid', 'name is required');
    const r = await app.db.query<{ id: number }>('insert into farm (name, place, grows, note) values ($1,$2,$3,$4) returning id', [name, opt(b.place, 'place', 60), opt(b.grows, 'grows', 120), opt(b.note, 'note', 300)]);
    const id = r.rows[0]!.id;
    await audit(app.db, { actorId: req.user!.id, actorRole: req.user!.role, action: 'farm.add', entity: 'farm', entityId: String(id), detail: { name }, ip: req.ip });
    announce('menu');
    return { ok: true, id };
  });

  app.patch('/api/staff/farms/:id', { onRequest: need('owner') }, async (req) => {
    const id = idOf((req.params as { id: string }).id), b = obj(req.body);
    if (typeof b.active !== 'boolean') throw bad('invalid', 'active must be true or false');
    const r = await app.db.query('update farm set active = $2 where id = $1', [id, b.active]);
    if (!r.rowCount) throw new HttpError(404, 'not_found', 'No such farm');
    await audit(app.db, { actorId: req.user!.id, actorRole: req.user!.role, action: b.active ? 'farm.show' : 'farm.hide', entity: 'farm', entityId: String(id), ip: req.ip });
    announce('menu');
    return { ok: true };
  });

  /** Replaces which dishes use this farm. Body: { items: [{ id, what }] }. */
  app.put('/api/staff/farms/:id/items', { onRequest: need('owner') }, async (req) => {
    const id = idOf((req.params as { id: string }).id), b = obj(req.body);
    if (!Array.isArray(b.items) || b.items.length > 80) throw bad('invalid', 'items must be a list of up to 80 dishes');
    const rows = b.items.map((x) => { const o = obj(x); return { item: str(o.id, 'id', 1, 40), what: str(o.what, 'what', 1, 40).trim() }; });
    if (new Set(rows.map((r) => r.item)).size !== rows.length) throw bad('invalid', 'a dish is listed twice');
    await tx(app.db, async (c) => {
      const f = await c.query('select 1 from farm where id = $1 for update', [id]);
      if (!f.rowCount) throw new HttpError(404, 'not_found', 'No such farm');
      if (rows.length) {
        const known = await c.query<{ id: string }>('select id from menu_item where id = any($1)', [rows.map((r) => r.item)]);
        const miss = rows.find((r) => !known.rows.some((k) => k.id === r.item));
        if (miss) throw bad('invalid', `${miss.item} is not on the menu`);
      }
      await c.query('delete from item_source where farm_id = $1', [id]);
      for (const r of rows) await c.query('insert into item_source (item_id, farm_id, what) values ($1,$2,$3)', [r.item, id, r.what]);
    });
    await audit(app.db, { actorId: req.user!.id, actorRole: req.user!.role, action: 'farm.items', entity: 'farm', entityId: String(id), detail: { items: rows.length }, ip: req.ip });
    announce('menu');
    return { ok: true };
  });
}
