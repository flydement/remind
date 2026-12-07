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

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|svg|avif|jfif)$/i

function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXT_RE.test(file.name || '')
}

export async function processUploadedWallpaper(file: File): Promise<string> {
  if (!isImageFile(file)) {
    throw new Error('请选择图片文件（JPG / PNG / WebP / SVG）')
  }
  const rawUrl = await readFileAsDataUrl(file)
  if ((file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) && rawUrl.length < 300_000) {
    return rawUrl
  }
  const img = await loadImage(rawUrl)
  const natW = img.naturalWidth || img.width || 1200
  const natH = img.naturalHeight || img.height || 800

  for (const [maxSide, quality] of [
    [1600, 0.82],
    [1280, 0.74],
    [960, 0.66]
  ] as const) {
    const scale = Math.min(1, maxSide / Math.max(natW, natH, 1))
    const w = Math.max(1, Math.round(natW * scale))
    const h = Math.max(1, Math.round(natH * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return rawUrl
    ctx.drawImage(img, 0, 0, w, h)

    const webp = canvas.toDataURL('image/webp', quality)
    if (webp.startsWith('data:image/webp') && webp.length < 1_100_000) {
      return webp
    }
    const jpeg = canvas.toDataURL('image/jpeg', quality)
    if (jpeg.length < 1_200_000) {
      return jpeg
    }
  }
  return rawUrl.slice(0, 1_900_000)
}

export async function processUploadedLogo(file: File): Promise<string> {
  if (!isImageFile(file)) {
    throw new Error('请选择图片文件（PNG / JPG / WebP / SVG）')
  }
  const rawUrl = await readFileAsDataUrl(file)
  if ((file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) && rawUrl.length < 180_000) {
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
