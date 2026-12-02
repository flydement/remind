/**
 * Client-side image compression helpers for custom wallpaper and Logo uploads.
 * Keeps Data URLs lightweight so browser localStorage & JSON backups stay fast and reliable.
 */

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('读取图片文件失败'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('无法解析该图片格式，请尝试 JPG / PNG / WebP / SVG'))
    img.src = src
  })
}

export async function processUploadedWallpaper(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择图片文件（JPG / PNG / WebP / SVG）')
  }
  const rawUrl = await readFileAsDataUrl(file)
  if (file.type === 'image/svg+xml' && rawUrl.length < 300_000) {
    return rawUrl
  }
  const img = await loadImage(rawUrl)
  const maxSide = 1600
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return rawUrl
  ctx.drawImage(img, 0, 0, w, h)

  const webp = canvas.toDataURL('image/webp', 0.8)
  if (webp.startsWith('data:image/webp') && webp.length < 950_000) {
    return webp
  }
  const jpeg = canvas.toDataURL('image/jpeg', 0.78)
  if (jpeg.length > 1_400_000) {
    return canvas.toDataURL('image/jpeg', 0.62)
  }
  return jpeg
}

export async function processUploadedLogo(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择图片文件（PNG / JPG / WebP / SVG）')
  }
  const rawUrl = await readFileAsDataUrl(file)
  if (file.type === 'image/svg+xml' && rawUrl.length < 180_000) {
    return rawUrl
  }
  const img = await loadImage(rawUrl)
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return rawUrl

  // Center-crop square while preserving PNG transparency
  const side = Math.min(img.naturalWidth || size, img.naturalHeight || size)
  const sx = Math.max(0, Math.floor((img.naturalWidth - side) / 2))
  const sy = Math.max(0, Math.floor((img.naturalHeight - side) / 2))
  ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size)

  const png = canvas.toDataURL('image/png')
  if (png.length < 220_000) return png
  return canvas.toDataURL('image/webp', 0.86)
}
