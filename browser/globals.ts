// Node globals the server code touches, for the browser build.
import { Buffer } from 'buffer';
const g = globalThis as any;
// the browser Buffer has no 'base64url' encoding; the server uses it for sign-in tokens and table codes
const toStr = Buffer.prototype.toString, from = Buffer.from;
Buffer.prototype.toString = function (enc?: string, ...rest: any[]) {
  if (enc === 'base64url') return toStr.call(this, 'base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return toStr.call(this, enc as any, ...rest);
} as any;
(Buffer as any).from = function (v: any, enc?: any, ...rest: any[]) {
  if (enc === 'base64url' && typeof v === 'string') { v = v.replace(/-/g, '+').replace(/_/g, '/'); enc = 'base64'; }
  return (from as any).call(Buffer, v, enc, ...rest);
};
g.Buffer ??= Buffer;
g.process ??= { env: {}, uptime: () => performance.now() / 1000, on() {}, nextTick: (f: () => void) => queueMicrotask(f) };
