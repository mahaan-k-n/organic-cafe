import type { Db } from './db.ts';

/** Minutes before something becomes an alert for staff. */
export const ALERT = { unacked: 3, unserved: 3, call: 2, clearing: 4 } as const;
export const CALL_LABEL: Record<string, string> = { waiter: 'a waiter', water: 'water', napkins: 'napkins', bill: 'the bill', fan: 'the fan or cooler', cushion: 'a cushion', dogbowl: 'a water bowl for their dog', wifi: 'help: Wi-Fi is down', issue: 'the manager' };
export const CALL_KINDS = Object.keys(CALL_LABEL);
export const ISSUE_TOPICS = ['food', 'service', 'washroom', 'comfort', 'other'] as const;
export const BROWSING_MIN = 10;

export type PlaceState = 'free' | 'browsing' | 'ordered' | 'waiting' | 'dining' | 'clearing';
type FOrder = { id: string; token: number; status: string; createdAt: number; readyAt: number | null; servedAt: number | null; ackAt: number | null };
type FCall = { kind: string; at: number };

const mins = (t: number, now: number) => Math.max(0, (now - t) / 60000);

/** What a table or bay is doing right now, from its unpaid orders, open calls and flags. Pure, so it is easy to test. */
export function stateOf(orders: FOrder[], calls: FCall[], flags: { scanAt: number | null; clearingAt: number | null }, now: number): { state: PlaceState; since: number | null } {
  const open = orders.filter((o) => ['new', 'cooking', 'ready'].includes(o.status));
  if (open.length) {
    const un = open.find((o) => o.status === 'new' && !o.ackAt && mins(o.createdAt, now) >= ALERT.unacked);
    const un2 = open.find((o) => o.status === 'ready' && o.readyAt && mins(o.readyAt, now) >= ALERT.unserved);
    const call = calls.find((c) => mins(c.at, now) >= ALERT.call);
    const hit = un ? un.createdAt : un2 ? un2.readyAt : call ? call.at : null;
    if (hit) return { state: 'waiting', since: hit };
    return { state: 'ordered', since: Math.min(...open.map((o) => o.createdAt)) };
  }
  const served = orders.filter((o) => o.status === 'served');
  if (served.length) return { state: 'dining', since: Math.min(...served.map((o) => o.servedAt ?? now)) };
  if (flags.clearingAt) return { state: 'clearing', since: flags.clearingAt };
  if (flags.scanAt && mins(flags.scanAt, now) < BROWSING_MIN) return { state: 'browsing', since: flags.scanAt };
  return { state: 'free', since: null };
}

export type Alert = { key: string; place: string; kind: 'unacked' | 'unserved' | 'call' | 'clearing' | 'issue'; callKind?: string; message: string; mins: number };

export async function floor(db: Db, now = Date.now()) {
  const [pl, os, cs, st] = await Promise.all([
    db.query<{ id: string; kind: string; label: string }>("select id, kind, label from place where active and kind in ('table','bay') order by sort, id"),
    db.query("select id, token, status, place_id, assigned_place, created_at, ready_at, served_at, ack_at from orders where status in ('new','cooking','ready','served')"),
    db.query('select place_id, kind, created_at, topic, note from call where done_at is null order by created_at'),
    db.query('select place_id, scan_at, clearing_at, away_until from place_state'),
  ]);
  const label = new Map(pl.rows.map((p) => [p.id, p.label]));
  const ord = new Map<string, FOrder[]>(); const orderPlace = new Map<string, string>();
  for (const o of os.rows) {
    const p: string = o.assigned_place ?? o.place_id; orderPlace.set(o.id, p);
    const l = ord.get(p) ?? []; l.push({ id: o.id, token: o.token, status: o.status, createdAt: o.created_at.getTime(), readyAt: o.ready_at?.getTime() ?? null, servedAt: o.served_at?.getTime() ?? null, ackAt: o.ack_at?.getTime() ?? null }); ord.set(p, l);
  }
  const calls = new Map<string, Array<FCall & { topic?: string | null; note?: string }>>();
  for (const c of cs.rows) { const l = calls.get(c.place_id) ?? []; l.push({ kind: c.kind, at: c.created_at.getTime(), topic: c.topic, note: c.note }); calls.set(c.place_id, l); }
  const flags = new Map(st.rows.map((r) => [r.place_id, { scanAt: r.scan_at?.getTime() ?? null, clearingAt: r.clearing_at?.getTime() ?? null }]));

  // "keep my table": shown to staff while the time is still ahead
  const away = new Map(st.rows.filter((r) => r.away_until && r.away_until.getTime() > now).map((r) => [r.place_id as string, (r.away_until as Date).toISOString()]));
  const places = pl.rows.map((p) => {
    const o = ord.get(p.id) ?? [], c = calls.get(p.id) ?? [];
    const s = stateOf(o, c, flags.get(p.id) ?? { scanAt: null, clearingAt: null }, now);
    return { id: p.id, kind: p.kind, label: p.label, state: s.state, since: s.since ? new Date(s.since).toISOString() : null, orders: o.map((x) => ({ id: x.id, token: x.token, status: x.status })), calls: c.map((x) => x.kind),
      // the same calls with their time and, for a "something's wrong", the topic and the guest's words
      callList: c.map((x) => ({ kind: x.kind, at: new Date(x.at).toISOString(), topic: x.topic ?? null, note: x.note ?? '' })),
      awayUntil: away.get(p.id) ?? null };
  });

  const alerts: Alert[] = [];
  for (const o of os.rows) {
    const p = orderPlace.get(o.id)!;
    if (o.status === 'new' && !o.ack_at && mins(o.created_at.getTime(), now) >= ALERT.unacked) alerts.push({ key: 'o' + o.id, place: p, kind: 'unacked', message: `${label.get(p) ?? p} order #${o.token} is waiting`, mins: Math.floor(mins(o.created_at.getTime(), now)) });
    if (o.status === 'ready' && o.ready_at && mins(o.ready_at.getTime(), now) >= ALERT.unserved) alerts.push({ key: 'r' + o.id, place: p, kind: 'unserved', message: `#${o.token} is ready and waiting for ${label.get(p) ?? p}`, mins: Math.floor(mins(o.ready_at.getTime(), now)) });
  }
  // a guest's "something's wrong" goes to the manager at once, with their own words; other calls alert after two minutes
  for (const c of cs.rows) if (c.kind === 'issue') alerts.push({ key: `i${c.place_id}`, place: c.place_id, kind: 'issue', callKind: 'issue', message: `${label.get(c.place_id) ?? c.place_id}: something's wrong (${c.topic})${c.note ? ': "' + c.note + '"' : ''}`, mins: Math.floor(mins(c.created_at.getTime(), now)) });
  for (const c of cs.rows) if (c.kind !== 'issue' && mins(c.created_at.getTime(), now) >= ALERT.call) alerts.push({ key: `c${c.place_id}${c.kind}`, place: c.place_id, kind: 'call', callKind: c.kind, message: `${label.get(c.place_id) ?? c.place_id} asked for ${CALL_LABEL[c.kind]}`, mins: Math.floor(mins(c.created_at.getTime(), now)) });
  for (const p of places) if (p.state === 'clearing' && p.since && mins(Date.parse(p.since), now) >= ALERT.clearing) alerts.push({ key: 'x' + p.id, place: p.id, kind: 'clearing', message: `${p.label} needs clearing`, mins: Math.floor(mins(Date.parse(p.since), now)) });
  alerts.sort((a, b) => b.mins - a.mins);
  return { places, alerts };
}

/** How late a ticket is, in minutes and a level the kitchen screen can colour. */
export function ticketHealth(o: { status: string; created_at: Date; cook_at: Date | null; ready_at: Date | null; span_min: string | number }, now: number): { mins: number; level: 'ok' | 'slow' | 'late' } {
  if (o.status === 'new') { const m = mins(o.created_at.getTime(), now); return { mins: Math.floor(m), level: m >= ALERT.unacked ? 'late' : m >= 2 ? 'slow' : 'ok' }; }
  if (o.status === 'cooking' && o.cook_at) { const m = mins(o.cook_at.getTime(), now), span = Number(o.span_min) || 8; return { mins: Math.floor(m), level: m > span * 1.2 ? 'late' : m > span * 0.8 ? 'slow' : 'ok' }; }
  if (o.status === 'ready' && o.ready_at) { const m = mins(o.ready_at.getTime(), now); return { mins: Math.floor(m), level: m >= ALERT.unserved ? 'late' : m >= 1.5 ? 'slow' : 'ok' }; }
  return { mins: 0, level: 'ok' };
}
