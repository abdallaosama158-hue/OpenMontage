import { useEffect, useRef, useState } from 'react'
import { pick } from '../../../shared/color'
import { render } from '../../../shared/render'
import type { CanvasDoc, LibraryElement, PaletteColor } from '../../../shared/types'
import { env, loadImg } from '../lib'
/** Library cards show the element itself: its file, or exactly what the studio would draw. */
export function ElementArt({ e, colors, className = '' }: { e: LibraryElement; colors: PaletteColor[]; className?: string }) {
  const r = useRef<HTMLCanvasElement>(null), [bad, setBad] = useState(false), dark = e.logo?.allowed_backgrounds === 'dark', ink = pick(colors, 'primary') ?? '#141413'
  useEffect(() => { if (e.file_url || !e.primitive || !r.current) return
    const icon = e.primitive.startsWith('icon:'), full = e.category === 'pattern' || e.primitive === 'grid', thin = e.primitive === 'rule', bg = pick(colors, 'surface') ?? '#F4F1EA', b = full ? { x: 0, y: 0, w: 1080, h: 1080 } : thin ? { x: 200, y: 535, w: 680, h: 10 } : icon ? { x: 380, y: 380, w: 320, h: 320 } : { x: 260, y: 360, w: 560, h: 360 }
    const doc: CanvasDoc = { ratio: '1:1', style_id: '', style_version: 1, template: 'type', bg, photo: null, panels: [], texts: [], logo: null, elements: [{ element_id: e.id, version: 1, role: '', primitive: e.primitive, src: null, ...b, color: ink, z: 'front', opacity: 1, thick: thin ? 10 : 14 }] }
    const c = r.current; c.width = c.height = 320; render(c.getContext('2d')!, doc, env, { scale: 320 / 1080 })
  }, [e.id, e.primitive, e.file_url, ink])
  useEffect(() => { if (e.file_url) loadImg(e.file_url).then(() => setBad(false), () => setBad(true)) }, [e.file_url])
  return <span className={`relative grid place-items-center overflow-hidden border border-line p-3 ${dark ? 'bg-night text-paper' : 'bg-paper text-night'} ${className}`}>{bad ? <span className="text-[13px]">الملف تالف</span> : e.file_url ? <img src={e.file_url} alt={e.name} loading="lazy" className="absolute inset-3 w-[calc(100%-24px)] h-[calc(100%-24px)] object-contain" /> : e.primitive ? <canvas ref={r} role="img" aria-label={e.name} className="h-full max-w-full object-contain min-h-0" /> : e.category === 'type' ? <span className="font-head font-bold text-[32px]">أبجد</span> : <span className="text-[13px] text-center">{e.category === 'logo' ? 'بلا ملف' : e.name}</span>}</span>
}
