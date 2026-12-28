import { useEffect, useRef, useState } from 'react'
import { RATIOS } from '../../../shared/constants'
import { design } from '../../../shared/checks'
import { missingFor, type Content } from '../../../shared/compose'
import type { CanvasDoc, PhotoRef, Ratio, Style, Template } from '../../../shared/types'
import { env, type Kit, useB } from '../lib'
import { DesignCanvas } from '../ui'

/* Thumbnails are the real composition, built one per frame so the page never freezes. */
const jobs: (() => void)[] = []; let busy = false
const pump = () => { const j = jobs.shift(); if (!j) { busy = false; return } j(); setTimeout(pump, 0) }
export const later = (f: () => void) => { let live = true; jobs.push(() => live && f()); if (!busy) { busy = true; setTimeout(pump, 0) } return () => { live = false } }
const cache = new Map<string, CanvasDoc>()
export interface TP { kit: Kit; style: Style; ratio: Ratio; template?: Template; content: Content; photo: PhotoRef | null; w: number; className?: string; label?: string }
export function StyleThumb({ kit, style, ratio, template, content, photo, w, className = '', label }: TP) {
  const box = useRef<HTMLDivElement>(null), p = style.definition.params, t: Template = template ?? (photo ? p.templates.find(x => x !== 'type') ?? 'type' : 'type')
  const key = JSON.stringify([kit.version?.id, kit.elements.map(e => e.id + e.version + e.state), kit.fonts.map(f => f.id), style.id, style.version, p, ratio, t, content, photo?.url, photo?.analysis]), [doc, setDoc] = useState<CanvasDoc | null>(() => cache.get(key) ?? null), miss = missingFor(style, kit)
  useEffect(() => { const c = cache.get(key); if (c) return setDoc(c); if (miss) return; let cancel = () => {}
    const o = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; o.disconnect(); cancel = later(() => { try { const d = design({ ratio, style, template: t, kit, content, photo, env }); if (cache.size > 200) cache.clear(); cache.set(key, d); setDoc(d) } catch (e) { console.error(e) } }) }, { rootMargin: '300px' }); o.observe(box.current!); return () => { o.disconnect(); cancel() } }, [key])
  const R = RATIOS[ratio]
  return <div ref={box} className={`overflow-hidden ${className}`} style={{ aspectRatio: `${R.w}/${R.h}` }}>{miss ? <div className="h-full bg-strip p-3 text-[13px] grid place-items-center text-center">{miss.message}</div> : doc ? <DesignCanvas doc={doc} w={w} label={label ?? `معاينة نمط ${style.name}`} /> : <div className="bone-sk h-full" />}</div>
}
/** The newest post with real content stands in for the catalogue preview; otherwise plain sample words. */
export function useSample(b: string) {
  const l = useB<any[]>(b, '/posts'), id = l.data?.find(p => p.headline)?.id, q = useB(b, `/posts/${id}`, { enabled: !!id }), texts = q.data?.variant?.canvas?.texts, g = (r: string) => texts?.find((t: any) => t.role === r)?.text ?? ''
  const real = !!texts, content: Content = real ? { headline: g('headline'), sub: g('sub'), cta: g('cta') } : { headline: 'عنوان المنشور هنا', sub: 'سطر ثانوي قصير', cta: 'الإجراء' }
  return { ready: !!l.data && (!id || !!q.data || !!q.error), content, photo: (q.data?.post.no_photo ? null : q.data?.post.photos?.[q.data.post.photo] ?? null) as PhotoRef | null, ratio: (q.data?.post.ratio ?? '4:5') as Ratio, real }
}
