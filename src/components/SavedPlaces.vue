<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowUpRight, Check, Heart, Map as MapIcon, MapPin } from '@lucide/vue'
import { placeHash } from '../placeLinks'
import { cuisineLabel, foodType, illustration, restaurantAddress, type Restaurant } from '../xihu'
import { dateLabel, type FoodEntry } from '../entries'
import PlaceName from './PlaceName.vue'
import FoodPhoto from './FoodPhoto.vue'
import FoodStamp from './FoodStamp.vue'

const props = defineProps<{ places: Restaurant[]; entries: FoodEntry[]; loading: boolean; error: string }>()
const emit = defineEmits<{
  explore: []
  open: [event: MouseEvent, id: string]
  remove: [id: string, event: MouseEvent]
}>()

const filters = ['全部', '想去', '已打卡'] as const
const filter = ref<typeof filters[number]>('全部')
const saved = computed(() => {
  // Entries arrive newest first. Match by OSM id, not by chain name.
  const visits = new Map<string, FoodEntry>()
  const photos = new Map<string, Blob>()
  for (const entry of props.entries) {
    if (!entry.restaurantId) continue
    if (!visits.has(entry.restaurantId)) visits.set(entry.restaurantId, entry)
    if (entry.photo && !photos.has(entry.restaurantId)) photos.set(entry.restaurantId, entry.photo)
  }
  return props.places.map(place => ({ place, visit: visits.get(place.id), photo: photos.get(place.id) }))
})
const groups = computed(() => ({
  全部: saved.value,
  想去: saved.value.filter(item => !item.visit),
  已打卡: saved.value.filter(item => item.visit),
}))
</script>

<template>
  <main class="journal-layout saved-page" aria-labelledby="saved-title">
    <header class="journal-heading">
      <h1 id="saved-title">我的收藏</h1>
      <button v-if="places.length" class="tonal-action" @click="emit('explore')"><MapIcon/>去地图找店</button>
    </header>
    <p v-if="error || loading" class="empty-state" role="status">{{ error || '正在读取收藏…' }}</p>
    <section v-else-if="!places.length" class="library-empty">
      <FoodStamp kind="saved"/>
      <h2>下一家想去哪儿？</h2>
      <p>点一下餐馆旁的爱心，就能在这里找到它。</p>
      <button class="primary-button" @click="emit('explore')"><MapIcon/>去地图找店</button>
    </section>
    <template v-else>
      <div class="saved-filters" role="group" aria-label="按打卡状态筛选收藏">
        <button v-for="option in filters" :key="option" :aria-pressed="filter === option" @click="filter = option">
          {{ option }} <b>{{ groups[option].length }}</b>
        </button>
      </div>
      <div v-if="!groups[filter].length" class="filtered-empty">
        <Heart/>
        <h2>{{ filter === '已打卡' ? '收藏的店还没去过' : '收藏的店都打过卡了' }}</h2>
        <button class="tonal-action" @click="filter = '全部'">查看全部收藏</button>
      </div>
      <TransitionGroup v-else tag="div" name="saved" class="saved-grid">
        <article v-for="{ place, photo, visit } in groups[filter]" :key="place.id" class="saved-item">
          <a :href="placeHash(place.id)" class="saved-link" @click="emit('open', $event, place.id)">
            <FoodPhoto v-if="photo" :photo="photo" :category="place.category"/>
            <span v-else class="dish" :class="illustration(place)" aria-hidden="true"></span>
            <div class="saved-copy">
              <span class="saved-kind">{{ foodType(place) || cuisineLabel(place) }}</span>
              <h2><PlaceName :name="place.name"/></h2>
              <p><MapPin/>{{ restaurantAddress(place) || '杭州 · 西湖区' }}</p>
              <span v-if="visit" class="visit-label"><Check/>{{ dateLabel(visit.createdAt) }} 打过卡</span>
            </div>
            <ArrowUpRight class="link-arrow"/>
          </a>
          <button class="heart" aria-pressed="true" :aria-label="'取消收藏' + place.name" @click="emit('remove', place.id, $event)"><Heart/></button>
        </article>
      </TransitionGroup>
    </template>
  </main>
</template>
