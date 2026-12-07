export { default as samplePhotoUrl } from './assets/demo-food.png?inline'

export type Point = { x: number; y: number }
export type GeoPoint = { lng: number; lat: number }
export type Position = Point | GeoPoint

export const categories = ['面食', '咖啡', '烧烤', '甜品', '家常菜', '其他'] as const
export type Category = typeof categories[number]
export type SamplePhoto = 'noodles' | 'coffee' | 'skewers' | 'cake'

export type Verification = {
  status: 'inside' | 'outside' | 'uncertain'
  distance: number
  accuracy: number
}

export type FoodEntry = DiningDetails & {
  restaurantId?: string
  verificationSkipped?: boolean
  id: string
  name: string
  category: Category
  rating: number | null
  price: number | null
  note: string
  position: Position
  createdAt: string
  samplePhoto?: SamplePhoto
  photo?: Blob
  verification?: Verification
}

export const categoryColors: Record<Category, string> = {
  面食: '#a9422d', 咖啡: '#53644c', 烧烤: '#a15f38',
  甜品: '#95637c', 家常菜: '#887135', 其他: '#566975',
}

export const samplePhotos: Record<SamplePhoto, [number, number]> = {
  noodles: [0, 0], coffee: [1, 0], skewers: [0, 1], cake: [1, 1],
}

type MealSlot = 'breakfast' | 'lunch' | 'tea' | 'dinner' | 'late'
type DiningDetails = { slots: MealSlot[]; reason: string; signature: string[]; hours: string }
type LegacyRestaurant = DiningDetails & Pick<FoodEntry, 'id' | 'name' | 'category' | 'samplePhoto'> & { price: number; position: Point }

const legacyRestaurants: LegacyRestaurant[] = [
  { id: 'demo-noodles', name: '三两面馆', category: '面食', price: 28, position: { x: 324, y: 332 }, samplePhoto: 'noodles',
    slots: ['breakfast', 'lunch'], reason: '红油臊子现炒，赶时间也能吃上一碗热面。', signature: ['红油拌面', '溏心蛋'], hours: '06:00–14:00' },
  { id: 'demo-coffee', name: '松间咖啡', category: '咖啡', price: 36, position: { x: 660, y: 194 }, samplePhoto: 'coffee',
    slots: ['breakfast', 'tea'], reason: '黄油可颂分批出炉，靠窗正好喝一杯拿铁。', signature: ['冰燕麦拿铁', '黄油可颂'], hours: '06:00–18:00' },
  { id: 'demo-skewers', name: '炭火小院', category: '烧烤', price: 68, position: { x: 685, y: 475 }, samplePhoto: 'skewers',
    slots: ['dinner', 'late'], reason: '小炉慢烤肉串，适合和朋友分一盘。', signature: ['孜然肉串', '炭烤青椒'], hours: '17:00–次日 06:00' },
  { id: 'demo-cake', name: '抹茶邮局', category: '甜品', price: 42, position: { x: 745, y: 323 }, samplePhoto: 'cake',
    slots: ['tea', 'dinner'], reason: '微苦的抹茶配焦香巴斯克，两人分食刚好。', signature: ['抹茶巴斯克', '手打薄茶'], hours: '13:00–21:00' },
  { id: 'demo-canteen', name: '巷口食堂', category: '家常菜', price: 32, position: { x: 368, y: 361 },
    slots: ['lunch', 'dinner'], reason: '盖饭现点现炒，米饭最适合拌上番茄汁。', signature: ['番茄炒蛋盖饭', '蒜香时蔬'], hours: '10:00–21:00' },
  { id: 'demo-breakfast', name: '栖桥小馆', category: '面食', price: 23, position: { x: 513, y: 554 },
    slots: ['breakfast', 'lunch'], reason: '桥头一碗清汤面，汤底清鲜，浇头可以自己挑。', signature: ['清汤细面', '雪菜肉丝'], hours: '06:00–14:00' },
  { id: 'xiyuan-soy', name: '西园豆坊', category: '其他', price: 16, position: { x: 184, y: 192 },
    slots: ['breakfast'], reason: '晨磨豆浆配一根热油条，是西园里的早饭。', signature: ['咸豆浆', '现炸油条'], hours: '06:00–10:00' },
  { id: 'qinghe-bakery', name: '青禾烘焙间', category: '甜品', price: 29, position: { x: 367, y: 173 },
    slots: ['breakfast', 'tea'], reason: '盐面包外脆内软，下午还能碰上第二炉。', signature: ['海盐面包', '柚子磅蛋糕'], hours: '06:00–17:00' },
  { id: 'east-kitchen', name: '东岸砂锅', category: '家常菜', price: 46, position: { x: 593, y: 320 },
    slots: ['lunch', 'dinner'], reason: '砂锅直接上桌，锅边的米饭带一点焦香。', signature: ['腊味煲仔饭', '菌菇砂锅'], hours: '10:00–21:00' },
  { id: 'east-sweets', name: '东岸糖水铺', category: '甜品', price: 22, position: { x: 836, y: 529 },
    slots: ['tea', 'late'], reason: '小锅慢熬的糖水清甜，散步后可坐下来歇脚。', signature: ['陈皮红豆沙', '姜汁撞奶'], hours: '14:00–次日 06:00' },
  { id: 'qiqiao-grill', name: '栖桥夜炉', category: '烧烤', price: 54, position: { x: 331, y: 546 },
    slots: ['dinner', 'late'], reason: '桥南小炉现烤鲜蔬，撒一把辣椒面更香。', signature: ['烤茄子', '炭烤鸡翅'], hours: '17:00–次日 06:00' },
  { id: 'south-congee', name: '南街粥铺', category: '家常菜', price: 19, position: { x: 621, y: 624 },
    slots: ['late', 'breakfast'], reason: '夜里也有热粥，配两碟小菜刚好。', signature: ['皮蛋瘦肉粥', '葱油小饼'], hours: '21:00–次日 10:00' },
]

type StoredEntry = Omit<FoodEntry, keyof DiningDetails> & Partial<DiningDetails>

// Version-one records have no restaurantId. Match the original place without using a name alone.
export function withDiningDetails(record: StoredEntry): FoodEntry {
  const position = record.position
  const place = legacyRestaurants.find(item => record.restaurantId ? item.id === record.restaurantId :
    'x' in position && item.name === record.name && item.position.x === position.x && item.position.y === position.y)
  return {
    slots: place?.slots ?? [], signature: place?.signature ?? [], hours: place?.hours ?? '', reason: place?.reason ?? '',
    ...record, restaurantId: place?.id ?? record.restaurantId,
  }
}

let database: Promise<IDBDatabase> | undefined
const storeName = 'entries'

function openDatabase() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('shiji-virtual-demo', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return database
}

export async function loadEntries(): Promise<FoodEntry[]> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).getAll()
    request.onsuccess = () => resolve((request.result as StoredEntry[]).map(withDiningDetails))
    request.onerror = () => reject(request.error)
  })
}

async function writeEntry(change: (store: IDBObjectStore) => void) {
  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    change(transaction.objectStore(storeName))
  })
}

export const saveEntry = (entry: FoodEntry) => writeEntry(store => store.put(entry))
export const deleteEntry = (id: string) => writeEntry(store => store.delete(id))

export const dateLabel = (iso: string) => new Intl.DateTimeFormat('zh-CN', {
  month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai',
}).format(new Date(iso))

export function district(point: Position, restaurantId?: string) {
  if ('lng' in point) return restaurantId ? '西湖区' : '杭州地图选点'
  if (point.y > 472) return '虚拟街区 · 栖桥南街'
  if (point.x < 460) return '虚拟街区 · 西园里'
  return '虚拟街区 · 青禾东岸'
}

export const verificationLabel = {
  inside: '300 米圈内', outside: '300 米圈外', uncertain: '无法确认',
}

const metresPerUnit = 3
const latitude = 31 * Math.PI / 180
const earthRadius = 6_371_000

export type Scenario = 'near' | 'edge' | 'far'
const scenarioDistances: Record<Scenario, number> = { near: 180, edge: 290, far: 430 }

export function simulateVerification(target: Position, scenario: Scenario) {
  const targetLatitude = 'lat' in target ? target.lat * Math.PI / 180 : latitude - target.y * metresPerUnit / earthRadius
  const dLng = scenarioDistances[scenario] / (earthRadius * Math.cos('lat' in target ? targetLatitude : latitude))
  const a = Math.cos(targetLatitude) ** 2 * Math.sin(dLng / 2) ** 2
  const distance = earthRadius * 2 * Math.asin(Math.sqrt(a))
  const accuracy = 35
  const status = distance + accuracy <= 300 ? 'inside' : distance - accuracy > 300 ? 'outside' : 'uncertain'
  const verification: Verification = { status, distance: Math.round(distance), accuracy }
  return verification
}

export async function compressPhoto(file: File) {
  if (file.size > 20 * 1024 * 1024) throw new Error('请选择 20 MB 以内的照片。')
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1100 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法压缩照片。')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法压缩照片。')), 'image/jpeg', 0.84)
    })
  } finally {
    bitmap.close()
  }
}
