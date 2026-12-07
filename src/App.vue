<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from 'vue'
import FoodMap from './components/FoodMap.vue'
import FoodPhoto from './components/FoodPhoto.vue'
import {
  categories, categoryColors, compressPhoto, dateLabel, deleteEntry, district, loadEntries,
  saveEntry, simulateVerification, verificationLabel, withDiningDetails,
  type Category, type FoodEntry, type GeoPoint, type Position,
  type SamplePhoto, type Scenario, type Verification,
} from './entries'
import { downloadPoster } from './poster'
import { cuisineLabel, daytimeMeals, loadXihuData, restaurantAddress, servesAt, type Restaurant, type XihuData } from './xihu'

type Modal = 'form' | 'detail' | 'poster'
type Draft = {
  id?: string; restaurantId?: string; verificationSkipped?: boolean;
  name: string; category: Category; rating: number | ''; price: number | ''; note: string;
  position?: Position; samplePhoto?: SamplePhoto; photo?: Blob; verification?: Verification; createdAt?: string; hours?: string;
}
const entries = ref<FoodEntry[]>([])
const activeTab = ref<'map' | 'journal'>('map')
const dialog = ref<HTMLDialogElement>()
const modal = ref<Modal | null>(null)
const activeEntry = ref<FoodEntry | null>(null)
const picking = ref(false)
const resumeFormAfterPicking = ref(false)
const draft = reactive<Draft>({ name: '', category: '面食', rating: '', price: '', note: '' })
const scenario = ref<Scenario>('near')
const loading = ref(true)
const status = ref('')
const storageError = ref('')
const formError = ref('')
const detailError = ref('')
const posterError = ref('')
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
const dayHour = ref<number | null>(null)
const now = ref(new Date())
const listLimit = ref(36)
const directory = computed(() => [...(mapData.value?.restaurants ?? [])].sort((a, b) => {
  const distance = ({ lng, lat }: GeoPoint) => Math.hypot((lng - 120.126) * 0.86, lat - 30.261)
  return distance(a.position) - distance(b.position)
}))
const matchingPlaces = computed(() => {
  const term = query.value.trim().normalize('NFKC').toLowerCase()
  return directory.value.filter(place =>
    (dayHour.value === null || servesAt(place, dayHour.value, now.value)) &&
    (!term || `${place.name} ${cuisineLabel(place)} ${restaurantAddress(place)}`.normalize('NFKC').toLowerCase().includes(term)))
})
const selected = shallowRef<Restaurant | null>(null)
const hoveredId = ref<string | null>(null)
const foodMap = ref<InstanceType<typeof FoodMap>>()
const cardHeading = ref<HTMLElement>()
let returnFocus: HTMLElement | null = null
let clockTimer: number
const latestVisit = computed(() => selected.value && sorted.value.find(entry => entry.restaurantId === selected.value!.id))
const selectedAddress = computed(() => selected.value ? restaurantAddress(selected.value) : '')

watch([query, dayHour], () => {
  listLimit.value = 36
  hoveredId.value = null
  if (selected.value && !matchingPlaces.value.includes(selected.value)) selected.value = null
})

async function showRestaurant(place: Restaurant) {
  if (picking.value) {
    choosePoint(place.position)
    return
  }
  selected.value = place
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  foodMap.value?.centerRestaurant(place.position)
  await nextTick()
  cardHeading.value?.focus({ preventScroll: true })
}

function closeRestaurant() {
  selected.value = null
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true })
}

function recordRestaurant(place: Restaurant) {
  freshDraft()
  Object.assign(draft, { restaurantId: place.id, name: place.name, category: place.category, hours: place.hours, position: { ...place.position } })
  modal.value = 'form'
}

async function loadMap() {
  mapError.value = ''
  try { mapData.value = await loadXihuData() }
  catch { mapError.value = '西湖区地图数据读取失败。' }
}

onUnmounted(() => window.clearInterval(clockTimer))

onMounted(async () => {
  void loadMap()
  clockTimer = window.setInterval(() => { now.value = new Date() }, 60_000)
  try { entries.value = await loadEntries() }
  catch { storageError.value = '暂时无法读取本地记录，请检查浏览器的站点存储设置。' }
  finally { loading.value = false }
})

watch(modal, async value => {
  await nextTick()
  if (value && !dialog.value?.open) dialog.value?.showModal()
  if (!value && dialog.value?.open) dialog.value.close()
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

function setTab(tab: 'map' | 'journal') {
  if (picking.value) cancelPick()
  selected.value = null
  hoveredId.value = null
  activeTab.value = tab
}

function startEntry() {
  freshDraft()
  status.value = ''
  selected.value = null
  resumeFormAfterPicking.value = false
  activeTab.value = 'map'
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
  resumeFormAfterPicking.value = true
  activeTab.value = 'map'
  selected.value = null
  modal.value = null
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
  try { await downloadPoster(sorted.value) }
  catch { posterError.value = '图片生成失败，请重试。' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="workspace" @keydown.esc="!modal && (picking ? cancelPick() : closeRestaurant())">
    <header class="app-header">
      <button type="button" class="brand" aria-label="食迹首页" @click="setTab('map')">
        <span class="brand-mark"><i class="pin-shape"></i></span>
        <span class="brand-name">食迹</span>
      </button>
      <nav class="app-nav" aria-label="页面导航">
        <button type="button" :aria-current="activeTab === 'map' ? 'page' : undefined" @click="setTab('map')">美食地图</button>
        <button type="button" :aria-current="activeTab === 'journal' ? 'page' : undefined" @click="setTab('journal')">我的足迹</button>
      </nav>
      <button type="button" class="primary-button header-add" :disabled="loading || !mapData || picking" @click="startEntry"><span aria-hidden="true">＋</span> 记一笔</button>
    </header>

    <p v-if="storageError" class="form-error" role="alert">{{ storageError }}</p>
    <main v-if="activeTab === 'map'" class="map-layout">
      <aside class="map-sidebar" aria-label="餐馆列表">
        <section class="sidebar-heading">
          <div class="eyebrow">浙江省 · 杭州市</div>
          <h1>西湖食迹</h1>
          <p class="sidebar-totals">点数字放大，点餐馆查看详情。</p>
          <label class="restaurant-search">
            <span class="search-icon" aria-hidden="true"></span>
            <input v-model="query" type="search" aria-label="搜索餐馆或街道" placeholder="搜索餐馆或街道">
          </label>
        </section>
        <section class="list-section" aria-labelledby="list-title">
          <div class="list-header"><h2 id="list-title">餐馆</h2><span v-if="mapData" aria-live="polite">{{ matchingPlaces.length }} 家</span></div>
          <p v-if="mapData && !matchingPlaces.length" class="empty-state">没有符合条件的餐馆。</p>
          <div class="entry-list">
            <button v-for="place in matchingPlaces.slice(0, listLimit)" :key="place.id" type="button" class="entry-card recommendation-row"
              :aria-pressed="selected?.id === place.id" @mouseenter="hoveredId = place.id" @mouseleave="hoveredId = null"
              @focus="hoveredId = place.id" @blur="hoveredId = null" @click="showRestaurant(place)">
              <span class="category-swatch" :style="{ '--category-color': categoryColors[place.category] }" aria-hidden="true"><i></i></span>
              <span class="entry-copy">
                <strong>{{ place.name }}</strong>
                <small>{{ cuisineLabel(place) }}<template v-if="restaurantAddress(place)"> · {{ restaurantAddress(place) }}</template></small>
              </span>
            </button>
          </div>
          <button v-if="matchingPlaces.length > listLimit" class="secondary-button full-width more-restaurants" type="button" @click="listLimit += 36">加载更多餐馆</button>
        </section>
      </aside>
      <div class="map-column">
        <div class="map-toolbar">
          <div class="filters meal-filters" role="group" aria-label="按营业时段筛选餐馆">
            <button type="button" class="filter-chip" :aria-pressed="dayHour === null" @click="dayHour = null">全部餐馆</button>
            <button v-for="item in daytimeMeals" :key="item.hour" type="button" class="filter-chip"
              :title="`按已收录的营业时间筛选 ${String(item.hour).padStart(2, '0')}:00`"
              :aria-pressed="dayHour === item.hour" @click="dayHour = item.hour">{{ item.label }}</button>
          </div>
          <p v-if="dayHour !== null" class="hours-caption">按已收录的 {{ String(dayHour).padStart(2, '0') }}:00 营业时间筛选</p>
        </div>
        <div class="map-frame">
          <FoodMap v-if="mapData" ref="foodMap" :data="mapData" :places="matchingPlaces" :selected-id="selected?.id ?? null" :hovered-id="hoveredId"
            :picking="picking" @open="showRestaurant" @pick="choosePoint" @cancel="cancelPick" />
          <div v-else class="map-stage map-stage-placeholder">
            <div class="map-loading" role="status">
              {{ mapError || '正在打开西湖区地图…' }}
              <button v-if="mapError" class="secondary-button" type="button" @click="loadMap">重试</button>
            </div>
          </div>
          <p v-if="mapData && !matchingPlaces.length" class="empty-recommendations" role="status">{{ dayHour === null ? '地图上没有匹配的餐馆' : '这个时段没有匹配的营业记录' }}</p>
          <section v-if="selected" class="restaurant-card" aria-labelledby="restaurant-name">
            <button type="button" class="close-dialog" aria-label="关闭餐厅详情" @click="closeRestaurant">×</button>
            <div class="restaurant-intro">
              <span class="eyebrow">西湖区 · {{ cuisineLabel(selected) }}</span>
              <h2 id="restaurant-name" ref="cardHeading" tabindex="-1">{{ selected.name }}</h2>
              <span v-if="latestVisit" class="visit-badge">已打卡<span v-if="latestVisit.rating !== null"> · {{ latestVisit.rating.toFixed(1) }}★</span></span>
            </div>
            <dl>
              <dt>位置</dt><dd>{{ selectedAddress || '西湖区 · 见地图点位' }}</dd>
              <dt>营业时间</dt><dd>{{ selected.hours || '地图资料未收录' }}</dd>
            </dl>
            <a class="restaurant-source" :href="`https://www.openstreetmap.org/${selected.id}`" target="_blank" rel="noopener noreferrer">查看 OpenStreetMap 资料 ↗</a>
            <button type="button" class="primary-button full-width" :disabled="loading" @click="recordRestaurant(selected)">在这家店打卡</button>
          </section>
        </div>
      </div>
    </main>

    <main v-else class="journal-layout">
      <div class="journal-heading">
        <div><div class="eyebrow">食迹</div><h1>我的足迹<span class="headline-dot">.</span></h1></div>
        <button type="button" class="secondary-button" :disabled="!entries.length" @click="posterError = ''; modal = 'poster'">分享海报</button>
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
          <p v-if="!sorted.length" class="empty-state">暂无打卡记录</p>
          <button v-for="entry in sorted" :key="entry.id" type="button" class="timeline-row" @click="openEntry(entry)">
            <time :datetime="entry.createdAt">{{ dateLabel(entry.createdAt) }}</time>
            <FoodPhoto :sample="entry.samplePhoto" :photo="entry.photo" :category="entry.category" />
            <span><strong>{{ entry.name }}</strong><small>{{ entry.category }} · {{ district(entry.position, entry.restaurantId) }}</small></span>
          </button>
        </section>
      </div>
    </main>

    <output v-if="status" class="toast" aria-live="polite">{{ status }} <button type="button" aria-label="关闭通知" @click="status = ''">×</button></output>

    <dialog ref="dialog" class="app-dialog" :aria-label="modal === 'form' ? '打卡表单' : modal === 'poster' ? '分享海报' : '打卡详情'" @cancel.prevent="closeDialog">
      <button type="button" class="close-dialog" aria-label="关闭窗口" :disabled="busy" @click="closeDialog">×</button>
      <form v-if="modal === 'form'" class="entry-form" @submit.prevent="submitEntry">
        <h2>{{ draft.id ? '编辑打卡' : '记一笔' }}</h2>
        <div class="position-line"><span><i class="key-dot"></i>{{ draft.position ? district(draft.position, draft.restaurantId) : '待选点' }}</span><button v-if="!draft.restaurantId" type="button" class="plain-button" @click="pickAgain">重选点位</button></div>
        <label class="field">店名<input v-model="draft.name" required maxlength="36" placeholder="填写餐厅名称"></label>
        <div class="form-row">
          <label class="field">口味标签<select v-model="draft.category"><option v-for="category in categories" :key="category">{{ category }}</option></select></label>
          <label class="field">评分<input v-model="draft.rating" type="number" min="0" max="5" step="0.1" placeholder="0–5"></label>
          <label class="field">人均（元）<input v-model="draft.price" type="number" min="0" max="99999" step="1" placeholder="选填"></label>
        </div>
        <label class="field">吃了什么<textarea v-model="draft.note" rows="2" maxlength="400" placeholder="记下菜品或感受"></textarea></label>
        <div class="photo-field">
          <FoodPhoto v-if="draft.photo || draft.samplePhoto" :sample="draft.samplePhoto" :photo="draft.photo" :category="draft.category" />
          <label class="file-button">{{ processingPhoto ? '正在压缩…' : draft.photo || draft.samplePhoto ? '更换照片' : '＋ 添加照片' }}<input type="file" accept="image/*" :disabled="busy" @change="handlePhoto"></label>
          <button v-if="draft.photo || draft.samplePhoto" type="button" class="plain-button" @click="removePhoto">移除</button>
        </div>
        <fieldset class="simulation">
          <legend>300 米到店校验</legend>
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
        <button v-if="!draft.id && draft.verification?.status !== 'inside'" type="submit" value="skip" class="secondary-button" :disabled="busy || processingPhoto || !draft.name.trim()">仍要记录（跳过校验）</button>
      </form>

      <section v-else-if="modal === 'detail' && activeEntry" class="entry-detail">
        <FoodPhoto v-if="activeEntry.photo || activeEntry.samplePhoto" :sample="activeEntry.samplePhoto" :photo="activeEntry.photo" :category="activeEntry.category" />
        <div class="detail-content">
          <span class="eyebrow">{{ district(activeEntry.position, activeEntry.restaurantId) }} · {{ dateLabel(activeEntry.createdAt) }}</span>
          <h2>{{ activeEntry.name }}</h2>
          <div class="detail-meta">
            <span class="entry-category" :style="{ '--category-color': categoryColors[activeEntry.category] }"><i></i>{{ activeEntry.category }}</span>
            <span v-if="activeEntry.rating !== null" class="detail-rating">★ {{ Number(activeEntry.rating).toFixed(1) }}</span>
            <span v-if="activeEntry.price !== null">人均 ¥{{ activeEntry.price }}</span>
          </div>
          <p v-if="activeEntry.note" class="detail-note">{{ activeEntry.note }}</p>
          <p class="verification" :class="activeEntry.verification?.status"><strong>模拟到店校验</strong><span>{{ activeEntry.verificationSkipped ? '圈外记录 · 跳过校验' : activeEntry.verification ? verificationLabel[activeEntry.verification.status] : '未验证' }}</span></p>
          <p v-if="detailError" class="form-error" role="alert">{{ detailError }}</p>
          <div v-if="confirmingDelete" class="detail-actions delete-confirm"><span>删除这条打卡？</span><button type="button" class="plain-button" :disabled="busy" @click="confirmingDelete = false">取消</button><button class="primary-button" type="button" :disabled="busy" @click="removeEntry(activeEntry)">确认删除</button></div>
          <div v-else class="detail-actions"><button type="button" class="secondary-button" @click="editEntry(activeEntry)">编辑</button><button type="button" class="plain-button delete-button" @click="confirmingDelete = true">删除打卡</button></div>
        </div>
      </section>


      <section v-else-if="modal === 'poster'" class="poster-detail">
        <h2>分享海报</h2>
        <div class="poster-preview">
          <div class="eyebrow">食迹</div><h3>我的美食足迹</h3><p>{{ entries.length }} 次打卡 · {{ tagCounts.length }} 种口味</p>
          <div><FoodPhoto v-for="entry in sorted.slice(0, 4)" :key="entry.id" :sample="entry.samplePhoto" :photo="entry.photo" :category="entry.category" /></div>
        </div>
        <p v-if="posterError" class="form-error" role="alert">{{ posterError }}</p>
        <button type="button" class="primary-button full-width" :disabled="busy" @click="exportPoster">{{ busy ? '正在生成…' : '下载 PNG' }}</button>
      </section>
    </dialog>
  </div>
</template>
