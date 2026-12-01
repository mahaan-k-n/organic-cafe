// node:fs for the browser build: the migration files and the menu are built into the bundle, keyed by file name.
import { FILES } from './files.gen.ts';
const nameOf = (p: unknown) => String(p instanceof URL ? p.pathname : p).split('/').filter(Boolean).pop() ?? '';
export function readdirSync(p: unknown) { const dir = nameOf(p); return Object.keys(FILES).filter((k) => k.startsWith(dir + '/')).map((k) => k.slice(dir.length + 1)).sort(); }
export function readFileSync(p: unknown) { const want = nameOf(p); const k = Object.keys(FILES).find((x) => x.endsWith('/' + want)); if (!k) throw new Error('no file ' + want); return FILES[k]!; }
export default { readdirSync, readFileSync };
