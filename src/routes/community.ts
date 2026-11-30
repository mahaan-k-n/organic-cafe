// The community board: what's on at the café, "I'm in" from guests, and requests to host a workshop or a kitchen takeover.
// Guests can read the board from anywhere; saying "I'm in" or asking to host needs a table's code, so only people in the café can.
import type { FastifyInstance } from 'fastify';
import { audit } from '../audit.ts';
import { HttpError, bad, obj, str } from '../http.ts';
import { need } from '../guards.ts';
import { announce } from '../events.ts';
import { tx } from '../db.ts';
import { verifyPlaceToken } from '../qr.ts';
import { Limiter } from '../limits.ts';
import type { App } from '../app.ts';

const KINDS = ['music', 'workshop', 'takeover', 'talk', 'market', 'other'];
const optText = (v: unknown, name: string, max: number) => (v === undefined || v === null ? '' : str(v, name, 0, max).trim());
const when = (v: unknown, name: string) => { if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) throw bad('invalid', `${name} must be a date and time`); return new Date(v); };
const view = (r: Record<string, any>) => ({
  id: Number(r.id), kind: r.kind, title: r.title, host: r.host, blurb: r.blurb, where: r.where_note, startsAt: r.starts_at.toISOString(), endsAt: r.ends_at ? r.ends_at.toISOString() : null,
  capacity: r.capacity, feePaise: r.fee_paise, going: Number(r.going ?? 0), full: r.capacity != null && Number(r.going ?? 0) >= r.capacity,
});

export async function communityRoutes(app: FastifyInstance & App) {
  const limit = new Limiter(app.config.guestOrdersPerMinute, 60_000);
  const placeOf = async (t: unknown) => {
    const id = typeof t === 'string' ? verifyPlaceToken(t, app.config.qrSecret) : null;
    if (!id) throw new HttpError(403, 'bad_code', 'Please scan the code on your table to do this.');
    return id;
  };
  const upcoming = (extra = '') => app.db.query(`select e.*, coalesce((select sum(seats) from event_rsvp r where r.event_id = e.id), 0) going
    from event e where e.active and coalesce(e.ends_at, e.starts_at + interval '3 hours') > now() ${extra} order by e.starts_at limit 30`);

  // ── guests ──
  app.get('/api/events', async (req) => {
    const device = (req.query as Record<string, unknown>).device;
    const r = await upcoming();
    const mine = typeof device === 'string' && device.length >= 16 && device.length <= 64
      ? new Map((await app.db.query('select event_id, seats from event_rsvp where device = $1', [device])).rows.map((x) => [Number(x.event_id), x.seats as number])) : new Map();
    return { events: r.rows.map((e) => ({ ...view(e), mySeats: mine.get(Number(e.id)) ?? 0 })) };
  });

  // "I'm in" for up to 6 seats; seats 0 takes the guest off the list. A full event refuses new seats.
  app.post('/api/events/:id/rsvp', async (req) => {
    const b = obj(req.body), id = Number((req.params as Record<string, string>).id);
    if (!limit.allow('r:' + req.ip)) throw new HttpError(429, 'slow_down', 'Please wait a moment.');
    await placeOf(b.t);
    const device = str(b.device, 'device', 16, 64), name = optText(b.name, 'name', 40);
    const seats = b.seats;
    if (typeof seats !== 'number' || !Number.isInteger(seats) || seats < 0 || seats > 6) throw bad('invalid', 'seats must be 0 to 6');
    return tx(app.db, async (c) => {
      // one event at a time, so two last-seat taps cannot both get in
      const e = (await c.query('select id, capacity, starts_at from event where id = $1 and active for update', [id])).rows[0];
      if (!e) throw new HttpError(404, 'not_found', 'This event is no longer on');
      if (seats === 0) { await c.query('delete from event_rsvp where event_id = $1 and device = $2', [id, device]); }
      else {
        if (e.capacity != null) {
          const others = Number((await c.query('select coalesce(sum(seats), 0) n from event_rsvp where event_id = $1 and device <> $2', [id, device])).rows[0].n);
          if (others + seats > e.capacity) throw new HttpError(409, 'full', others >= e.capacity ? 'This one is full' : `Only ${e.capacity - others} place${e.capacity - others === 1 ? '' : 's'} left`);
        }
        await c.query(`insert into event_rsvp (event_id, device, name, seats) values ($1, $2, $3, $4)
          on conflict (event_id, device) do update set seats = excluded.seats, name = excluded.name`, [id, device, name, seats]);
      }
      const going = Number((await c.query('select coalesce(sum(seats), 0) n from event_rsvp where event_id = $1', [id])).rows[0].n);
      announce('community');
      return { ok: true, going, mySeats: seats };
    });
  });

  app.post('/api/venue-requests', async (req) => {
    const b = obj(req.body);
    if (!limit.allow('v:' + req.ip)) throw new HttpError(429, 'slow_down', 'Please wait a moment.');
    const place = await placeOf(b.t);
    if (!['workshop', 'takeover', 'event'].includes(b.kind as string)) throw bad('invalid', 'kind must be workshop, takeover or event');
    const wanted = b.wantedOn === undefined || b.wantedOn === '' ? null : str(b.wantedOn, 'wantedOn', 10, 10);
    if (wanted && !/^\d{4}-\d{2}-\d{2}$/.test(wanted)) throw bad('invalid', 'wantedOn must be a date like 2026-12-20');
    const people = b.people === undefined || b.people === null ? null : b.people;
    if (people !== null && (typeof people !== 'number' || !Number.isInteger(people) || people < 1 || people > 200)) throw bad('invalid', 'people must be 1 to 200');
    const r = await app.db.query('insert into venue_request (name, contact, kind, wanted_on, people, message, from_place) values ($1,$2,$3,$4,$5,$6,$7) returning id',
      [str(b.name, 'name', 2, 60).trim(), str(b.contact, 'contact', 5, 80).trim(), b.kind, wanted, people, optText(b.message, 'message', 500), place]);
    announce('community');
    return { ok: true, id: Number(r.rows[0].id) };
  });

  // ── owner and counter ──
  const OWNERS = need('owner', 'billing');
  app.get('/api/staff/events', { onRequest: OWNERS }, async () => {
    const r = await upcoming();
    const rs = await app.db.query('select event_id, name, seats from event_rsvp where event_id = any($1) order by created_at', [r.rows.map((e) => e.id)]);
    return { events: r.rows.map((e) => ({ ...view(e), guests: rs.rows.filter((x) => Number(x.event_id) === Number(e.id)).map((x) => ({ name: x.name || 'Guest', seats: x.seats })) })) };
  });
  const eventBody = (b: Record<string, unknown>) => {
    if (!KINDS.includes(b.kind as string)) throw bad('invalid', `kind must be one of ${KINDS.join(', ')}`);
    const startsAt = when(b.startsAt, 'startsAt'), endsAt = b.endsAt ? when(b.endsAt, 'endsAt') : null;
    if (endsAt && endsAt <= startsAt) throw bad('invalid', 'endsAt must be after startsAt');
    const cap = b.capacity === undefined || b.capacity === null ? null : b.capacity;
    if (cap !== null && (typeof cap !== 'number' || !Number.isInteger(cap) || cap < 1 || cap > 500)) throw bad('invalid', 'capacity must be 1 to 500');
    const fee = b.feeRupees === undefined ? 0 : b.feeRupees;
    if (typeof fee !== 'number' || !Number.isInteger(fee) || fee < 0 || fee > 100000) throw bad('invalid', 'feeRupees must be a whole number of rupees');
    return [b.kind, str(b.title, 'title', 3, 80).trim(), optText(b.host, 'host', 60), optText(b.blurb, 'blurb', 300), optText(b.where, 'where', 40), startsAt, endsAt, cap, fee * 100] as const;
  };
  app.post('/api/staff/events', { onRequest: need('owner') }, async (req) => {
    const v = eventBody(obj(req.body));
    const r = await app.db.query(`insert into event (kind, title, host, blurb, where_note, starts_at, ends_at, capacity, fee_paise, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [...v, req.user!.id]);
    await audit(app.db, { actorId: req.user!.id, actorRole: req.user!.role, action: 'event.create', entity: 'event', entityId: String(r.rows[0].id), detail: { title: v[1] }, ip: req.ip });
    announce('community');
    return { ok: true, id: Number(r.rows[0].id) };
  });
  app.delete('/api/staff/events/:id', { onRequest: need('owner') }, async (req) => {
    const id = Number((req.params as Record<string, string>).id);
    const r = await app.db.query('update event set active = false where id = $1 and active returning title', [id]);
    if (!r.rowCount) throw new HttpError(404, 'not_found', 'No such event');
    await audit(app.db, { actorId: req.user!.id, actorRole: req.user!.role, action: 'event.cancel', entity: 'event', entityId: String(id), detail: { title: r.rows[0].title }, ip: req.ip });
    announce('community');
    return { ok: true };
  });
  app.get('/api/staff/venue-requests', { onRequest: OWNERS }, async () => {
    const r = await app.db.query(`select v.*, to_char(v.wanted_on, 'YYYY-MM-DD') wanted, p.label from venue_request v left join place p on p.id = v.from_place order by (v.status = 'new') desc, v.created_at desc limit 100`);
    return { requests: r.rows.map((x) => ({ id: Number(x.id), name: x.name, contact: x.contact, kind: x.kind, wantedOn: x.wanted ?? null, people: x.people, message: x.message, status: x.status, from: x.label, at: x.created_at.toISOString() })) };
  });
  app.patch('/api/staff/venue-requests/:id', { onRequest: need('owner') }, async (req) => {
    const id = Number((req.params as Record<string, string>).id), b = obj(req.body);
    if (!['accepted', 'declined', 'new'].includes(b.status as string)) throw bad('invalid', 'status must be accepted, declined or new');
    const r = await app.db.query('update venue_request set status = $2 where id = $1 returning id', [id, b.status]);
    if (!r.rowCount) throw new HttpError(404, 'not_found', 'No such request');
    await audit(app.db, { actorId: req.user!.id, actorRole: req.user!.role, action: 'venue_request.' + b.status, entity: 'venue_request', entityId: String(id), ip: req.ip });
    announce('community');
    return { ok: true };
  });
}
