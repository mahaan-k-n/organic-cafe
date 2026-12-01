// node:crypto for the browser build: the hashes and random values the server uses, from @noble/hashes and Web Crypto.
import { Buffer } from 'buffer';
import { sha256 } from '@noble/hashes/sha2';
import { hmac } from '@noble/hashes/hmac';
import { scrypt as nscrypt } from '@noble/hashes/scrypt';

const bytes = (v: string | Uint8Array) => (typeof v === 'string' ? new TextEncoder().encode(v) : v);
class Hash {
  private parts: Uint8Array[] = [];
  private key: Uint8Array | null;
  constructor(key: Uint8Array | null) { this.key = key; }
  update(v: string | Uint8Array) { this.parts.push(bytes(v)); return this; }
  digest(enc?: string) {
    const all = Buffer.concat(this.parts.map((p) => Buffer.from(p)));
    const out = Buffer.from(this.key ? hmac(sha256, this.key, all) : sha256(all));
    return enc ? out.toString(enc as BufferEncoding) : out;
  }
}
export const createHash = (_alg: string) => new Hash(null);
export const createHmac = (_alg: string, key: string | Uint8Array) => new Hash(bytes(key));
export const randomBytes = (n: number) => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(n)));
export const randomUUID = () => globalThis.crypto.randomUUID();
export function timingSafeEqual(a: Uint8Array, b: Uint8Array) { if (a.length !== b.length) throw new Error('length'); let d = 0; for (let i = 0; i < a.length; i++) d |= a[i]! ^ b[i]!; return d === 0; }
export function scrypt(pw: string, salt: Uint8Array, len: number, opts: { N: number; r: number; p: number }, cb: (e: Error | null, k?: Buffer) => void) {
  setTimeout(() => { try { cb(null, Buffer.from(nscrypt(pw, salt, { N: opts.N, r: opts.r, p: opts.p, dkLen: len, maxmem: 256 * 1024 * 1024 }))); } catch (e) { cb(e as Error); } }, 0);
}
export default { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual, scrypt };
