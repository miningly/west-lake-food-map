<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { ChevronLeft, NotebookPen, Heart, Navigation, Share2, MapPin, Clock3, Star, ArrowUpRight } from '@lucide/vue'
import VisitHistory from './VisitHistory.vue'
import FoodMap from './FoodMap.vue'
import PlaceName from './PlaceName.vue'
import FoodPhoto from './FoodPhoto.vue'
import type { FoodEntry } from '../entries'
import { placeNavigation, placeSource } from '../placeLinks'
import { cuisineLabel, foodType, illustration, restaurantAddress, restaurantHours, type Restaurant, type XihuData } from '../xihu'

const props = defineProps<{
  place: Restaurant
  mapData: XihuData
  visits: FoodEntry[]
  loadingVisits: boolean
  favorited: boolean
  origin: 'map' | 'journal' | 'saved'
}>()
const emit = defineEmits<{
  back: []
  favorite: [event: MouseEvent]
  record: []
  openEntry: [entry: FoodEntry]
}>()

const heading = ref<HTMLElement>()
const shareField = ref<HTMLTextAreaElement>()
const showShareText = ref(false)
const shareStatus = ref('')
const address = computed(() => restaurantAddress(props.place))
const sourceUrl = computed(() => placeSource(props.place.id))
const navigation = computed(() => placeNavigation(props.place.position, props.place.name))
const average = computed(() => {
  const ratings = props.visits.flatMap(entry => entry.rating === null ? [] : [entry.rating])
  return ratings.length ? (ratings.reduce((total, rating) => total + rating, 0) / ratings.length).toFixed(1) : ''
})
const cover = computed(() => props.visits.find(visit => visit.photo)?.photo)
const onlinePage = /^(http:|https:)$/.test(location.protocol) && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
const shareUrl = onlinePage ? location.href : sourceUrl.value
const shareText = computed(() => [props.place.name, address.value, shareUrl].filter(Boolean).join('\n'))

onMounted(() => heading.value?.focus({ preventScroll: true }))

async function sharePlace() {
  showShareText.value = false
  shareStatus.value = ''
  if (navigator.share) {
    try {
      await navigator.share({ title: props.place.name, text: address.value || props.place.name, url: shareUrl })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(onlinePage ? shareUrl : shareText.value)
    shareStatus.value = onlinePage ? '已复制餐馆链接' : '已复制餐馆信息和地图链接'
  } catch {
    showShareText.value = true
    await nextTick()
    shareField.value?.focus()
    shareField.value?.select()
  }
}
</script>

<template>
  <main class="place-layout" aria-labelledby="place-title">
    <div class="place-toolbar">
      <button type="button" class="place-back" @click="emit('back')"><ChevronLeft/>{{ origin === 'journal' ? '返回足迹' : origin === 'saved' ? '返回收藏' : '返回地图' }}</button>
      <button type="button" class="place-favorite" :aria-pressed="favorited" :aria-label="favorited ? '取消收藏' : '收藏餐馆'" @click="emit('favorite', $event)">
        <Heart/><span>{{ favorited ? '已收藏' : '收藏' }}</span>
      </button>
      <button type="button" aria-label="分享餐馆" @click="sharePlace"><Share2/><span>分享</span></button>
    </div>
    <div class="place-overview">
      <section class="place-info" aria-label="餐馆信息">
        <div class="restaurant-intro">
          <FoodPhoto v-if="cover" :photo="cover" :category="place.category"/>
          <span v-else class="dish" :class="illustration(place)" aria-hidden="true"></span>
          <div>
            <p class="place-category">{{ foodType(place) || cuisineLabel(place) }}</p>
            <h1 id="place-title" ref="heading" tabindex="-1"><PlaceName :name="place.name"/></h1>
          </div>
        </div>
        <div class="place-metadata">
          <a :href="sourceUrl" target="_blank" rel="noopener noreferrer" title="在 OpenStreetMap 中查看">
            <MapPin/><span>{{ address || '地址未收录，查看地图点位' }}</span><ArrowUpRight/>
          </a>
          <p><Clock3/><span>{{ restaurantHours(place.hours) }}</span></p>
        </div>
        <div class="place-actions" role="group" aria-label="餐馆操作">
          <button type="button" class="primary-button" :disabled="loadingVisits" @click="emit('record')"><NotebookPen/>去打卡</button>
          <a class="tonal-action" :href="navigation" target="_blank" rel="noopener noreferrer"><Navigation/>高德导航</a>
        </div>
        <p v-if="shareStatus" class="place-share-status" role="status">{{ shareStatus }}</p>
        <label v-if="showShareText" class="field place-share-text">复制餐馆信息
          <textarea ref="shareField" readonly :value="shareText" rows="3"></textarea>
        </label>
      </section>
      <section class="place-map" aria-label="附近街道">
        <FoodMap :data="mapData" :preview-place="place" />
      </section>
    </div>

    <section class="place-visits" aria-labelledby="place-visits-title">
      <div class="visits-heading">
        <h2 id="place-visits-title">我的到访记录</h2>
        <span v-if="visits.length" class="visit-total">{{ visits.length }} 次</span>
        <span v-if="average" class="average"><Star/>平均 {{ average }} 分</span>
      </div>
      <p v-if="loadingVisits" class="empty-state" role="status">正在读取本地到访记录…</p>
      <div v-else-if="!visits.length" class="visits-empty">
        <span><NotebookPen/></span>
        <p>还没在这里打过卡<small>打卡后，照片、评分和感受都会留在这里。</small></p>
      </div>
      <VisitHistory v-else :entries="visits" :places="[place]" single-place @open="emit('openEntry', $event)"/>
    </section>
  </main>
</template>
