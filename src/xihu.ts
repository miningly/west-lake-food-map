import type { FeatureCollection } from 'geojson'
import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'
import OpeningHours from 'opening_hours'
import snapshotUrl from './assets/xihu.json.gz?inline'
import type { Category, GeoPoint } from './entries'

export type Restaurant = {
  id: string
  name: string
  amenity: 'restaurant' | 'fast_food' | 'food_court'
  position: GeoPoint
  category: Category
  cuisine?: string
  hours?: string
  street?: string
  number?: string
  nearStreet?: string
}

type Coordinates = [number, number]
type Bounds = [Coordinates, Coordinates]
type Snapshot = {
  timestamp: string
  relationId: number
  overview: Bounds
  bounds: Bounds
  basemap: FeatureCollection
  restaurants: (Omit<Restaurant, 'position' | 'category'> & { position: Coordinates })[]
}

export type XihuData = Omit<Snapshot, 'restaurants'> & { restaurants: Restaurant[] }

export const daytimeMeals = [
  { label: '早餐', hour: 8 },
  { label: '午餐', hour: 12 },
  { label: '下午茶', hour: 15 },
  { label: '晚餐', hour: 18 },
] as const

const timeZone = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', dateStyle: 'short' })
const hoursCache = new Map<string, OpeningHours | null>()

export function servesAt(place: Restaurant, hour: number, now: Date) {
  if (!place.hours) return false
  if (!hoursCache.has(place.hours)) {
    try {
      hoursCache.set(place.hours, new OpeningHours(place.hours))
    } catch {
      hoursCache.set(place.hours, null)
    }
  }
  const [year, month, day] = timeZone.format(now).split('-').map(Number)
  try {
    return hoursCache.get(place.hours)?.getState(new Date(year!, month! - 1, day!, hour)) ?? false
  } catch {
    return false
  }
}

function diningCategory(place: Snapshot['restaurants'][number]): Category {
  const tags = `${place.cuisine ?? ''} ${place.name}`.toLowerCase()
  if (/noodle|ramen|面馆|麵館|拉[面麵]|拌[面麵]|片儿川|米线|水[饺餃]/.test(tags)) return '面食'
  if (/coffee|咖啡/.test(tags)) return '咖啡'
  if (/barbecue|bbq|grill|烧烤|烤肉|烤串/.test(tags)) return '烧烤'
  if (/dessert|cake|ice_cream|甜品|蛋糕|冰淇淋/.test(tags)) return '甜品'
  if (/chinese|zhejiang|hangzhou|杭帮|浙菜|家常|土菜/.test(tags)) return '家常菜'
  return '其他'
}

const cuisineNames: Record<string, string> = {
  local: '本地菜', breakfast: '早餐', soup: '汤品', sushi: '寿司', mexican: '墨西哥菜', sandwich: '三明治', vietnamese: '越南菜',
  chinese: '中餐', zhejiang: '浙菜', hangzhou: '杭帮菜', regional: '地方菜', noodle: '面食', noodles: '面食',
  japanese: '日料', korean: '韩餐', thai: '泰餐', indian: '印度菜', italian: '意大利菜', asian: '亚洲菜',
  burger: '汉堡', pizza: '披萨', barbecue: '烧烤', hot_pot: '火锅', hotpot: '火锅', seafood: '海鲜',
  western: '西餐', international: '国际料理', vegetarian: '素食', ramen: '拉面', dumplings: '饺子',
  steak_house: '牛排', sichuan: '川菜', cantonese: '粤菜', tea: '茶饮', chicken: '鸡肉料理',
}

export function cuisineLabel(place: Restaurant) {
  return place.cuisine?.split(';').map(value => cuisineNames[value.trim()] ?? value.trim().replaceAll('_', ' '))
    .filter(Boolean).join('、') || { restaurant: '餐厅', fast_food: '快餐', food_court: '美食广场' }[place.amenity]
}

// Browsing tags and editorial artwork are independent of the source's cuisine field.
export const types = ['全部', '杭帮菜', '面食', '小吃', '快餐', '日韩料理'] as const
export function foodType(place: Restaurant) {
  const text = place.name + cuisineLabel(place)
  if (/楼外楼|外婆家|绿茶餐厅|知味观|紫薇厅|桂语山房|杭州人家|杭州味道|东坡阁|杭帮菜/.test(text)) return '杭帮菜'
  if (/小吃|生煎|包子|烧饼|水饺|饺子|云吞|粥铺/.test(text)) return '小吃'
  if (/面馆|面館|拉面|拉麵|面食|意面|碗面|面老爹/.test(text)) return '面食'
  if (/刺身|寿司|日料|韩餐/.test(text)) return '日韩料理'
  if (place.amenity === 'fast_food' || /汉堡|必胜客|达美乐|肯德基|麦当劳/.test(text)) return '快餐'
  return ''
}
export function illustration(place: Restaurant) {
  const type = foodType(place)
  if (/楼外楼|渔家|渔江|巡鮮/.test(place.name)) return 'fish'
  if (type === '小吃' || place.name === '知味观') return 'bao'
  if (type === '面食') return 'noodles'
  if (/茶室|奶吧|茶树/.test(place.name)) return 'tea'
  if (type === '快餐') return 'burger'
  if (type === '日韩料理') return 'sushi'
  if (/外婆家|东坡|骨头/.test(place.name)) return 'pork'
  return 'stew'
}

export function restaurantAddress(place: Restaurant) {
  if (place.street) return [place.street, place.number].filter(Boolean).join(' ')
  return place.nearStreet ? `${place.nearStreet}附近` : ''
}

export function restaurantHours(hours?: string) {
  if (!hours) return '暂无营业时间资料'
  const daily = /^Mo-Su (\d\d:\d\d)-(\d\d:\d\d)$/.exec(hours)
  return daily ? `每日 ${daily[1]}–${daily[2]}` : hours
}

let snapshot: Promise<XihuData> | undefined

export function loadXihuData() {
  snapshot ??= readSnapshot().catch(error => {
    snapshot = undefined
    throw error
  })
  return snapshot
}

async function readSnapshot(): Promise<XihuData> {
  const response = await fetch(snapshotUrl)
  if (!response.body || !response.ok) throw new Error('Cannot read the bundled map snapshot')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const data: Snapshot = await new Response(stream).json()
  return {
    ...data,
    restaurants: data.restaurants.map(place => ({
      ...place,
      category: diningCategory(place),
      position: { lng: place.position[0], lat: place.position[1] },
    })),
  }
}

const kind = (value: string): ExpressionSpecification => ['==', ['get', 'kind'], value]
const polygon: ExpressionSpecification = ['==', ['geometry-type'], 'Polygon']
const line: ExpressionSpecification = ['==', ['geometry-type'], 'LineString']
const named: ExpressionSpecification = ['has', 'name']
const font = ['Microsoft YaHei', 'PingFang SC', 'sans-serif']

export function daylightStyle(data: XihuData): StyleSpecification {
  return {
    version: 8,
    sources: {
      xihu: { type: 'geojson', data: data.basemap, maxzoom: 16, tolerance: 0.4 },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': '#f4f0e5' } },
      { id: 'park', type: 'fill', source: 'xihu', filter: ['all', polygon, kind('green')],
        paint: { 'fill-color': '#cfe3bc', 'fill-opacity': 0.82 } },
      { id: 'water', type: 'fill', source: 'xihu', filter: ['all', polygon, kind('water')],
        paint: { 'fill-color': '#a3d7dc', 'fill-outline-color': '#90c9cf' } },
      { id: 'waterways', type: 'line', source: 'xihu', filter: kind('waterline'),
        paint: { 'line-color': '#a4d0d5', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 17, 2.4] } },
      { id: 'buildings', type: 'fill', source: 'xihu', minzoom: 13, filter: kind('building'),
        paint: { 'fill-color': '#ded6c8', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.2, 15, 0.88] } },
      { id: 'paths', type: 'line', source: 'xihu', minzoom: 13.5, filter: kind('path'),
        paint: { 'line-color': '#b9957a', 'line-width': 1, 'line-dasharray': [2, 2], 'line-opacity': 0.72 } },
      { id: 'local-roads', type: 'line', source: 'xihu', minzoom: 11, filter: kind('local'),
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#fffdf7', 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 11, 0.5, 15, 3.2, 18, 7] } },
      { id: 'roads-casing', type: 'line', source: 'xihu', filter: ['in', ['get', 'kind'], ['literal', ['major', 'main']]],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#e1d6bc', 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 9, 0.8, 13, 3.5, 17, 10] } },
      { id: 'main-roads', type: 'line', source: 'xihu', filter: ['in', ['get', 'kind'], ['literal', ['major', 'main']]],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': ['match', ['get', 'kind'], 'major', '#ffe1ac', '#fffdf6'],
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 9, 0.5, 13, 2.5, 17, 8.5] } },
      { id: 'district-outline', type: 'line', source: 'xihu', filter: kind('boundary'),
        paint: { 'line-color': '#a39373', 'line-width': 1.5, 'line-dasharray': [4, 3], 'line-opacity': 0.46 } },
      { id: 'place-labels', type: 'symbol', source: 'xihu', minzoom: 10,
        filter: ['all', ['==', ['geometry-type'], 'Point'], named, ['!=', ['get', 'name'], '西湖'], ['==', ['index-of', '社区', ['get', 'name']], -1], ['!=', ['get', 'kind'], 'landmark']],
        layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-max-width': 9,
          'text-size': ['match', ['get', 'kind'], 'water', 16, 'green', 13, 12], 'text-padding': 22 },
        paint: { 'text-color': ['match', ['get', 'kind'], 'water', '#3c777f', 'green', '#517446', '#665f55'],
          'text-halo-color': '#f6f2e6', 'text-halo-width': 1.5 } },
      { id: 'road-labels', type: 'symbol', source: 'xihu', minzoom: 13.45,
        filter: ['all', line, named, ['in', ['get', 'kind'], ['literal', ['major', 'main', 'local', 'path']]]],
        layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 11.5, 'symbol-placement': 'line', 'symbol-spacing': 395 },
        paint: { 'text-color': '#888274', 'text-halo-color': '#fffaf0', 'text-halo-width': 1.3 } },
      { id: 'landmark-labels', type: 'symbol', source: 'xihu', minzoom: 12.5, filter: kind('landmark'),
        layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 12, 'text-padding': 8 },
        paint: { 'text-color': '#59704b', 'text-halo-color': '#f6f2e6', 'text-halo-width': 1.3 } },
    ],
  }
}
