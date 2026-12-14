import type { FeatureCollection } from 'geojson'
import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'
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
      { id: 'land', type: 'background', paint: { 'background-color': '#f6eddc' } },
      { id: 'park', type: 'fill', source: 'xihu', filter: ['all', polygon, kind('green')],
        paint: { 'fill-color': '#c4eaaf', 'fill-opacity': 0.96 } },
      { id: 'water', type: 'fill', source: 'xihu', filter: ['all', polygon, kind('water')],
        paint: { 'fill-color': '#a4dafa', 'fill-outline-color': '#a4dafa' } },
      { id: 'waterways', type: 'line', source: 'xihu', filter: kind('waterline'),
        paint: { 'line-color': '#a4dafa', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 17, 2.4] } },
      { id: 'buildings', type: 'fill', source: 'xihu', minzoom: 13, filter: kind('building'),
        paint: { 'fill-color': '#f8e8ce', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0.48, 15, 1] } },
      { id: 'paths', type: 'line', source: 'xihu', minzoom: 13.5, filter: kind('path'),
        paint: { 'line-color': '#fff', 'line-width': 1, 'line-dasharray': [2, 2], 'line-opacity': 0.68 } },
      { id: 'local-roads', type: 'line', source: 'xihu', minzoom: 11, filter: kind('local'),
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 11, 1, 15, 4, 18, 9] } },
      { id: 'roads-casing', type: 'line', source: 'xihu', filter: ['in', ['get', 'kind'], ['literal', ['major', 'main']]],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#efe0c7', 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 9, 1, 13, 4, 17, 14] } },
      { id: 'main-roads', type: 'line', source: 'xihu', filter: ['in', ['get', 'kind'], ['literal', ['major', 'main']]],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#ffffff',
          'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 9, 0.7, 13, 3.4, 17, 13] } },
      { id: 'district-outline', type: 'line', source: 'xihu', filter: kind('boundary'),
        paint: { 'line-color': '#a39373', 'line-width': 1.5, 'line-dasharray': [4, 3], 'line-opacity': 0.24 } },
      { id: 'place-labels', type: 'symbol', source: 'xihu', minzoom: 10,
        filter: ['all', ['==', ['geometry-type'], 'Point'], named, ['!=', ['get', 'name'], '西湖'], ['==', ['index-of', '社区', ['get', 'name']], -1], ['!=', ['get', 'kind'], 'landmark']],
        layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-max-width': 9,
          'text-size': ['match', ['get', 'kind'], 'water', 16, 'green', 13, 12], 'text-padding': 22 },
        paint: { 'text-color': ['match', ['get', 'kind'], 'water', '#346d9a', 'green', '#577b4b', '#776570'],
          'text-halo-color': '#fffaf3', 'text-halo-width': 1.5 } },
      { id: 'road-labels', type: 'symbol', source: 'xihu', minzoom: 13.45,
        filter: ['all', line, named, ['in', ['get', 'kind'], ['literal', ['major', 'main', 'local']]]],
        layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 12.5, 'symbol-placement': 'line', 'symbol-spacing': 395 },
        paint: { 'text-color': '#755f69', 'text-halo-color': '#fffaf0', 'text-halo-width': 1.3 } },
      { id: 'landmark-labels', type: 'symbol', source: 'xihu', minzoom: 12.5, filter: kind('landmark'),
        layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 12, 'text-padding': 16 },
        paint: { 'text-color': '#425c3d', 'text-halo-color': '#fffaf3', 'text-halo-width': 1.3 } },
    ],
  }
}
