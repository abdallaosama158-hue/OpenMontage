/** The few parts of Fastify the studio uses, answering calls inside the page instead of over a network. */
type Fn = (...a: any[]) => any
interface Route { method: string; re: RegExp; keys: string[]; run: Fn; pre: Fn[] }
export class Reply {
  status = 200; headers: Record<string, string> = {}; body: any; sent = false
  constructor(private jar: Record<string, string>) {}
  code(n: number) { this.status = n; return this }
  header(k: string, v: unknown) { this.headers[k.toLowerCase()] = String(v); return this }
  hasHeader(k: string) { return k.toLowerCase() in this.headers }
  type(t: string) { return this.header('content-type', t) }
  send(b: any) { this.body = b; this.sent = true; return this }
  setCookie(k: string, v: string) { this.jar[k] = v; return this }
  clearCookie(k: string) { delete this.jar[k]; return this }
}
export interface Call { method: string; url: string; body?: unknown; headers?: Record<string, string> }
export default function Fastify() {
  const routes: Route[] = [], first: Fn[] = [], jar: Record<string, string> = {}; let onError: Fn = e => { throw e }
  const scope = (prefix: string, pre: Fn[]): any => {
    const add = (method: string) => (path: string, a: any, b?: Fn) => { const keys: string[] = [], re = new RegExp(`^${(prefix + path).replace(/:(\w+)/g, (_m, k) => (keys.push(k), '([^/]+)'))}$`); routes.push({ method, re, keys, run: b ?? a, pre }) }
    return {
      get: add('GET'), post: add('POST'), put: add('PUT'), patch: add('PATCH'), delete: add('DELETE'),
      addHook: (n: string, f: Fn) => { if (n === 'onRequest') first.push(f); else if (n === 'preHandler') pre.push(f) },
      register: async (f: Fn, o: any = {}) => { if (o.prefix) await f(scope(prefix + o.prefix, [...pre])) },
      setErrorHandler: (f: Fn) => { onError = f }, setNotFoundHandler: () => {}, addContentTypeParser: () => {}, jar,
      async call(c: Call): Promise<Reply> {
        const [path, qs] = c.url.split('?'), res = new Reply(jar), req: any = { method: c.method, url: c.url, headers: c.headers ?? {}, body: c.body, cookies: jar, ip: 'phone', query: Object.fromEntries(new URLSearchParams(qs)) }
        try {
          for (const h of first) await h(req, res)
          for (const r of routes) { const m = r.method === c.method && r.re.exec(path); if (!m) continue; req.params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])); for (const h of r.pre) await h(req, res); const out = await r.run(req, res); if (!res.sent) res.send(out); return res }
          return res.code(404).send({ error: 'المسار غير موجود.' })
        } catch (e) { onError(e, req, res); return res }
      },
    }
  }
  return scope('', [])
}
