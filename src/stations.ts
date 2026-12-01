// Kitchen sections ("stations"). One kitchen can have several counters: chai, coffee, pizzeria, paratha... Each order line
// goes to the first section that names its item, then its builder, then its category; anything else goes to the default.
// The list lives in the 'stations' setting (seeded from the menu file). A café without it keeps the two lines of the load model.
import type { Db, Tx } from './db.ts';
import { BAR_CATS } from './load.ts';

export type Station = { id: string; name: string; cats?: string[]; items?: string[]; builders?: string[]; default?: boolean };

export const FALLBACK_STATIONS: Station[] = [
  { id: 'k', name: 'Main kitchen', default: true },
  { id: 'b', name: 'Bar & dessert', cats: [...BAR_CATS] },
];

const list = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : undefined;
/** Keeps only well-formed sections, so a bad setting can never stop orders. */
export function cleanStations(v: unknown): Station[] {
  if (!Array.isArray(v)) return FALLBACK_STATIONS;
  const out: Station[] = [];
  for (const s of v) {
    if (!s || typeof s !== 'object') continue;
    const o = s as Record<string, unknown>;
    if (typeof o.id !== 'string' || !/^[a-z0-9-]{1,20}$/.test(o.id) || typeof o.name !== 'string' || out.some((x) => x.id === o.id)) continue;
    out.push({ id: o.id, name: o.name.slice(0, 40), cats: list(o.cats), items: list(o.items), builders: list(o.builders), default: o.default === true });
  }
  return out.length ? out : FALLBACK_STATIONS;
}

export async function loadStations(db: Db | Tx): Promise<Station[]> {
  const r = await db.query<{ value: unknown }>("select value from setting where key = 'stations'");
  return cleanStations(r.rows[0]?.value);
}

export function stationOf(st: Station[], itemId: string, cat: string): string {
  for (const s of st) if (s.items?.includes(itemId)) return s.id;
  const bk = itemId.startsWith('bld_') ? itemId.split('_')[1] : undefined;
  if (bk) for (const s of st) if (s.builders?.includes(bk)) return s.id;
  for (const s of st) if (s.cats?.includes(cat)) return s.id;
  return (st.find((s) => s.default) ?? st[0]!).id;
}
