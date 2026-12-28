/** What the PDF reader expects and older phone browsers lack. Loaded first, both in the page and in the reader's worker. */
const add = (o: any, k: PropertyKey, value: unknown) => { if (o && !(k in o)) Object.defineProperty(o, k, { value, configurable: true, writable: true }) }
add(Promise, 'withResolvers', function (this: PromiseConstructor) { let resolve, reject; const promise = new this((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } })
add(Promise, 'try', function (this: PromiseConstructor, f: (...a: any[]) => unknown, ...a: unknown[]) { return new this(ok => ok(f(...a))) })
for (const M of [Map, WeakMap]) {
  add(M.prototype, 'getOrInsertComputed', function (this: Map<any, any>, k: unknown, f: (k: unknown) => unknown) { if (!this.has(k)) this.set(k, f(k)); return this.get(k) })
  add(M.prototype, 'getOrInsert', function (this: Map<any, any>, k: unknown, v: unknown) { if (!this.has(k)) this.set(k, v); return this.get(k) })
}
add(URL, 'parse', (u: string, b?: string) => { try { return new URL(u, b) } catch { return null } })
for (const B of [Blob, Response]) add(B.prototype, 'bytes', async function (this: Blob) { return new Uint8Array(await this.arrayBuffer()) })
const flow = async function* (this: ReadableStream) { const r = this.getReader(); try { for (;;) { const { done, value } = await r.read(); if (done) return; yield value } } finally { r.releaseLock() } }
add(ReadableStream.prototype, 'values', flow); add(ReadableStream.prototype, Symbol.asyncIterator, flow)
add(AbortSignal, 'any', (l: AbortSignal[]) => { const c = new AbortController(); for (const s of l) if (s.aborted) c.abort(s.reason); else s.addEventListener('abort', () => c.abort(s.reason), { once: true }); return c.signal })
export {}
