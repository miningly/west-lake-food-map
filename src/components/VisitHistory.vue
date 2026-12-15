<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight, Star } from '@lucide/vue'
import { district, type FoodEntry } from '../entries'
import { entryArt } from '../poster'
import type { Restaurant } from '../xihu'
import PlaceName from './PlaceName.vue'
import FoodPhoto from './FoodPhoto.vue'

const props = defineProps<{ entries: FoodEntry[]; places: Restaurant[]; singlePlace?: boolean }>()
defineEmits<{ open: [entry: FoodEntry, row: HTMLButtonElement] }>()

const local = { timeZone: 'Asia/Shanghai' }
const month = new Intl.DateTimeFormat('zh-CN', { ...local, month: 'long', year: 'numeric' })
const day = new Intl.DateTimeFormat('zh-CN', { ...local, day: '2-digit' })
const weekday = new Intl.DateTimeFormat('zh-CN', { ...local, weekday: 'short' })
const time = new Intl.DateTimeFormat('zh-CN', { ...local, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const months = computed(() => {
  const groups = new Map<string, FoodEntry[]>()
  for (const entry of props.entries) {
    const key = month.format(new Date(entry.createdAt))
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(entry)
  }
  return groups
})
</script>

<template>
  <div class="visit-history">
    <section v-for="[label, visits] in months" :key="label" class="history-month">
      <h3>{{ label }}</h3>
      <button v-for="entry in visits" :key="entry.id" type="button" class="timeline-row"
        :class="{ 'place-visit-row': singlePlace }" @click="$emit('open', entry, $event.currentTarget as HTMLButtonElement)">
        <time :datetime="entry.createdAt">
          <strong>{{ day.format(new Date(entry.createdAt)).replace('日', '') }}</strong>
          {{ weekday.format(new Date(entry.createdAt)) }}
        </time>
        <FoodPhoto v-if="entry.samplePhoto || entry.photo" :sample="entry.samplePhoto" :photo="entry.photo" :category="entry.category"/>
        <span v-else class="dish" :class="entryArt(entry, places)" aria-hidden="true"></span>
        <span class="visit-copy">
          <strong v-if="singlePlace">{{ entry.category }} · {{ time.format(new Date(entry.createdAt)) }}</strong>
          <strong v-else><PlaceName :name="entry.name"/></strong>
          <span v-if="!singlePlace || entry.price !== null" class="visit-meta">
            <template v-if="!singlePlace">{{ entry.category }} · {{ district(entry.position, entry.restaurantId) }}</template>
            <template v-if="entry.price !== null">{{ singlePlace ? '' : ' · ' }}<span class="price">人均 ¥{{ entry.price }}</span></template>
          </span>
          <span v-if="entry.note" class="timeline-note">{{ entry.note }}</span>
        </span>
        <span v-if="entry.rating !== null" class="score" :aria-label="'评分 ' + entry.rating"><Star/>{{ entry.rating.toFixed(1) }}</span>
        <ChevronRight class="visit-arrow"/>
      </button>
    </section>
  </div>
</template>
