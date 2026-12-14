import OpeningHours from 'opening_hours'
import type { Restaurant } from './xihu'

export const daytimeMeals = [
  { label: '早餐', hour: 8 },
  { label: '午餐', hour: 12 },
  { label: '下午茶', hour: 15 },
  { label: '晚餐', hour: 18 },
] as const

export type MealHour = typeof daytimeMeals[number]['hour']
const hangzhou = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', dateStyle: 'short' })
const hoursCache = new Map<string, OpeningHours | null>()

export function hangzhouDate(now: Date) {
  return hangzhou.format(now)
}

function scheduledAt(hours: string | undefined, time: Date): boolean | undefined {
  if (!hours) return undefined
  if (!hoursCache.has(hours)) {
    // In a list of bare daily intervals a semicolon can make the library discard lunch.
    // Keep weekday and exception rules untouched.
    const daily = /^\d{1,2}:\d\d-\d{1,2}:\d\d(?:;\s*\d{1,2}:\d\d-\d{1,2}:\d\d)+$/
    try {
      hoursCache.set(hours, new OpeningHours(daily.test(hours) ? hours.replaceAll(';', ',') : hours))
    } catch {
      hoursCache.set(hours, null)
    }
  }
  const schedule = hoursCache.get(hours)
  try {
    return !schedule || schedule.getUnknown(time) ? undefined : schedule.getState(time)
  } catch {
    return undefined
  }
}

// A meal suggestion is a browsing hint only. Never write it to the restaurant's hours.
function mealFit(place: Restaurant, hour: MealHour): 'preferred' | 'other' | undefined {
  const tags = [place.name, place.cuisine, place.category].join(' ')
  const breakfast = /breakfast|早餐|早点|包子|烧饼|粥铺|生煎|豆浆/i.test(tags)
  const tea = /coffee|dessert|ice_cream|bakery|cake|咖啡|甜品|奶吧|蛋糕|茶室|茶树|茶饮|茶馆|悦览树|冰淇淋|\btea\b/i.test(tags)
  const snack = /小吃|小馋猫|生煎|烧饼|知味观|沙縣/.test(tags)
  const quick = /burger|sandwich|麦当劳|肯德基|德克士|汉堡|三明治/i.test(tags)
  const noodles = /noodle|ramen|dumplings|面食|面館|碗面|面老爹|饺子|云吞/i.test(tags)
  switch (hour) {
    case 8:
      if (breakfast) return 'preferred'
      if (noodles || quick || /奶吧|面包|咖啡|牛肉汤|沙县|沙縣/.test(tags)) return 'other'
      break
    case 15:
      if (tea) return 'preferred'
      if (snack || quick || /pizza|比萨|披萨|必胜客/i.test(tags)) return 'other'
      break
    case 12:
    case 18:
      if (tea || /早餐|早点|烧饼|包子|breakfast/i.test(tags)) return
      if (hour === 12 && (noodles || snack || /拌饭|骨头饭|汤|自助餐/.test(tags))) return 'preferred'
      if (hour === 18 && /杭帮|餐厅|餐廳|酒楼|饭店|渔|刺身|寿司|山房|家宴|楼外楼|外婆家|紫薇厅|烧烤/.test(tags)) return 'preferred'
      return 'other'
  }
}

export function mealResults(places: Restaurant[], hour: MealHour, date: string, strict: boolean) {
  const time = new Date(date + 'T' + String(hour).padStart(2, '0') + ':00:00')
  const scheduled = new Set<string>()
  const preferred: Restaurant[] = []
  const other: Restaurant[] = []
  const hoursOnly: Restaurant[] = []
  const branches: Restaurant[] = []
  const names = new Set<string>()
  for (const place of places) {
    const open = scheduledAt(place.hours, time)
    if (open === false || (strict && open !== true)) continue
    const fit = mealFit(place, hour)
    if (!fit && !open) continue
    if (open) scheduled.add(place.id)
    // Show a variety of places before further branches of the same chain.
    if (names.has(place.name)) branches.push(place)
    else if (!fit) hoursOnly.push(place)
    else if (fit === 'preferred') preferred.push(place)
    else other.push(place)
    names.add(place.name)
  }
  const byHours = (a: Restaurant, b: Restaurant) => Number(scheduled.has(b.id)) - Number(scheduled.has(a.id))
  return { places: [...preferred.sort(byHours), ...other.sort(byHours), ...hoursOnly, ...branches], scheduled }
}
