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
import { seedDemo } from '../src/demo-data.ts';

const port = Number(process.env.PORT ?? 8780);
const pgPort = Number(process.env.PGPORT ?? 54329);
const dir = path.join(os.tmpdir(), 'tocb-demo-pg-' + process.pid);
const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'tocb', password: 'tocb', port: pgPort, persistent: false, onLog: () => {}, onError: () => {} });
await pg.initialise(); await pg.start(); await pg.createDatabase('tocb');
const config = { ...loadConfig({ NODE_ENV: 'development', DATABASE_URL: `postgres://tocb:tocb@localhost:${pgPort}/tocb`, PORT: String(port), LOG_LEVEL: process.env.LOG_LEVEL ?? 'warn', GUEST_ORDERS_PER_MINUTE: '1000', LOGIN_PER_MINUTE: '1000', PUBLIC_PER_MINUTE: '100000' }) };
const db = createPool(config.databaseUrl);
await migrate(db); await seedMenu(db); await ensureOwner(db, 'owner', 'Owner', '482916');
await seedDemo(db);
const app = await buildApp(db, config);
await app.listen({ port, host: '127.0.0.1' });
console.log(`TOCB demo on http://localhost:${port}/   (owner / PIN 482916)`);
const stop = async () => { await app.close(); await db.end(); await pg.stop(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(0); };
process.on('SIGINT', () => void stop()); process.on('SIGTERM', () => void stop());
