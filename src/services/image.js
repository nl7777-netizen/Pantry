// Client-side image compression so AI calls stay fast and cheap.

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(fr.result)
    fr.onerror = () => reject(new Error('Could not read file'))
    fr.readAsDataURL(file)
  })
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not decode image'))
    img.src = src
  })
}

export function canvasToDataUrl(canvas, type = 'image/jpeg', quality = 0.8) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error('Image encode failed'))
        const fr = new FileReader()
        fr.onload = () => resolve(fr.result)
        fr.onerror = () => reject(new Error('Could not read encoded image'))
        fr.readAsDataURL(blob)
      },
      type,
      quality
    )
  })
}

/**
 * Resize + compress an image (data URL or file) for AI vision calls.
 * @returns {Promise<{dataUrl: string, width: number, height: number}>}
 */
export async function compressImage(src, maxDim = 1024, quality = 0.75) {
  let dataUrl = src
  if (src instanceof File || src instanceof Blob) dataUrl = await fileToDataUrl(src)
  const img = await loadImage(dataUrl)
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  // JPEG has no alpha channel: fill white first, or transparent pixels in the
  // source (PNG/WebP) encode as black — corrupting AI vision input and thumbs.
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  return { dataUrl: await canvasToDataUrl(canvas, 'image/jpeg', quality), width: w, height: h }
}

/** Small square thumbnail (for catalog / item cards), stored as a Blob in IndexedDB. */
export async function makeThumb(src, size = 256) {
  let dataUrl = src
  if (src instanceof File || src instanceof Blob) dataUrl = await fileToDataUrl(src)
  const img = await loadImage(dataUrl)
  const side = Math.min(img.width, img.height)
  const sx = (img.width - side) / 2
  const sy = (img.height - side) / 2
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  // White base: JPEG drops alpha, so transparent source pixels would encode black.
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, size, size)
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Thumb encode failed'))),
      'image/jpeg',
      0.8
    )
  })
}

export function blobUrl(blob) {
  // Defensive: thumbs that survived a JSON round-trip (old backup files /
  // gists from before thumbs were serialised as data URLs) come back as a
  // plain `{}` — `URL.createObjectURL({})` throws a TypeError, which used to
  // white-screen the whole app (there was no error boundary).
  return blob instanceof Blob ? URL.createObjectURL(blob) : null
}

/** data URL → Blob: rehydrate thumbs read back from JSON (backup / gist). */
export function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(',')
  const meta = dataUrl.slice(5, comma) // between "data:" and the payload
  const mime = meta.split(';')[0] || 'image/jpeg'
  const payload = dataUrl.slice(comma + 1)
  const bytes = /;base64$/.test(meta)
    ? Uint8Array.from(atob(payload), (c) => c.charCodeAt(0))
    : new TextEncoder().encode(decodeURIComponent(payload))
  return new Blob([bytes], { type: mime })
}

/**
 * JSON-safe form of a stored thumb. IndexedDB holds Blobs, but JSON.stringify
 * flattens a Blob to `{}` — so backup files and gist payloads carry data URLs
 * instead. Anything that is neither a Blob nor a string (e.g. a legacy `{}`
 * poison row) becomes null and the UI falls back to the icon.
 */
export async function serializeThumb(thumb) {
  if (thumb instanceof Blob) return fileToDataUrl(thumb)
  if (typeof thumb === 'string') return thumb
  return null
}

/** Inverse of serializeThumb: data URL → Blob, poison → null. */
export function reviveThumb(thumb) {
  if (typeof thumb === 'string' && thumb.startsWith('data:image')) return dataUrlToBlob(thumb)
  if (thumb instanceof Blob) return thumb
  return null
}

/** Convert every row's `thumb` field to its JSON-safe form. */
export async function serializeThumbRows(rows) {
  return Promise.all(
    (rows || []).map(async (r) => (r.thumb ? { ...r, thumb: await serializeThumb(r.thumb) } : r))
  )
}

/** Rehydrate every row's `thumb` field read back from JSON. */
export function reviveThumbRows(rows) {
  return (rows || []).map((r) => (r.thumb !== undefined ? { ...r, thumb: reviveThumb(r.thumb) } : r))
}
