/** Prepares a logo file without altering it: empty transparent edges are trimmed, vector files become a sharp PNG. */
export async function fileLogo(f: File): Promise<{ file: File; dark: boolean; aspect: number; w: number }> {
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) f = await (await import('./pdf')).pdfToPng(f)
  const url = URL.createObjectURL(f), img = new Image()
  try { await new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = () => no(new Error('تعذّرت قراءة الملف. ارفع PNG شفافاً أو SVG أو PDF.')); img.src = url }) } finally { URL.revokeObjectURL(url) }
  const svg = /svg/.test(f.type) || /\.svg$/i.test(f.name), w0 = img.naturalWidth || 1000, h0 = img.naturalHeight || 1000, k = svg ? 1600 / Math.max(w0, h0) : Math.min(1, 3000 / Math.max(w0, h0)), c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k)
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1, L = 0, n = 0
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const q = (j * c.width + i) * 4; if (d[q + 3] > 12) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; L += (d[q] + d[q + 1] + d[q + 2]) / 3; n++ } }
  if (!n) throw new Error('الملف فارغ: لا يحتوي رسماً ظاهراً.')
  if (n / (c.width * c.height) > 0.985) throw new Error('خلفية الملف غير شفافة. ارفع PNG شفافاً، أو SVG، أو PDF.')
  const w = x1 - x0 + 1, h = y1 - y0 + 1, o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d')!.drawImage(c, x0, y0, w, h, 0, 0, w, h)
  const blob = await new Promise<Blob>(ok => o.toBlob(b => ok(b!), 'image/png')); return { file: new File([blob], f.name.replace(/\.\w+$/, '.png'), { type: 'image/png', lastModified: 0 }), dark: L / n > 150, aspect: w / h, w: Math.max(w, h) }
}
