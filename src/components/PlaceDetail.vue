<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { ChevronLeft, NotebookPen, Heart, Navigation, Share2, ChevronRight } from '@lucide/vue'
import FoodMap from './FoodMap.vue'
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
const visitDate = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'Asia/Shanghai',
})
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
    <button type="button" class="secondary-button place-back" @click="emit('back')"><ChevronLeft/> {{ origin === 'journal' ? '返回我的足迹' : origin === 'saved' ? '返回我的收藏' : '返回地图' }}</button>
    <div class="place-overview">
      <section class="place-info" aria-label="餐馆信息">
        <div class="restaurant-intro">
          <span class="dish" :class="illustration(place)" aria-hidden="true"></span>
          <div><p class="place-category">{{ foodType(place) || cuisineLabel(place) }}</p>
            <h1 id="place-title" ref="heading" tabindex="-1">{{ place.name }}</h1>
          </div>
        </div>
        <dl class="place-metadata">
          <dt>地址</dt><dd>{{ address || '地址未收录 · 见地图点位' }}</dd>
          <dt>营业时间</dt><dd>{{ restaurantHours(place.hours) }}</dd>
          <dt>数据来源</dt><dd><a :href="sourceUrl" target="_blank" rel="noopener noreferrer">OpenStreetMap ↗</a></dd>
        </dl>
        <div class="place-actions" role="group" aria-label="餐馆操作">
          <button type="button" class="primary-button" :disabled="loadingVisits" @click="emit('record')"><NotebookPen/>去打卡</button>
          <button type="button" class="secondary-button" :aria-pressed="favorited" @click="emit('favorite', $event)"><Heart/>{{ favorited ? '已收藏' : '收藏' }}</button>
          <a class="secondary-button" :href="navigation" target="_blank" rel="noopener noreferrer"><Navigation/>高德导航</a>
          <button type="button" class="secondary-button" @click="sharePlace"><Share2/>分享</button>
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
      <div class="place-visits-heading">
        <h2 id="place-visits-title">我的到访记录</h2>
        <p v-if="visits.length">{{ visits.length }} 次到访<span v-if="average"> · 我的平均评分 {{ average }} / 5</span></p>
      </div>
      <p v-if="loadingVisits" class="empty-state" role="status">正在读取本地到访记录…</p>
      <p v-else-if="!visits.length" class="empty-state">还没有这家餐馆的打卡记录。</p>
      <ul v-else class="place-visit-list">
        <li v-for="entry in visits" :key="entry.id">
          <button type="button" class="place-visit-row" @click="emit('openEntry', entry)">
            <FoodPhoto v-if="entry.photo || entry.samplePhoto" :photo="entry.photo" :sample="entry.samplePhoto" :category="entry.category" />
            <span v-else class="dish" :class="illustration(place)" aria-hidden="true"></span>
            <span class="place-visit-copy">
              <time :datetime="entry.createdAt">{{ visitDate.format(new Date(entry.createdAt)) }}</time>
              <span v-if="entry.note" class="place-visit-note">{{ entry.note }}</span>
              <small>{{ entry.rating === null ? '未评分' : `我的评分 ${entry.rating.toFixed(1)} / 5` }}</small>
            </span>
            <ChevronRight/>
          </button>
        </li>
      </ul>
    </section>
  </main>
</template>
