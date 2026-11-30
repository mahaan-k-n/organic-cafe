// Runs the whole system on this machine with a throwaway embedded Postgres: no Docker, no setup.
//   npm run demo            then open http://localhost:8780/
// Data lives in a temp folder and disappears when you stop it. For real use, run the Docker image against a real database.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';
import { loadConfig } from '../src/config.ts';
import { createPool } from '../src/db.ts';
import { migrate } from '../src/migrate.ts';
import { buildApp } from '../src/app.ts';
import { ensureOwner, seedMenu } from '../src/seed.ts';

const port = Number(process.env.PORT ?? 8780);
const pgPort = Number(process.env.PGPORT ?? 54329);
const dir = path.join(os.tmpdir(), 'tocb-demo-pg-' + process.pid);
const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'tocb', password: 'tocb', port: pgPort, persistent: false, onLog: () => {}, onError: () => {} });
await pg.initialise(); await pg.start(); await pg.createDatabase('tocb');
const config = { ...loadConfig({ NODE_ENV: 'development', DATABASE_URL: `postgres://tocb:tocb@localhost:${pgPort}/tocb`, PORT: String(port), LOG_LEVEL: process.env.LOG_LEVEL ?? 'warn', GUEST_ORDERS_PER_MINUTE: '1000', LOGIN_PER_MINUTE: '1000', PUBLIC_PER_MINUTE: '100000' }) };
const db = createPool(config.databaseUrl);
await migrate(db); await seedMenu(db); await ensureOwner(db, 'owner', 'Owner', '482916');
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
await db.query("update setting set value = '\"TOCB-Guest\"'::jsonb where key = 'wifiName'").catch(() => {});
const app = await buildApp(db, config);
await app.listen({ port, host: '127.0.0.1' });
console.log(`TOCB demo on http://localhost:${port}/   (owner / PIN 482916)`);
const stop = async () => { await app.close(); await db.end(); await pg.stop(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); };
process.on('SIGINT', () => void stop()); process.on('SIGTERM', () => void stop());
