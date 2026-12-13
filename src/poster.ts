import { dateLabel, samplePhotos, samplePhotoUrl, type FoodEntry } from './entries'

import atlas from './assets/lake-guide.png?inline'
import { illustration, type Restaurant } from './xihu'

export function entryArt(entry: FoodEntry, directory: Restaurant[]) {
  const place = directory.find(item => item.id === entry.restaurantId)
  if (place) return illustration(place)
  return ({ 面食: 'noodles', 咖啡: 'tea', 烧烤: 'pork', 甜品: 'tea', 家常菜: 'stew', 其他: 'bao' } as const)[entry.category]
}

const artCells = {
  fish: [0, 355], bao: [321, 355], noodles: [624, 355], pork: [932, 355],
  tea: [0, 650], burger: [311, 650], sushi: [618, 650], stew: [937, 650],
} as const

async function drawPhoto(context: CanvasRenderingContext2D, entry: FoodEntry, art: HTMLImageElement, directory: Restaurant[]) {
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
    context.roundRect(0, 0, 124, 124, 20)
    context.clip()
    if (image) {
      const factor = entry.samplePhoto && !entry.photo ? 0.5 : 1
      const width = image.width * factor
      const height = image.height * factor
      const crop = Math.min(width, height)
      context.drawImage(image, left + (width - crop) / 2, top + (height - crop) / 2, crop, crop, 0, 0, 124, 124)
    } else {
      const [x, y] = artCells[entryArt(entry, directory)]
      context.fillStyle = '#f6efde'
      context.fillRect(0, 0, 124, 124)
      context.globalCompositeOperation = 'multiply'
      context.drawImage(art, x, y, 313, 284, 5, 10, 114, 104)
    }
    context.restore()
  } finally {
    if (image instanceof ImageBitmap) image.close()
  }
}

export async function drawPoster(canvas: HTMLCanvasElement, entries: FoodEntry[], directory: Restaurant[]) {
  const recent = entries.slice(0, 4)
  const height = 360 + recent.length * 162
  canvas.width = 1440
  canvas.height = height * 2
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法生成图片')
  const art = new Image()
  art.src = atlas
  await Promise.all([art.decode(), document.fonts.load('68px "Lake Brush"')])
  ctx.scale(2, 2)
  ctx.fillStyle = '#fffdf5'
  ctx.fillRect(0, 0, 720, height)
  ctx.globalCompositeOperation = 'multiply'
  ctx.drawImage(art, 0, 0, 1254, 342, 110, 0, 610, 166)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = '#194c3b'
  ctx.font = '68px "Lake Brush", serif'
  ctx.fillText('我的足迹', 38, 94)
  ctx.font = '26px "Microsoft YaHei", sans-serif'
  ctx.fillText(`${entries.length} 次打卡   ·   ${new Set(entries.map(entry => entry.category)).size} 种口味`, 44, 155)
  ctx.fillStyle = '#66766a'
  ctx.font = '23px "Microsoft YaHei", sans-serif'
  ctx.fillText('最近打卡', 46, 232)
  for (const [index, entry] of recent.entries()) {
    ctx.save()
    ctx.translate(46, 257 + 162 * index)
    await drawPhoto(ctx, entry, art, directory)
    ctx.fillStyle = '#1e392e'
    ctx.font = 'bold 32px "Microsoft YaHei", sans-serif'
    let name = entry.name
    while (ctx.measureText(name).width > 445) name = name.slice(0, -1)
    ctx.fillText(name === entry.name ? name : name + '…', 149, 50)
    ctx.font = '24px "Microsoft YaHei", sans-serif'
    ctx.fillStyle = '#657467'
    ctx.fillText(dateLabel(entry.createdAt) + '   ·   ' + entry.category, 149, 96)
    if (entry.rating !== null) {
      ctx.fillStyle = '#bd511e'
      ctx.fillText('★ ' + entry.rating.toFixed(1), 532, 96)
    }
    ctx.restore()
  }
  ctx.fillStyle = '#194c3b'
  ctx.fillRect(0, height - 88, 720, 88)
  ctx.fillStyle = '#fffdf5'
  ctx.font = '45px "Lake Brush", serif'
  ctx.fillText('食迹', 40, height - 28)
  ctx.font = '22px "Microsoft YaHei", sans-serif'
  ctx.fillText('杭州  ·  西湖寻味', 498, height - 36)
}

export async function downloadPoster(canvas: HTMLCanvasElement) {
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
