export default {}
export const Readable = { from: (x: unknown) => x }
export const promisify = (f: (...a: any[]) => void) => (...a: any[]) => new Promise((ok, no) => f(...a, (e: unknown, v: unknown) => (e ? no(e) : ok(v))))
export const join = (...p: (string | undefined)[]) => p.filter(Boolean).join('/')
export const resolve = join
