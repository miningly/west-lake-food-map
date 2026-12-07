import type { Point } from './entries'

const river = new Path2D('M 500 -220 C 419 -60 420 54 472 154 C 525 252 546 300 497 380 C 449 451 424 525 462 601 C 497 669 594 685 666 729 C 739 775 740 870 717 980')
const parks = [
  { shape: new Path2D('M -28 45 L 132 20 L 213 71 L 219 145 L 171 202 L 42 197 L -32 146 Z'), bounds: [0, 44, 212, 194] },
  { shape: new Path2D('M 589 30 L 724 37 L 778 87 L 756 141 L 663 158 L 579 119 L 557 71 Z'), bounds: [565, 35, 768, 150] },
  { shape: new Path2D('M 815 371 L 922 339 L 1019 375 L 1046 501 L 919 537 L 823 492 L 794 430 Z'), bounds: [801, 346, 1030, 528] },
  { shape: new Path2D('M 182 524 L 306 511 L 361 543 L 349 632 L 282 671 L 161 638 L 126 567 Z'), bounds: [137, 518, 356, 658] },
]

const mainRoads = [
  'M -150 237 C 19 210 112 210 221 248 C 344 291 423 265 485 237 C 564 199 639 166 745 170 C 866 174 916 210 1120 159',
  'M -140 440 C 17 385 142 380 264 405 C 381 431 439 449 525 429 C 651 402 726 371 837 312 C 933 262 1010 289 1150 244',
  'M 201 -150 C 205 2 226 113 270 176 C 326 258 306 333 297 410 C 290 482 368 518 409 581 C 453 653 459 703 421 936',
  'M 851 -145 C 808 -5 787 75 806 177 C 828 280 789 338 754 411 C 719 484 703 532 724 612 C 741 684 819 711 934 738 C 1023 759 1089 822 1102 912',
  'M -140 727 C 33 690 103 659 230 657 C 341 656 425 656 488 594 C 546 533 602 536 694 561 C 795 586 895 601 1144 509',
].map(path => new Path2D(path))

const secondaryRoads = [
  'M -80 92 C 59 91 120 110 212 160 C 314 218 378 177 448 135',
  'M -80 302 C 81 270 171 282 305 321 C 378 343 429 330 501 299',
  'M -80 555 C 58 512 146 479 260 475 C 323 474 372 491 442 490',
  'M 93 -140 C 82 17 104 146 143 225 C 181 306 192 381 157 459 C 116 551 116 660 147 857',
  'M 374 -160 C 329 -4 350 101 389 222 C 427 326 373 409 358 482',
  'M 516 133 C 673 96 836 124 1092 62',
  'M 545 323 C 682 314 737 267 831 250 C 948 229 1001 255 1135 211',
  'M 492 496 C 614 492 713 447 803 411 C 901 371 1010 406 1138 357',
  'M 616 -90 C 599 42 611 99 647 174 C 686 264 658 329 615 413 C 587 470 573 516 600 555 C 647 622 712 639 789 661',
  'M 916 -110 C 926 51 896 119 922 209 C 955 322 971 444 943 572 C 924 657 940 731 1006 877',
].map(path => new Path2D(path))

function roads(context: CanvasRenderingContext2D, paths: Path2D[], casing: string, surface: string, width: number) {
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = width + 2.2
  context.strokeStyle = casing
  for (const path of paths) context.stroke(path)
  context.lineWidth = width
  context.strokeStyle = surface
  for (const path of paths) context.stroke(path)
}

function cityBlocks(context: CanvasRenderingContext2D, x: number, y: number, angle: number, countX: number, countY: number) {
  context.save()
  context.translate(x, y)
  context.rotate(angle)
  const fills = ['#e7e0d3', '#eae4d9', '#e4dfd5', '#eee8de']
  for (let col = 0; col < countX; col++) {
    for (let row = 0; row < countY; row++) {
      const index = (col * 11 + row * 7) % 19
      const left = col * 54 + 5
      const top = row * 42 + 5
      context.fillStyle = fills[index % fills.length] ?? '#e7e0d3'
      context.fillRect(left, top, 44, 31)
      context.fillStyle = index % 2 === 0 ? '#dfd5c5' : '#e2d9cc'
      context.globalAlpha = 0.72
      context.fillRect(left + 6, top + 5, 12 + index % 8, 8 + index % 4)
      context.fillRect(left + 25, top + 7, 12, 15 + index % 5)
      context.fillRect(left + 7, top + 20, 10 + index % 5, 6)
      context.globalAlpha = 1
    }
  }
  context.beginPath()
  for (let col = 0; col <= countX; col++) {
    context.moveTo(col * 54, 0)
    context.lineTo(col * 54, countY * 42)
  }
  for (let row = 0; row <= countY; row++) {
    context.moveTo(0, row * 42)
    context.lineTo(countX * 54, row * 42)
  }
  context.lineWidth = 3.3
  context.strokeStyle = '#f8f5ed'
  context.stroke()
  context.restore()
}

function drawPark(context: CanvasRenderingContext2D, park: typeof parks[number]) {
  const [left = 0, top = 0, right = 0, bottom = 0] = park.bounds
  context.fillStyle = '#cdd9ba'
  context.fill(park.shape)
  context.save()
  context.clip(park.shape)
  for (let x = left; x < right; x += 19) {
    for (let y = top; y < bottom; y += 15) {
      const offset = (x * 7 + y * 11) % 17
      context.fillStyle = offset > 8 ? '#b8c7a2' : '#c1cfaf'
      context.beginPath()
      context.arc(x + offset, y + offset / 2, 2 + offset % 4, 0, Math.PI * 2)
      context.fill()
    }
  }
  context.strokeStyle = '#e9ebd4'
  context.lineWidth = 5
  context.beginPath()
  context.moveTo(left - 10, (top + bottom) / 2)
  context.bezierCurveTo(left + 60, top + 12, right - 55, bottom - 4, right + 7, top + 24)
  context.stroke()
  context.restore()
}

function mapLabel(context: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, rotation = 0) {
  context.save()
  context.translate(x, y)
  context.rotate(rotation)
  context.font = `600 ${size}px "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.strokeStyle = '#f5f1e5c0'
  context.lineWidth = size > 14 ? 3.2 : 2.3
  context.strokeText(value, 0, 0)
  context.fillStyle = color
  context.fillText(value, 0, 0)
  context.restore()
}

export function drawMap(context: CanvasRenderingContext2D, screen: Point, center: Point, scale: number, ratio: number) {
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.fillStyle = '#ece7db'
  context.fillRect(0, 0, screen.x, screen.y)
  context.translate(screen.x / 2, screen.y / 2)
  context.scale(scale, scale)
  context.translate(-center.x, -center.y)

  context.fillStyle = '#ede8de'
  context.fillRect(-400, -400, 1900, 1550)
  cityBlocks(context, -195, -121, 0.17, 12, 11)
  cityBlocks(context, -133, 388, -0.17, 13, 14)
  cityBlocks(context, 434, -156, -0.14, 17, 11)
  cityBlocks(context, 508, 337, 0.12, 17, 15)

  for (const park of parks) drawPark(context, park)
  roads(context, secondaryRoads, '#dcd5c7', '#faf7ef', 8)
  context.strokeStyle = '#e7ecde'
  context.lineWidth = 92
  context.stroke(river)
  context.strokeStyle = '#a6c8c1'
  context.lineWidth = 77
  context.stroke(river)
  context.strokeStyle = '#b1d1c9'
  context.lineWidth = 66
  context.stroke(river)
  roads(context, mainRoads, '#d7caad', '#fff3d6', 12)

  mapLabel(context, '松 影 公 园', 120, 111, 14, '#5b7351')
  mapLabel(context, '青 禾 公 园', 669, 98, 14, '#5b7351')
  mapLabel(context, '东 岸 绿 地', 900, 428, 14, '#5b7351')
  mapLabel(context, '栖 桥 绿 园', 247, 579, 13, '#5b7351')
  mapLabel(context, '西 园 里', 241, 300, 25, '#857665')
  mapLabel(context, '青 禾 东 岸', 841, 288, 25, '#857665')
  mapLabel(context, '栖 桥 南 街', 631, 634, 24, '#857665')
  mapLabel(context, '青 禾 河', 484, 197, 16, '#3f817a', 0.99)
  mapLabel(context, '槐荫街', 113, 219, 11, '#89775d', 0.04)
  mapLabel(context, '书院路', 626, 403, 11, '#89775d', -0.27)
  mapLabel(context, '东岸路', 799, 226, 11, '#89775d', 1.32)
  mapLabel(context, '栖桥', 489, 595, 11, '#89775d', -0.71)
}
