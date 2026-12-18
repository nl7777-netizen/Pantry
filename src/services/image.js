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
  return blob ? URL.createObjectURL(blob) : null
}
