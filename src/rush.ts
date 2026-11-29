import type { Db } from './db.ts';
import { LINES, backlog, waitMin } from './load.ts';
import { loadOpen } from './orders.ts';
import { floor } from './floor.ts';

type Level = 'quiet' | 'steady' | 'busy' | 'slammed';
const levelOf = (n: number): Level => (n < 25 ? 'quiet' : n < 50 ? 'steady' : n < 75 ? 'busy' : 'slammed');

export type RushIn = { q: number; used: number; tables: number; bays: number; nBays: number; waiting: number };

/** One 0-100 score from the live kitchen queue, tables and (where a café has them) parking bays.
 *  A café with no bays gives the bays' share of the score to its tables, so a full house still reads as full. */
export function rushScore(i: RushIn) {
  const k = Math.min(1, i.q / 15), occ = i.tables ? i.used / i.tables : 0, bo = i.nBays ? i.bays / i.nBays : 0, w = i.waiting ? 0.08 : 0;
  const score = Math.round(100 * Math.min(1, 0.6 * k + (i.nBays ? 0.28 * occ + 0.12 * bo : 0.4 * occ) + w));
  return { score, level: levelOf(score), projected: score, projectedLevel: levelOf(score) };
}

export async function rush(db: Db, now = Date.now()) {
  const [open, fl] = await Promise.all([loadOpen(db), floor(db, now)]);
  const bl = backlog(open, now), q = Math.max(bl.k / LINES.k, bl.b / LINES.b);
  const tables = fl.places.filter((p) => p.kind === 'table'), bays = fl.places.filter((p) => p.kind === 'bay');
  const used = tables.filter((p) => p.state !== 'free' && p.state !== 'clearing').length;
  const bayUsed = bays.filter((p) => p.state !== 'free').length;
  const waiting = fl.places.filter((p) => p.state === 'waiting').length;
  // the "ready in about N min" line uses one everyday dish the owner picks (setting waitDish)
  const st = (await db.query<{ value: unknown }>("select value from setting where key = 'waitDish'")).rows[0];
  const dish = (await db.query<{ prep_min: string; category_id: string }>('select prep_min, category_id from menu_item where id = $1', [typeof st?.value === 'string' ? st.value : 'idli'])).rows[0];
  const r = rushScore({ q, used, tables: tables.length, bays: bayUsed, nBays: bays.length, waiting });
  const openCount = (await db.query<{ n: string }>("select count(*) n from orders where status in ('new','cooking','ready','served')")).rows[0]!.n;
  return {
    ...r, incoming: null, queue: Math.round(q),
    wait: waitMin([{ cat: dish?.category_id ?? 'si', prep: Number(dish?.prep_min ?? 4), qty: 2, pack: false }], false, bl), tablesUsed: used, tables: tables.length, baysUsed: bayUsed, bays: bays.length, waiting, open: Number(openCount),
    backlog: { k: Math.round(bl.k * 100) / 100, b: Math.round(bl.b * 100) / 100 },
  };
}

/** Modelled demand by hour until real sales history exists. Replace with the average of the last four same-weekday days. */
export function forecast(dayIndex: number, banStart: number) {
  const wk = dayIndex === 0 || dayIndex === 6 ? 1.35 : 1, out: Array<{ h: number; n: number }> = [];
  const g = (h: number, c: number, a: number, w: number) => a * Math.exp(-Math.pow((h - c) / w, 2));
  for (let h = 7; h <= 22; h++) {
    let v = g(h, 9, 11, 1.4) + g(h, 13.2, 14, 1.6) + g(h, banStart - 1.6, 27, 1.5) + 3;
    if (h >= banStart) v *= 0.15;
    out.push({ h, n: Math.round(v * wk) });
  }
  return out;
}
