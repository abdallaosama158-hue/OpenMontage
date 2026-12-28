import * as R from 'react/jsx-runtime'
import { lang, tr, trHint } from './lang'
export { Fragment } from 'react/jsx-runtime'
const PROPS = ['title', 'aria-label', 'placeholder', 'alt'], kid = (c: any): any => (typeof c === 'string' ? tr(c) : Array.isArray(c) && c.some(x => typeof x === 'string') ? c.map(kid) : c)
/** Only text about to become part of the page is translated, never a value being edited and never names marked with bdi. */
function over(type: any, p: any) {
  if (lang() === 'ar' || !p || type === 'bdi') return p
  const q = { ...p }; for (const k of PROPS) if (typeof q[k] === 'string') q[k] = trHint(q[k])
  if (type === 'textarea') return q
  if (typeof q.children === 'string') q.children = tr(q.children); else if (Array.isArray(q.children)) q.children = q.children.map(kid)
  return q
}
export const jsx = (t: any, p: any, k?: any) => R.jsx(t, over(t, p), k)
export const jsxs = (t: any, p: any, k?: any) => R.jsxs(t, over(t, p), k)
