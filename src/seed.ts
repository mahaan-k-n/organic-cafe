import fs from 'node:fs';
import type { Db } from './db.ts';
import { tx } from './db.ts';
import { hashPin, pinProblem } from './auth.ts';

type Menu = {
  cats: Record<string, string>;
  menu: Array<{ id: string; name: string; kn?: string; desc?: string; price: number; was?: number; cat: string; veg?: boolean; prep: number; eat: number; pack?: boolean; spice?: number; allergens?: string[]; includes?: string[]; pop?: boolean; chef?: boolean;
    tags?: string[]; kcal?: number; protein?: number; lunch?: boolean; og?: 'no' | 'ask' | 'yes' }>;
  /** Kaadu's bus-group sets; no longer loaded (group and bus orders were removed for TOCB). */
  sets?: unknown[];
  tables: string[]; bays: string[];
  builders: Record<string, unknown>; thali: unknown;
  /** Table labels shown to staff and guests ("Ground 1"); the id stays short for the QR code. */
  tableLabels?: Record<string, string>;
  /** Places that are not tables: [id, kind, label]. Defaults to the counter only. */
  extraPlaces?: Array<[string, string, string]>;
  /** Opening stock for counted goods: [item id, stock, batch, shelf days]. */
  stock?: Array<[string, number, string, number]>;
  /** Settings that differ from the café defaults below (the test fixture uses this for the old Kaadu values). */
  settings?: Record<string, unknown>;
  /** Kitchen sections (see stations.ts). Without it the café keeps the two lines: main kitchen and bar. */
  stations?: unknown[];
};

/** The menu the café runs on. Tests pass their own fixture instead. */
export const MENU_FILE = new URL('../data/menu.json', import.meta.url);

// GST is 0 until the owner and their accountant confirm the rate; the card prices are final prices.
export const DEFAULT_SETTINGS: Record<string, unknown> = { lunchFrom: 12, waitDish: 'shakshouka', cafe: 'The Organic Café & Bakehouse', address: 'Gokulam 3rd Stage, Mysuru', invoicePrefix: 'TOCB-', gstRate: 0, gstMode: 'incl', gstin: '', googleReviewUrl: '', banStart: 21, maxDiscountPct: 25 };

/** Loads the sample menu, places and defaults. Safe to run twice: existing rows are left alone, so owner edits survive a reseed. */
export async function seedMenu(db: Db, file: URL | string = MENU_FILE): Promise<{ items: number }> {
  const m: Menu = JSON.parse(fs.readFileSync(file, 'utf8'));
  return tx(db, async (c) => {
    let sort = 0;
    for (const [id, name] of Object.entries(m.cats)) await c.query('insert into menu_category (id, name, sort) values ($1, $2, $3) on conflict (id) do nothing', [id, name, sort++]);
    for (const i of m.menu) {
      await c.query(
        `insert into menu_item (id, category_id, name, name_kn, description, price_paise, was_price_paise, veg, prep_min, eat_min, is_pack, spice, allergens, includes, popular, chef_pick, tags, kcal, protein_g, lunch, onion_garlic)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) on conflict (id) do nothing`,
        [i.id, i.cat, i.name, i.kn ?? null, i.desc ?? '', i.price * 100, i.was ? i.was * 100 : null, i.veg !== false, i.prep, i.eat, !!i.pack, i.spice ?? 0, i.allergens ?? [], i.includes ?? [], !!i.pop, !!i.chef,
         i.tags ?? [], i.kcal ?? null, i.protein ?? null, !!i.lunch, i.og ?? 'ask']);
    }
    let n = 0;
    for (const t of m.tables) await c.query("insert into place (id, kind, label, sort) values ($1, 'table', $2, $3) on conflict (id) do nothing", [t, m.tableLabels?.[t] ?? t, n++]);
    for (const b of m.bays ?? []) await c.query("insert into place (id, kind, label, sort) values ($1, 'bay', $2, $3) on conflict (id) do nothing", [b, 'Parking ' + b, n++]);
    for (const [id, kind, label] of m.extraPlaces ?? [['COUNTER', 'counter', 'Counter']]) await c.query('insert into place (id, kind, label, sort) values ($1, $2, $3, $4) on conflict (id) do nothing', [id, kind, label, n++]);
    for (const [k, v] of Object.entries(m.builders)) await c.query('insert into builder_def (key, def) values ($1, $2) on conflict (key) do nothing', [k, JSON.stringify(v)]);
    if (m.thali) await c.query("insert into builder_def (key, def) values ('thali', $1) on conflict (key) do nothing", [JSON.stringify(m.thali)]);
    // opening stock for counted goods (bakery, shop); the counter keeps it current after that
    for (const [id, stock, batch, shelf] of m.stock ?? [])
      await c.query('insert into pack_stock (item_id, stock, batch, shelf_days, made_on) values ($1,$2,$3,$4,current_date) on conflict (item_id) do nothing', [id, stock, batch, shelf]);
    if (m.stations) await c.query("insert into setting (key, value) values ('stations', $1) on conflict (key) do nothing", [JSON.stringify(m.stations)]);
    for (const [k, v] of Object.entries({ ...DEFAULT_SETTINGS, ...m.settings })) await c.query('insert into setting (key, value) values ($1, $2) on conflict (key) do nothing', [k, JSON.stringify(v)]);
    return { items: m.menu.length };
  });
}

/** Creates the first owner if none exists. The PIN comes from the caller; nothing is ever printed or defaulted here. */
export async function ensureOwner(db: Db, handle: string, name: string, pin: string): Promise<boolean> {
  const bad = pinProblem(pin);
  if (bad) throw new Error(bad);
  const has = await db.query("select 1 from staff_user where role = 'owner' limit 1");
  if (has.rowCount) return false;
  await db.query("insert into staff_user (handle, name, role, pin_hash) values ($1, $2, 'owner', $3)", [handle, name, await hashPin(pin)]);
  return true;
}
