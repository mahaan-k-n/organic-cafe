// A small stand-in for Fastify in the browser build: the same route, hook and reply calls the server code uses, answered
// in the page instead of over HTTP. The route handlers are the real ones from src/; only the transport is different.
import { EventEmitter } from 'events';

type Hook = (req: Req, reply: Reply) => Promise<unknown> | unknown;
type Handler = (req: Req, reply: Reply) => Promise<unknown> | unknown;
type Route = { method: string; parts: string[]; url: string; pre: Hook[]; handler: Handler };
export type Req = {
  method: string; url: string; headers: Record<string, string>; query: Record<string, string>; params: Record<string, string>;
  body: unknown; ip: string; cookies: Record<string, string>; user: unknown; raw: EventEmitter; log: { info(): void; error(..._a: unknown[]): void; warn(): void };
};
export type Out = { status: number; headers: Record<string, string>; body: string; cookies: Array<{ name: string; value: string; clear: boolean }> };
export type Writer = { writeHead(s: number, h?: Record<string, string>): void; write(chunk: string): void; end(): void };

export class Reply {
  statusCode = 200; headers: Record<string, string> = {}; sent = false; hijacked = false; payload: unknown = undefined;
  cookies: Out['cookies'] = []; raw: Writer;
  constructor(raw: Writer) { this.raw = raw; }
  status(n: number) { this.statusCode = n; return this; }
  code(n: number) { return this.status(n); }
  header(k: string, v: string) { this.headers[k.toLowerCase()] = String(v); return this; }
  type(t: string) { return this.header('content-type', t); }
  send(p?: unknown) { this.payload = p; this.sent = true; return this; }
  redirect(url: string) { this.statusCode = 302; this.headers.location = url; this.sent = true; return this; }
  setCookie(name: string, value: string) { this.cookies.push({ name, value, clear: false }); return this; }
  clearCookie(name: string) { this.cookies.push({ name, value: '', clear: true }); return this; }
  hijack() { this.hijacked = true; return this; }
}

const noLog = { info() {}, error(...a: unknown[]) { console.error(...a); }, warn() {} };
const split = (u: string) => u.split('/').filter(Boolean);

export function Fastify(_opts?: unknown) {
  const routes: Route[] = [];
  const hooks: Record<string, Hook[]> = { onRequest: [], onSend: [] };
  const onRoute: Array<(r: { method: string; url: string }) => void> = [];
  let onError: (e: any, req: Req, reply: Reply) => unknown = (e, _q, r) => r.status(500).send({ error: { code: 'server_error', message: String(e?.message ?? e) } });
  let notFound: Handler = (_q, r) => r.status(404).send({ error: { code: 'not_found', message: 'Not found' } });
  const app: any = {
    log: noLog,
    decorate(k: string, v: unknown) { app[k] = v; return app; },
    decorateRequest() { return app; },
    addHook(name: string, fn: any) { if (name === 'onRoute') onRoute.push(fn); else (hooks[name] ??= []).push(fn); return app; },
    async register(plugin: (a: unknown) => unknown) { await plugin(app); return app; },
    setErrorHandler(fn: typeof onError) { onError = fn; },
    setNotFoundHandler(fn: Handler) { notFound = fn; },
    async listen() { return ''; }, async close() {},
  };
  for (const m of ['get', 'post', 'patch', 'put', 'delete']) {
    app[m] = (url: string, a: any, b?: Handler) => {
      const opts = b ? a : {}, handler = (b ?? a) as Handler;
      const pre = [opts.onRequest ?? [], opts.preHandler ?? []].flat();
      routes.push({ method: m.toUpperCase(), parts: split(url), url, pre, handler });
      onRoute.forEach((f) => f({ method: m.toUpperCase(), url }));
      return app;
    };
  }
  const match = (method: string, path: string) => {
    const got = split(path);
    for (const r of routes) {
      if (r.method !== method) continue;
      const params: Record<string, string> = {}; let ok = true;
      for (let i = 0; i < r.parts.length; i++) {
        const p = r.parts[i]!;
        if (p === '*') { params['*'] = got.slice(i).join('/'); break; }
        if (i >= got.length) { ok = false; break; }
        if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(got[i]!); else if (p !== got[i]) { ok = false; break; }
        if (i === r.parts.length - 1 && got.length !== r.parts.length) ok = false;
      }
      if (ok && (r.parts.length || !got.length)) return { r, params };
    }
    return null;
  };
  /** Runs one request through the hooks and the route, exactly as the server would. A hijacked reply (a live stream) keeps writing to raw. */
  app.handle = async (q: { method: string; url: string; body?: unknown; headers?: Record<string, string>; cookies?: Record<string, string> }, raw: Writer & { close?: EventEmitter }): Promise<Out | null> => {
    const u = new URL(q.url, 'http://tocb.local');
    const req: Req = { method: q.method, url: u.pathname + u.search, headers: { host: 'tocb.local', ...(q.headers ?? {}) }, query: Object.fromEntries(u.searchParams),
      params: {}, body: q.body, ip: '127.0.0.1', cookies: q.cookies ?? {}, user: null, raw: raw.close ?? new EventEmitter(), log: noLog };
    const reply = new Reply(raw);
    const m = match(q.method, u.pathname);
    try {
      for (const h of hooks.onRequest!) { await h(req, reply); if (reply.sent) break; }
      if (!reply.sent) {
        if (!m) await notFound(req, reply);
        else {
          req.params = m.params;
          for (const h of m.r.pre) { await h(req, reply); if (reply.sent) break; }
          if (!reply.sent) { const v = await m.r.handler(req, reply); if (!reply.sent && !reply.hijacked && v !== undefined) reply.send(v); }
        }
      }
    } catch (e) { await onError(e, req, reply); }
    if (reply.hijacked) return null;
    for (const h of hooks.onSend!) { try { await h(req, reply); } catch { /* headers only */ } }
    const p = reply.payload;
    const body = p === undefined || p === null ? '' : typeof p === 'string' ? p : JSON.stringify(p);
    if (typeof p === 'object' && p !== null && !reply.headers['content-type']) reply.headers['content-type'] = 'application/json; charset=utf-8';
    return { status: reply.statusCode, headers: reply.headers, body, cookies: reply.cookies };
  };
  return app;
}
export default Fastify;
