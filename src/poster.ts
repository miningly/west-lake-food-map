import { categoryColors, samplePhotos, samplePhotoUrl, type FoodEntry } from './entries'

async function drawPhoto(context: CanvasRenderingContext2D, entry: FoodEntry, x: number, y: number) {
  let image: HTMLImageElement | ImageBitmap | undefined
  try {
    let left = 0
    let top = 0
    if (entry.photo) image = await createImageBitmap(entry.photo)
    else if (entry.samplePhoto) {
      image = new Image()
      image.src = samplePhotoUrl
      await image.decode()
      const [col, row] = samplePhotos[entry.samplePhoto]
      left = col * image.width / 2
      top = row * image.height / 2
    }
    context.save()
    context.beginPath()
    context.roundRect(x, y, 234, 234, 20)
    context.clip()
    if (image) {
      const factor = entry.samplePhoto && !entry.photo ? 0.5 : 1
      const width = image.width * factor
      const height = image.height * factor
      const crop = Math.min(width, height)
      context.drawImage(image, left + (width - crop) / 2, top + (height - crop) / 2, crop, crop, x, y, 234, 234)
    } else {
      context.fillStyle = categoryColors[entry.category]
      context.fillRect(x, y, 234, 234)
      context.font = '600 88px "Microsoft YaHei", sans-serif'
      context.fillStyle = '#fff7ec'
      context.fillText(entry.category[0] ?? '', x + 73, y + 149)
    }
    context.restore()
  } finally {
    if (image instanceof ImageBitmap) image.close()
  }
}

export async function downloadPoster(entries: FoodEntry[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 850
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法生成图片')
  context.fillStyle = '#f4ecdb'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#a9422d'
  context.font = '700 27px "Microsoft YaHei", sans-serif'
  context.fillText('食迹', 74, 78)
  context.fillStyle = '#2a2e24'
  context.font = '700 63px "Microsoft YaHei", sans-serif'
  context.fillText('我的美食足迹', 72, 163)
  context.fillStyle = '#665c4c'
  context.font = '400 24px "Microsoft YaHei", sans-serif'
  context.fillText(`${entries.length} 次打卡  ·  ${new Set(entries.map(entry => entry.category)).size} 种口味`, 74, 217)
  for (const [index, entry] of entries.slice(0, 4).entries()) {
    await drawPhoto(context, entry, 74 + (index % 2) * 258, 267 + Math.floor(index / 2) * 258)
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(result => result ? resolve(result) : reject(new Error('无法导出图片')), 'image/png')
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.download = '食迹-美食足迹.png'
  link.href = url
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
