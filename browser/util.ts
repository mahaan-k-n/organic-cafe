export const promisify = (fn: (...a: any[]) => void) => (...a: any[]) => new Promise((res, rej) => fn(...a, (e: Error | null, v: unknown) => (e ? rej(e) : res(v))));
export default { promisify };
