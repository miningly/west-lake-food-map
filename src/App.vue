<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue'
import { Map as MapIcon, Heart, Footprints, Plus, Search, SlidersHorizontal, List, ArrowRight, MapPin, X, Dices, Check, Camera, Star, Share2, RotateCcw, NotebookPen } from '@lucide/vue'
import { LngLat } from 'maplibre-gl'
import { firstVisit, moveResults, reduceMotion, sparkle, useSheetDrag } from './motion'
import CheckinSeal from './components/CheckinSeal.vue'
import FoodMap from './components/FoodMap.vue'
import FoodPhoto from './components/FoodPhoto.vue'
import PlaceDetail from './components/PlaceDetail.vue'
import {
  categories, categoryColors, compressPhoto, dateLabel, deleteEntry, district, loadEntries,
  saveEntry, simulateVerification, verificationLabel, withDiningDetails,
  type Category, type FoodEntry, type GeoPoint, type Position,
  type SamplePhoto, type Scenario, type Verification,
} from './entries'
import { downloadPoster, drawPoster, entryArt } from './poster'
import { placeHash, readPlaceHash } from './placeLinks'
import { daytimeMeals, hangzhouDate, mealResults, type MealHour } from './meals'
import { cuisineLabel, foodType, types, illustration, loadXihuData, restaurantAddress, type Restaurant, type XihuData } from './xihu'

type Modal = 'form' | 'detail' | 'poster'
type Tab = 'map' | 'journal' | 'saved'
type Draft = {
  id?: string; restaurantId?: string; verificationSkipped?: boolean;
  name: string; category: Category; rating: number | ''; price: number | ''; note: string;
  position?: Position; samplePhoto?: SamplePhoto; photo?: Blob; verification?: Verification; createdAt?: string; hours?: string;
}
const entries = ref<FoodEntry[]>([])
const placeRoute = ref(readPlaceHash(location.hash))
const activeTab = ref<Tab>(historyTab())
const mapOpened = ref(placeRoute.value === null)
const isMap = computed(() => placeRoute.value === null && activeTab.value === 'map')
const pageHeading = ref<HTMLElement>()
const favoriteKey = 'shiji-favorite-places-v1'
const favorites = ref<string[]>([])
let placeLink: HTMLAnchorElement | null = null
const dialog = ref<HTMLDialogElement>()
const modal = ref<Modal | null>(null)
const activeEntry = ref<FoodEntry | null>(null)
const picking = ref(false)
const resumeFormAfterPicking = ref(false)
const draft = reactive<Draft>({ name: '', category: '面食', rating: '', price: '', note: '' })
const scenario = ref<Scenario>('near')
const loading = ref(true)
const status = ref('')
const journalButton = ref<HTMLElement>()
const stamped = ref('')
const opening = ref(isMap.value && firstVisit())
const rolling = ref(false)
let rollTimer: number | undefined
const storageError = ref('')
const formError = ref('')
const detailError = ref('')
const posterError = ref('')
const poster = ref<HTMLCanvasElement>()
const posterReady = ref(false)
const busy = ref(false)
const processingPhoto = ref(false)
const confirmingDelete = ref(false)
let imageRequest = 0

const sorted = computed(() => [...entries.value].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt)))
const tagCounts = computed(() => categories.map(category => ({ category, count: entries.value.filter(entry => entry.category === category).length }))
  .filter(tag => tag.count > 0).sort((left, right) => right.count - left.count))

const mapData = shallowRef<XihuData>()
const mapError = ref('')
const query = ref('')
const dayHour = ref<MealHour | null>(null)
const onlyScheduled = ref(false)
const today = ref(hangzhouDate(new Date()))
const listOpen = ref(false)
const position = shallowRef<GeoPoint>()
const compact = window.matchMedia('(max-width: 760px)')
const mobile = ref(compact.matches)
const list = ref<HTMLElement>()
const foodFilter = ref<typeof types[number]>('全部')
const quickTypes = computed(() => {
  if (!mobile.value) return types
  const initial = types.slice(0, 4)
  return initial.includes(foodFilter.value) ? initial : [...initial.slice(0, 3), foodFilter.value]
})
const filtered = computed(() => Boolean(query.value.trim() || dayHour.value !== null || foodFilter.value !== '全部'))
const visited = computed(() => new Set(entries.value.map(entry => entry.restaurantId)))
const featured = ['node/3387263609', 'node/11310992291', 'node/8354255917', 'node/13284781110', 'node/1735471860', 'way/675833158', 'node/13673967196']
const rank = (place: Restaurant) => {
  const index = featured.indexOf(place.id)
  return index === -1 ? featured.length : index
}
const sheet = ref<HTMLElement>()
const sheetToggle = ref<HTMLButtonElement>()
const filterMenu = ref<HTMLDetailsElement>()
const dockHeight = ref(0)
const drag = useSheetDrag(sheet, listOpen, () => closeRestaurant())
const dragHeight = drag.height
const dragEvents = {
  pointerdown: drag.start, pointermove: drag.move, pointerup: drag.finish,
  pointercancel: drag.cancel, lostpointercapture: drag.cancel,
}
const directory = computed(() => [...(mapData.value?.restaurants ?? [])].sort((a, b) => {
  const distance = ({ lng, lat }: GeoPoint) => Math.hypot((lng - 120.126) * 0.86, lat - 30.261)
  return rank(a) - rank(b) || distance(a.position) - distance(b.position)
}))
const searchResults = computed(() => {
  const term = query.value.trim().normalize('NFKC').toLowerCase()
  return directory.value.filter(place =>
    (foodFilter.value === '全部' || foodType(place) === foodFilter.value) &&
    (!term || `${place.name} ${foodType(place)} ${cuisineLabel(place)} ${restaurantAddress(place)}`.normalize('NFKC').toLowerCase().includes(term)))
})
const meals = computed(() => daytimeMeals.map(meal => ({
  ...meal,
  ...mealResults(searchResults.value, meal.hour, today.value, onlyScheduled.value),
})))
const activeMeal = computed(() => meals.value.find(meal => meal.hour === dayHour.value))
const matchingPlaces = computed(() => activeMeal.value?.places ?? searchResults.value)
const selected = shallowRef<Restaurant | null>(null)
const hoveredId = ref<string | null>(null)
const foodMap = ref<InstanceType<typeof FoodMap>>()
const cardHeading = ref<HTMLElement>()
let returnFocus: HTMLElement | null = null
let restoreList = false
let listOffset = 0
let clockTimer: number
const latestVisit = computed(() => selected.value && sorted.value.find(entry => entry.restaurantId === selected.value!.id))
const selectedPhoto = computed(() => sorted.value.find(entry => entry.restaurantId === selected.value?.id && entry.photo)?.photo)
const selectedLocation = computed(() => {
  if (!selected.value) return ''
  const point = selected.value.position
  if (!position.value) return restaurantAddress(selected.value) || '杭州 · 西湖区'
  const m = new LngLat(point.lng, point.lat).distanceTo(new LngLat(position.value.lng, position.value.lat))
  return '直线约 ' + (m < 1000 ? Math.round(m) + ' 米' : (m / 1000).toFixed(1) + ' 公里')
})
const routedPlace = computed(() => mapData.value?.restaurants.find(place => place.id === placeRoute.value))
const placeVisits = computed(() => routedPlace.value ? sorted.value.filter(entry => entry.restaurantId === routedPlace.value?.id) : [])
const favoritePlaces = computed(() => directory.value.filter(place => favorites.value.includes(place.id)))

function historyTab(): Tab {
  const tab = history.state?.shijiPlaceOrigin ?? history.state?.shijiTab
  return tab === 'journal' || tab === 'saved' ? tab : 'map'
}

function syncPlaceRoute() {
  const next = readPlaceHash(location.hash)
  const tab = historyTab()
  if (next === placeRoute.value && tab === activeTab.value) return
  if (next !== placeRoute.value) modal.value = null
  placeRoute.value = next
  activeTab.value = tab
  if (next === null && tab === 'map') mapOpened.value = true
}

function openPlacePage(event: MouseEvent, id: string) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  status.value = ''
  placeLink = event.currentTarget as HTMLAnchorElement
  history.pushState({ shijiPlaceOrigin: activeTab.value }, '', placeHash(id))
  syncPlaceRoute()
}

function leavePlace() {
  if (history.state?.shijiPlaceOrigin) history.back()
  else {
    const url = new URL(location.href)
    url.hash = ''
    history.replaceState(null, '', url)
    syncPlaceRoute()
  }
}

watch([placeRoute, routedPlace, mapError, mapData], async ([route], [previousRoute]) => {
  await nextTick()
  if (route !== null) {
    window.scrollTo(0, 0)
    pageHeading.value?.focus({ preventScroll: true })
  } else if (previousRoute !== null) {
    foodMap.value?.resize()
    if (placeLink?.isConnected) placeLink.focus({ preventScroll: true })
  }
})

function readFavorites() {
  const saved: unknown = JSON.parse(localStorage.getItem(favoriteKey) ?? '[]')
  return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
}

function syncFavorites(event?: StorageEvent) {
  if (event && event.key !== favoriteKey && event.key !== null) return
  try { favorites.value = readFavorites() }
  catch { favorites.value = [] }
}

function toggleFavorite(id: string, event: MouseEvent) {
  try {
    const saved = new Set(readFavorites())
    const adding = !saved.delete(id)
    if (adding) saved.add(id)
    const updated = [...saved]
    localStorage.setItem(favoriteKey, JSON.stringify(updated))
    favorites.value = updated
    if (adding) sparkle(event.currentTarget)
    status.value = adding ? '已加入收藏' : '已取消收藏'
  } catch { status.value = '无法保存收藏，请检查浏览器的站点存储设置。' }
}

watch([query, dayHour, foodFilter, () => dayHour.value !== null && onlyScheduled.value], () => {
  cancelRoll()
  if (list.value) void moveResults(list.value)
  if (!matchingPlaces.value.length || query.value.trim()) listOpen.value = true
  list.value?.scrollTo(0, 0)
  hoveredId.value = null
  if (selected.value) closeRestaurant({ focus: false, restoreCamera: false })
  void nextTick(() => foodMap.value?.fitResults(filtered.value))
})

function clearFilters() {
  foodFilter.value = '全部'
  query.value = ''
  setMeal(null)
}

function dismissFilters(event: Event) {
  if (!(event.target instanceof Element && event.target.closest('.surprise'))) cancelRoll()
  if (filterMenu.value?.open && !filterMenu.value.contains(event.target as Node)) filterMenu.value.open = false
}

function resizeLayout() {
  drag.cancel()
  mobile.value = compact.matches
  listOpen.value = false
  void nextTick(() => {
    if (selected.value) foodMap.value?.centerRestaurant(selected.value.position)
    else foodMap.value?.fitResults(filtered.value)
  })
}

function cancelRoll() {
  if (!rolling.value) return
  window.clearTimeout(rollTimer)
  foodMap.value?.endRoll()
  rolling.value = false
}

watch([isMap, selected, picking, modal, listOpen], cancelRoll)
watch([activeTab, placeRoute], () => {
  opening.value = false
  finishStamp()
})
function browse() {
  cancelRoll()
  closeRestaurant({ restoreCamera: false, focus: false })
  listOpen.value = false
  hoveredId.value = null
}
function searchPlaces() {
  closeRestaurant({ restoreCamera: false, focus: false })
  listOpen.value = true
}

function surprise() {
  if (rolling.value) return
  status.value = ''
  const pool = matchingPlaces.value.filter(place => place !== selected.value)
  const pick = pool[Math.floor(Math.random() * pool.length)] ?? matchingPlaces.value[0]
  if (!pick) return
  if (reduceMotion.matches) {
    void showRestaurant(pick)
    return
  }
  rolling.value = true
  foodMap.value?.rollPins()
  rollTimer = window.setTimeout(() => {
    cancelRoll()
    if (isMap.value && !modal.value && !picking.value && matchingPlaces.value.includes(pick)) void showRestaurant(pick)
  }, 630)
}

function finishStamp() {
  stamped.value = ''
  if (status.value === '已保存打卡') status.value = ''
}

watch(status, (message, _, onCleanup) => {
  if (message !== '已保存打卡') stamped.value = ''
  if (!message) return
  const timer = window.setTimeout(() => { status.value = '' }, 2600)
  onCleanup(() => clearTimeout(timer))
})

watch(sheet, (element, _, onCleanup) => {
  if (!element) {
    dockHeight.value = 0
    return
  }
  const resize = () => { dockHeight.value = element.offsetHeight }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(element)
  onCleanup(() => observer.disconnect())
})

function setMeal(hour: MealHour | null) {
  dayHour.value = hour
  if (hour === null) onlyScheduled.value = false
  if (filterMenu.value) {
    filterMenu.value.open = false
    filterMenu.value.querySelector('summary')?.focus()
  }
}

function escapeMap() {
  if (modal.value || !isMap.value) return
  if (rolling.value) return cancelRoll()
  if (filterMenu.value?.open) {
    filterMenu.value.open = false
    filterMenu.value.querySelector('summary')?.focus()
  } else if (picking.value) cancelPick()
  else if (selected.value) closeRestaurant()
  else if (listOpen.value) {
    listOpen.value = false
    void nextTick(() => sheetToggle.value?.focus({ preventScroll: true }))
  }
}

async function showRestaurant(place: Restaurant) {
  if (picking.value) {
    if (resumeFormAfterPicking.value) choosePoint(place.position)
    else {
      picking.value = false
      recordRestaurant(place)
    }
    return
  }
  status.value = ''
  if (!selected.value) {
    restoreList = listOpen.value
    listOffset = list.value?.scrollTop || 0
  }
  listOpen.value = false
  hoveredId.value = null
  if (filterMenu.value) filterMenu.value.open = false
  selected.value = place
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  await nextTick()
  foodMap.value?.centerRestaurant(place.position)
  cardHeading.value?.focus({ preventScroll: true })
}

function closeRestaurant({ restoreCamera = true, focus = true } = {}) {
  if (!selected.value) return
  selected.value = null
  if (restoreCamera && restoreList) {
    listOpen.value = true
    void nextTick(() => list.value?.scrollTo(0, listOffset))
  }
  restoreList = false
  foodMap.value?.finishInspection(restoreCamera)
  if (!focus) return
  void nextTick(() => {
    const target = returnFocus?.isConnected && returnFocus !== document.body ? returnFocus : sheetToggle.value
    target?.focus({ preventScroll: true })
  })
}

function recordRestaurant(place: Restaurant) {
  freshDraft()
  Object.assign(draft, { restaurantId: place.id, name: place.name, category: place.category, hours: place.hours, position: { ...place.position } })
  modal.value = 'form'
}

async function loadMap() {
  mapError.value = ''
  try {
    mapData.value = await loadXihuData()
  }
  catch { mapError.value = '西湖区地图数据读取失败。' }
}

onUnmounted(() => {
  cancelRoll()
  compact.removeEventListener('change', resizeLayout)
  document.removeEventListener('pointerdown', dismissFilters)
  window.clearInterval(clockTimer)
  window.removeEventListener('hashchange', syncPlaceRoute)
  window.removeEventListener('popstate', syncPlaceRoute)
  window.removeEventListener('storage', syncFavorites)
})

onMounted(async () => {
  compact.addEventListener('change', resizeLayout)
  document.addEventListener('pointerdown', dismissFilters)
  void loadMap()
  window.addEventListener('hashchange', syncPlaceRoute)
  window.addEventListener('popstate', syncPlaceRoute)
  window.addEventListener('storage', syncFavorites)
  syncFavorites()
  clockTimer = window.setInterval(() => { today.value = hangzhouDate(new Date()) }, 60_000)
  try { entries.value = await loadEntries() }
  catch { storageError.value = '暂时无法读取本地记录，请检查浏览器的站点存储设置。' }
  finally { loading.value = false }
})

watch(modal, async value => {
  if (value) finishStamp()
  await nextTick()
  if (value && !dialog.value?.open) dialog.value?.showModal()
  if (!value && dialog.value?.open) dialog.value.close()
  if (value === 'poster' && poster.value) {
    posterReady.value = false
    try {
      await drawPoster(poster.value, sorted.value, directory.value)
      posterReady.value = true
    } catch { posterError.value = '图片生成失败，请重试。' }
  }
})

function freshDraft(entry?: FoodEntry) {
  imageRequest++
  processingPhoto.value = false
  formError.value = ''
  scenario.value = 'near'
  Object.assign(draft, {
    id: entry?.id, restaurantId: entry?.restaurantId, verificationSkipped: entry?.verificationSkipped,
    name: entry?.name ?? '', category: entry?.category ?? '面食',
    rating: entry?.rating ?? '', price: entry?.price ?? '', note: entry?.note ?? '',
    position: entry ? { ...entry.position } : undefined, samplePhoto: entry?.samplePhoto,
    photo: entry?.photo, verification: entry?.verification, createdAt: entry?.createdAt, hours: entry?.hours,
  })
}

function setTab(tab: Tab) {
  status.value = ''
  if (picking.value) cancelPick()
  closeRestaurant({ restoreCamera: tab === 'map', focus: false })
  hoveredId.value = null
  listOpen.value = false
  const url = new URL(location.href)
  url.hash = ''
  if (placeRoute.value === null) history.replaceState({ shijiTab: tab }, '', url)
  else history.pushState({ shijiTab: tab }, '', url)
  syncPlaceRoute()
}

function startEntry() {
  const current = routedPlace.value ?? selected.value
  if (current) {
    recordRestaurant(current)
    return
  }
  if (!isMap.value) setTab('map')
  freshDraft()
  status.value = ''
  closeRestaurant({ restoreCamera: false, focus: false })
  resumeFormAfterPicking.value = false
  listOpen.value = false
  picking.value = true
}

function choosePoint(point: GeoPoint) {
  draft.position = point
  draft.verification = undefined
  draft.verificationSkipped = false
  draft.restaurantId = undefined
  draft.hours = undefined
  picking.value = false
  resumeFormAfterPicking.value = false
  modal.value = 'form'
}

function cancelPick() {
  picking.value = false
  if (resumeFormAfterPicking.value) modal.value = 'form'
  resumeFormAfterPicking.value = false
}

function pickAgain() {
  if (!isMap.value) setTab('map')
  resumeFormAfterPicking.value = true
  closeRestaurant({ restoreCamera: false, focus: false })
  modal.value = null
  listOpen.value = false
  picking.value = true
}

function openEntry(entry: FoodEntry) {
  confirmingDelete.value = false
  detailError.value = ''
  activeEntry.value = entry
  modal.value = 'detail'
}


function editEntry(entry: FoodEntry) {
  freshDraft(entry)
  modal.value = 'form'
}

function checkLocation() {
  if (!draft.position) return
  draft.verification = simulateVerification(draft.position, scenario.value)
  draft.verificationSkipped = false
}

async function handlePhoto(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const request = ++imageRequest
  processingPhoto.value = true
  formError.value = ''
  try {
    const photo = await compressPhoto(file)
    if (request !== imageRequest) return
    draft.photo = photo
    draft.samplePhoto = undefined
  } catch (error) {
    if (request !== imageRequest) return
    formError.value = file.size > 20 * 1024 * 1024 && error instanceof Error
      ? error.message : '无法读取这张照片，请尝试 JPG、PNG 或 WebP。'
  } finally { if (request === imageRequest) processingPhoto.value = false }
}

function removePhoto() {
  imageRequest++
  processingPhoto.value = false
  draft.photo = undefined
  draft.samplePhoto = undefined
}

function closeDialog() {
  if (!busy.value) modal.value = null
}

async function submitEntry(event: SubmitEvent) {
  if (!draft.position || !draft.name.trim() || processingPhoto.value || busy.value) return
  const skip = (event.submitter as HTMLButtonElement | null)?.value === 'skip'
  if (!draft.id && !skip && !draft.verification) checkLocation()
  if (!skip && !draft.id && draft.verification?.status === 'outside') return
  const entry = withDiningDetails({
    restaurantId: draft.restaurantId, verificationSkipped: skip || draft.verificationSkipped,
    id: draft.id ?? crypto.randomUUID(), name: draft.name.trim(), category: draft.category,
    rating: draft.rating === '' ? null : Number(draft.rating), price: draft.price === '' ? null : Number(draft.price),
    note: draft.note.trim(), position: { ...draft.position }, createdAt: draft.createdAt ?? new Date().toISOString(),
    samplePhoto: draft.samplePhoto, photo: draft.photo,
    ...(draft.hours ? { hours: draft.hours } : {}),
    verification: draft.verification ? { ...draft.verification } : undefined,
  })
  busy.value = true
  formError.value = ''
  try {
    await saveEntry(entry)
    entries.value = [...entries.value.filter(item => item.id !== entry.id), entry]
    status.value = draft.id ? '已更新打卡' : '已保存打卡'
    if (!draft.id && !reduceMotion.matches) stamped.value = entry.createdAt
    modal.value = null
  } catch { formError.value = '保存失败，请检查站点存储空间后重试。' }
  finally { busy.value = false }
}

async function removeEntry(entry: FoodEntry) {
  busy.value = true
  detailError.value = ''
  try {
    await deleteEntry(entry.id)
    entries.value = entries.value.filter(item => item.id !== entry.id)
    modal.value = null
    status.value = '已删除打卡'
  } catch { detailError.value = '删除失败，请重试。' }
  finally { busy.value = false }
}

async function exportPoster() {
  busy.value = true
  posterError.value = ''
  try { if (poster.value) await downloadPoster(poster.value) }
  catch { posterError.value = '图片生成失败，请重试。' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="workspace" :class="{ 'is-map': isMap }" @keydown.esc="escapeMap">
    <header class="app-header">
      <button class="brand" aria-label="食迹首页" @click="setTab('map')">
        <svg class="brand-mark" viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <path d="M3 20C3 32 15 40 24 46C33 40 45 32 45 20Z" fill="currentColor"/>
          <g stroke="currentColor" stroke-width="3.2" stroke-linecap="round">
            <path d="M18 17 42 4M25 17 46 11M8 15Q4 12 9 9T10 3M15 13Q12 11 16 8"/>
          </g>
          <path d="M17 28Q24 36 31 28" stroke="white" stroke-linecap="round" stroke-width="3"/>
        </svg>
        <strong>食迹</strong>
      </button>
      <div class="region"><MapPin :size="17"/>杭州 · 西湖区</div>
      <nav class="app-nav" aria-label="页面导航">
        <button aria-label="探索地图" :aria-current="isMap ? 'page' : undefined" @click="setTab('map')"><MapPin/> <span>探索</span></button>
        <button aria-label="我的收藏" :aria-current="activeTab === 'saved' ? 'page' : undefined" @click="setTab('saved')"><Heart/> <span>收藏</span></button>
        <button ref="journalButton" aria-label="我的足迹" :aria-current="activeTab === 'journal' ? 'page' : undefined" @click="setTab('journal')"><Footprints/> <span>足迹</span></button>
        <button class="header-add" :disabled="loading || !mapData || picking" @click="startEntry"><NotebookPen/><span>打卡</span></button>
      </nav>
    </header>

    <p v-if="storageError" class="storage-alert" role="alert">{{ storageError }}</p>
    <main v-if="mapOpened && activeTab === 'map'" v-show="isMap" class="map-layout"
      :class="{ expanded: listOpen, inspecting: selected, picking, dragging: dragHeight !== undefined }" :style="{ '--dock-height': mobile ? dockHeight + 'px' : '0px' }">
      <FoodMap v-if="mapData" ref="foodMap" :data="mapData" :places="matchingPlaces" :selected-id="selected?.id ?? null" :hovered-id="hoveredId"
        :picking="picking" :intro="opening" @open="showRestaurant" @browse="browse" @locate="position = $event" @notice="status = $event"
        @pick="choosePoint" @cancel="cancelPick" />
      <div v-else class="map-stage">
        <div class="map-loading" role="status">
          {{ mapError || '正在打开西湖区地图…' }}
          <button v-if="mapError" class="secondary-button" @click="loadMap">重试</button>
        </div>
      </div>

      <template v-if="!picking && mapData">
        <div class="map-tools">
          <div class="restaurant-search">
            <Search/>
            <input v-model="query" type="search" aria-label="搜索餐馆或街道" placeholder="搜店名、菜系或街道" @focus="searchPlaces" @click="searchPlaces" @keydown.enter.prevent="searchPlaces(); ($event.target as HTMLInputElement).blur()">
            <button v-if="query" class="clear-search" aria-label="清空搜索" @click="query = ''"><X/></button>
            <button class="surprise" :class="{ rolling }" :aria-busy="rolling" :disabled="!matchingPlaces.length" :title="selected ? '随机换一家' : '随机选一家'" :aria-label="selected ? '随机换一家' : '随机选一家'" @click="surprise">
              <span v-if="rolling" class="die" aria-hidden="true"><i v-for="n in 6" :key="n"></i></span>
              <Dices v-else/>
            </button>
          </div>
          <div class="filters">
            <div class="types" role="group" aria-label="餐馆类型">
              <button v-for="type in quickTypes" :key="type" :aria-pressed="type === foodFilter" @click="foodFilter = type">
                <Check v-if="type === foodFilter"/>{{ type }}
              </button>
            </div>
            <details ref="filterMenu" class="filter-menu">
              <summary aria-label="餐馆筛选" :class="{ applied: activeMeal }"><SlidersHorizontal/>{{ activeMeal?.label || '筛选' }}</summary>
              <div class="filter-options" role="group" aria-label="餐馆筛选条件">
                <template v-if="mobile">
                  <h3>餐馆类型</h3>
                  <div class="more-types">
                    <button v-for="type in types" :key="type" :aria-pressed="type === foodFilter" @click="foodFilter = type; filterMenu!.open = false">{{ type }}</button>
                  </div>
                </template>
                <h3 class="meal-heading">用餐时段<small v-if="!onlyScheduled">含按品类推荐的店</small></h3>
                <label class="hours-only">仅看营业时间匹配的店<input v-model="onlyScheduled" type="checkbox" role="switch"></label>
                <button :aria-pressed="dayHour === null" @click="setMeal(null)">
                  不限时段<Check v-if="dayHour === null"/><span class="meal-count">{{ searchResults.length }} 家</span>
                </button>
                <button v-for="item in meals" :key="item.hour" :aria-pressed="dayHour === item.hour" @click="setMeal(item.hour)">
                  {{ item.label }} <small>{{ String(item.hour).padStart(2, '0') }}:00</small>
                  <Check v-if="dayHour === item.hour"/><span class="meal-count">{{ item.places.length }} 家</span>
                </button>
              </div>
            </details>
          </div>
        </div>

        <button v-if="!selected && !listOpen" ref="sheetToggle" class="list-toggle" :aria-label="`展开列表，共 ${matchingPlaces.length} 家餐馆`" @click="listOpen = true">
          <List/>餐馆列表 <b aria-live="polite">{{ matchingPlaces.length }}</b>
        </button>
        <section v-if="listOpen && !selected" ref="sheet" class="restaurant-dock results-sheet"
          :style="dragHeight === undefined ? {} : { height: dragHeight + 'px' }" aria-label="西湖区餐馆">
          <div class="results-heading">
            <button v-if="mobile" class="mobile-toggle handle" aria-label="收起餐馆列表" v-on="dragEvents" @click="drag.click($event, false)"></button>
            <h1>{{ activeMeal?.label ?? (filtered ? '找到' : '西湖区') }} {{ matchingPlaces.length }} 家餐馆</h1>
            <button v-if="filtered" class="plain-button" @click="clearFilters">重置</button>
            <button class="close-list" aria-label="关闭列表" @click="listOpen = false; hoveredId = null"><X/></button>
          </div>
          <p v-if="activeMeal && matchingPlaces.length" class="meal-summary">
            营业时间匹配 {{ activeMeal.scheduled.size }} 家<template v-if="matchingPlaces.length > activeMeal.scheduled.size"> · 按品类推荐 {{ matchingPlaces.length - activeMeal.scheduled.size }} 家</template>
          </p>
          <div ref="list" id="restaurant-list" class="dock-results" role="region" aria-label="餐馆列表">
            <div v-if="!matchingPlaces.length" class="empty-state" role="status">
              <Search/>{{ activeMeal && onlyScheduled ? '没有匹配该时段的营业记录' : '没有找到符合条件的餐馆' }}
              <button v-if="activeMeal && onlyScheduled" class="secondary-button" @click="onlyScheduled = false">加入按品类推荐的店</button>
              <button class="plain-button" @click="clearFilters"><RotateCcw/>重置筛选</button>
            </div>
            <article v-for="place in matchingPlaces" :data-place="place.id" :key="place.id" class="result">
              <button class="dock-place" @click="showRestaurant(place)" @mouseenter="hoveredId = place.id" @mouseleave="hoveredId = null" @focus="hoveredId = place.id" @blur="hoveredId = null">
                <span class="dish" :class="illustration(place)" aria-hidden="true"></span>
                <span class="place-copy">
                  <strong>{{ place.name }}</strong>
                  <span class="tags">
                    <span>{{ foodType(place) || cuisineLabel(place) }}</span>
                    <span v-if="activeMeal && !activeMeal.scheduled.has(place.id)" class="hours-unknown">时间待确认</span>
                    <span v-if="visited.has(place.id)" class="visited"><Check/>已打卡</span>
                  </span>
                  <small><MapPin/>{{ restaurantAddress(place) || '西湖区 · 见地图点位' }}</small>
                </span>
              </button>
              <button class="heart" :aria-label="(favorites.includes(place.id) ? '取消收藏' : '收藏') + place.name" :aria-pressed="favorites.includes(place.id)" @click="toggleFavorite(place.id, $event)"><Heart/></button>
            </article>
          </div>
        </section>
        <section v-if="selected" ref="sheet" class="restaurant-dock selection-sheet" aria-label="已选餐馆" :style="dragHeight === undefined ? {} : { height: dragHeight + 'px' }">
          <button class="detail-back handle" v-on="dragEvents" aria-label="关闭餐馆预览" @click="drag.click($event, true)"></button>
          <div class="dock-detail" :key="selected.id">
            <FoodPhoto v-if="selectedPhoto" :photo="selectedPhoto" :category="selected.category" />
            <span v-else class="dish" :class="illustration(selected)" role="img" aria-label="菜品示意图"></span>
            <div class="selection-copy">
              <h2 ref="cardHeading" tabindex="-1">{{ selected.name }}</h2>
              <p>{{ foodType(selected) || cuisineLabel(selected) }} · {{ selectedLocation }}</p>
              <small v-if="activeMeal && !activeMeal.scheduled.has(selected.id)" class="hours-unknown">营业时间待确认</small>
              <small v-if="latestVisit"><Check/>已打卡 {{ latestVisit.rating === null ? '' : latestVisit.rating.toFixed(1) + ' ★' }}</small>
            </div>
            <button class="heart" :aria-pressed="favorites.includes(selected.id)" aria-label="收藏餐馆" @click="toggleFavorite(selected.id, $event)"><Heart/></button>
            <a class="open-place" :href="placeHash(selected.id)" :aria-label="'查看详情 · ' + selected.name" title="查看详情" @click="openPlacePage($event, selected.id)"><ArrowRight/></a>
          </div>
        </section>
      </template>
    </main>
    <PlaceDetail v-if="routedPlace && mapData" :key="routedPlace.id" :place="routedPlace" :map-data="mapData" :visits="placeVisits"
      :loading-visits="loading" :favorited="favorites.includes(routedPlace.id)" :origin="activeTab"
      @back="leavePlace" @favorite="toggleFavorite(routedPlace.id, $event)" @record="recordRestaurant(routedPlace)" @open-entry="openEntry" />
    <main v-else-if="placeRoute !== null" class="place-layout">
      <button type="button" class="secondary-button place-back" @click="leavePlace">← {{ activeTab === 'journal' ? '返回我的足迹' : activeTab === 'saved' ? '返回我的收藏' : '返回地图' }}</button>
      <h1 ref="pageHeading" tabindex="-1">{{ mapError || (mapData ? '找不到这家餐馆' : '正在读取餐馆资料…') }}</h1>
      <button v-if="mapError" type="button" class="secondary-button" @click="loadMap">重试</button>
    </main>
    <main v-else-if="activeTab === 'saved'" class="journal-layout">
      <div class="journal-heading"><h1>我的收藏</h1><span>{{ favoritePlaces.length }} 家餐馆</span></div>
      <div v-if="!favoritePlaces.length" class="empty-state panel">
        <Heart/>点餐馆旁的爱心，把想去的店收在这里。
        <button class="secondary-button" @click="setTab('map')"><MapIcon/>去找店</button>
      </div>
      <div v-else class="saved-grid">
        <article v-for="place in favoritePlaces" :key="place.id" class="result panel">
          <a class="dock-place" :href="placeHash(place.id)" @click="openPlacePage($event, place.id)">
            <span class="dish" :class="illustration(place)" aria-hidden="true"></span>
            <span class="place-copy"><strong>{{ place.name }}</strong><span>{{ foodType(place) || cuisineLabel(place) }}</span><small><MapPin/>{{ restaurantAddress(place) || '西湖区' }}</small></span>
          </a>
          <button class="heart" aria-pressed="true" :aria-label="'取消收藏' + place.name" @click="toggleFavorite(place.id, $event)"><Heart/></button>
        </article>
      </div>
    </main>
    <main v-else-if="activeTab === 'journal'" class="journal-layout">
      <div class="journal-heading">
        <h1>我的足迹</h1>
        <button type="button" class="secondary-button" :disabled="!entries.length" @click="posterError = ''; modal = 'poster'"><Share2/>分享海报</button>
      </div>
      <div class="journal-grid">
        <section class="journal-stats" aria-label="打卡统计">
          <div class="journal-count"><strong>{{ entries.length }}</strong><span>次打卡</span></div>
          <h2>口味分布</h2>
          <div v-for="tag in tagCounts" :key="tag.category" class="journal-bar">
            <span>{{ tag.category }}</span><div><i :style="{ width: `${tag.count / entries.length * 100}%`, backgroundColor: categoryColors[tag.category] }"></i></div><strong>{{ tag.count }}</strong>
          </div>
          <p v-if="!tagCounts.length" class="empty-state">暂无统计</p>
        </section>
        <section class="journal-timeline" aria-labelledby="timeline-title">
          <h2 id="timeline-title">打卡时间线</h2>
          <div v-if="!sorted.length" class="empty-state"><Footprints/>在这里回顾每一餐，写下第一条打卡吧。<button class="secondary-button" @click="startEntry"><Plus/>记一笔</button></div>
          <button v-for="entry in sorted" :key="entry.id" type="button" class="timeline-row" @click="openEntry(entry)">
            <time :datetime="entry.createdAt">{{ dateLabel(entry.createdAt) }}</time>
            <FoodPhoto v-if="entry.samplePhoto || entry.photo" :sample="entry.samplePhoto" :photo="entry.photo" :category="entry.category" />
            <span v-else class="dish" :class="entryArt(entry, directory)" aria-hidden="true"></span>
            <span><strong>{{ entry.name }}</strong><small>{{ entry.category }} · {{ district(entry.position, entry.restaurantId) }}</small><span v-if="entry.note" class="timeline-note">{{ entry.note }}</span></span>
            <b v-if="entry.rating !== null" class="score"><Star/>{{ entry.rating.toFixed(1) }}</b>
          </button>
        </section>
      </div>
    </main>

    <CheckinSeal v-if="stamped" :created="stamped" :map-view="isMap" :destination="journalButton" @done="finishStamp" />
    <output v-if="status" class="toast" :class="{ announcing: stamped }" aria-live="polite">
      <span v-if="status === '已保存打卡'" class="visit-stamp" aria-hidden="true">迹</span>
      {{ status }} <button v-if="!stamped" type="button" aria-label="关闭通知" @click="status = ''"><X/></button>
    </output>

    <dialog ref="dialog" class="app-dialog" :aria-label="modal === 'form' ? '打卡表单' : modal === 'poster' ? '分享海报' : '打卡详情'" @cancel.prevent="closeDialog">
      <button type="button" class="close-dialog" aria-label="关闭窗口" :disabled="busy" @click="closeDialog"><X/></button>
      <form v-if="modal === 'form'" class="entry-form" @submit.prevent="submitEntry">
        <h2>{{ draft.id ? '编辑打卡' : '记一笔' }}</h2>
        <div class="position-line"><span><i class="key-dot"></i>{{ draft.position ? district(draft.position, draft.restaurantId) : '待选点' }}</span><button v-if="!draft.restaurantId" type="button" class="plain-button" @click="pickAgain">重选点位</button></div>
        <label class="field">店名<input v-model="draft.name" required maxlength="36" placeholder="填写餐厅名称"></label>
        <div class="form-row">
          <label class="field">口味标签<select v-model="draft.category"><option v-for="category in categories" :key="category">{{ category }}</option></select></label>
          <label class="field">评分<input v-model="draft.rating" type="number" min="0" max="5" step="0.1" placeholder="0–5"></label>
          <label class="field">人均（元）<input v-model="draft.price" type="number" min="0" max="99999" step="1" placeholder="选填"></label>
        </div>
        <div class="stars" role="group" aria-label="快捷评分"><button v-for="n in 5" :key="n" type="button" :aria-label="n + ' 星'" :aria-pressed="Number(draft.rating) >= n" @click="draft.rating = draft.rating === n ? '' : n"><Star/></button><small>{{ draft.rating === '' ? '点星星评分，也可输入小数' : Number(draft.rating).toFixed(1) + ' / 5' }}</small></div>
        <label class="field">吃了什么<textarea v-model="draft.note" rows="2" maxlength="400" placeholder="记下菜品或感受"></textarea></label>
        <div class="photo-field">
          <FoodPhoto v-if="draft.photo || draft.samplePhoto" :sample="draft.samplePhoto" :photo="draft.photo" :category="draft.category" />
          <label class="file-button"><Camera/>{{ processingPhoto ? '正在压缩…' : draft.photo || draft.samplePhoto ? '更换照片' : '添加照片' }}<input type="file" accept="image/*" :disabled="busy" @change="handlePhoto"></label>
          <button v-if="draft.photo || draft.samplePhoto" type="button" class="plain-button" @click="removePhoto">移除</button>
        </div>
        <fieldset class="simulation">
          <legend>模拟到店校验 · 300 米</legend>
          <div class="simulation-controls">
            <select v-model="scenario" aria-label="模拟定位情景" @change="draft.verification = undefined; draft.verificationSkipped = false">
              <option value="near">模拟位置 · 餐厅附近</option>
              <option value="edge">模拟位置 · 围栏边缘</option>
              <option value="far">模拟位置 · 离餐厅较远</option>
            </select>
            <button type="button" class="secondary-button" @click="checkLocation">开始校验</button>
          </div>
          <p v-if="draft.verification" class="verification" :class="draft.verification.status" aria-live="polite"><strong>{{ verificationLabel[draft.verification.status] }}</strong><span>约 {{ draft.verification.distance }} 米，精度 ±{{ draft.verification.accuracy }} 米</span></p>
        </fieldset>
        <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
        <button v-if="draft.id || draft.verification?.status !== 'outside'" type="submit" class="primary-button full-width" :disabled="busy || processingPhoto || !draft.name.trim()">{{ busy ? '正在保存…' : '保存打卡' }}</button>
        <button v-if="!draft.id && draft.verification?.status !== 'inside'" type="submit" value="skip" class="secondary-button" :disabled="busy || processingPhoto || !draft.name.trim()">跳过校验，直接记录</button>
      </form>

      <section v-else-if="modal === 'detail' && activeEntry" class="entry-detail">
        <FoodPhoto v-if="activeEntry.photo || activeEntry.samplePhoto" :sample="activeEntry.samplePhoto" :photo="activeEntry.photo" :category="activeEntry.category" />
        <div class="detail-content">
          <span class="eyebrow">{{ district(activeEntry.position, activeEntry.restaurantId) }} · {{ dateLabel(activeEntry.createdAt) }}</span>
          <span v-if="!activeEntry.photo && !activeEntry.samplePhoto" class="dish" :class="entryArt(activeEntry, directory)" aria-hidden="true"></span>
          <h2>{{ activeEntry.name }}</h2>
          <div class="detail-meta">
            <span class="entry-category" :style="{ '--category-color': categoryColors[activeEntry.category] }"><i></i>{{ activeEntry.category }}</span>
            <span v-if="activeEntry.rating !== null" class="detail-rating">★ {{ Number(activeEntry.rating).toFixed(1) }}</span>
            <span v-if="activeEntry.price !== null">人均 ¥{{ activeEntry.price }}</span>
          </div>
          <p v-if="activeEntry.note" class="detail-note">{{ activeEntry.note }}</p>
          <p class="verification" :class="activeEntry.verification?.status"><strong>模拟到店校验</strong><span>{{ activeEntry.verificationSkipped ? '已跳过校验' : activeEntry.verification ? verificationLabel[activeEntry.verification.status] : '未验证' }}</span></p>
          <p v-if="detailError" class="form-error" role="alert">{{ detailError }}</p>
          <div v-if="confirmingDelete" class="detail-actions delete-confirm"><span>删除这条打卡？</span><button type="button" class="plain-button" :disabled="busy" @click="confirmingDelete = false">取消</button><button class="primary-button" type="button" :disabled="busy" @click="removeEntry(activeEntry)">确认删除</button></div>
          <div v-else class="detail-actions"><button type="button" class="secondary-button" @click="editEntry(activeEntry)">编辑</button><button type="button" class="plain-button delete-button" @click="confirmingDelete = true">删除打卡</button></div>
        </div>
      </section>


      <section v-else-if="modal === 'poster'" class="poster-detail">
        <h2>分享海报</h2>
        <canvas ref="poster" class="poster-preview" aria-label="我的足迹海报预览"></canvas>
        <p v-if="posterError" class="form-error" role="alert">{{ posterError }}</p>
        <button type="button" class="primary-button full-width" :disabled="busy || !posterReady" @click="exportPoster">{{ busy ? '正在生成…' : '下载 PNG' }}</button>
      </section>
    </dialog>
  </div>
</template>
