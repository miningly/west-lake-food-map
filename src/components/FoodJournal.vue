<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { NotebookPen, Share2, X } from '@lucide/vue'
import { categories, type Category, type FoodEntry } from '../entries'
import { hangzhouDate } from '../meals'
import type { Restaurant } from '../xihu'
import FoodStamp from './FoodStamp.vue'
import VisitHistory from './VisitHistory.vue'

const props = defineProps<{ entries: FoodEntry[]; places: Restaurant[]; loading: boolean }>()
defineEmits<{ start: []; poster: []; open: [entry: FoodEntry, row: HTMLButtonElement] }>()

const colors: Record<Category, string> = {
  面食: '#E94316', 咖啡: '#935933', 烧烤: '#D78700', 甜品: '#BB4482', 家常菜: '#248367', 其他: '#7655BC',
}
const selected = ref<Category | null>(null)
const days = computed(() => new Set(props.entries.map(item => hangzhouDate(new Date(item.createdAt)))).size)
const counts = computed(() => categories.map(category => ({
  category, count: props.entries.filter(entry => entry.category === category).length,
})).filter(tag => tag.count).sort((a, b) => b.count - a.count))
const shown = computed(() => selected.value ? props.entries.filter(entry => entry.category === selected.value) : props.entries)
watch(counts, tags => {
  if (!tags.some(tag => tag.category === selected.value)) selected.value = null
})
</script>

<template>
  <main class="journal-layout journal-page" aria-labelledby="journal-title">
    <header class="journal-heading">
      <h1 id="journal-title">我的足迹</h1>
      <button v-if="entries.length" class="tonal-action" @click="$emit('poster')"><Share2/>分享海报</button>
    </header>
    <p v-if="loading" class="empty-state" role="status">正在读取打卡记录…</p>
    <section v-else-if="!entries.length" class="library-empty">
      <FoodStamp kind="journal"/>
      <h2>记下第一餐</h2>
      <p>给吃过的店打个分，留下一张照片或一句话。</p>
      <button class="primary-button" @click="$emit('start')"><NotebookPen/>去打卡</button>
    </section>
    <div v-else class="journal-grid">
      <aside class="journal-stats" aria-label="打卡统计">
        <div class="journal-count">
          <div>
            <h2>累计打卡</h2>
            <p><strong>{{ entries.length }}</strong> 次</p>
            <span>共记录了 {{ days }} 天</span>
          </div>
          <FoodStamp kind="journal"/>
        </div>
        <div class="taste-chart">
          <h2>口味分布</h2>
          <div class="taste-strip" aria-hidden="true">
            <i v-for="tag in counts" :key="tag.category" :style="{flex: tag.count, backgroundColor: colors[tag.category]}"
              :class="{ muted: selected && tag.category !== selected }"></i>
          </div>
          <div class="taste-legend" role="group" aria-label="按口味筛选打卡">
            <button v-for="tag in counts" :key="tag.category" :aria-pressed="tag.category === selected"
              @click="selected = tag.category === selected ? null : tag.category">
              <i :style="{backgroundColor: colors[tag.category]}"></i>{{ tag.category }}<b>{{ tag.count }}</b>
            </button>
          </div>
        </div>
      </aside>
      <section class="journal-timeline" aria-labelledby="timeline-title">
        <div class="visits-heading">
          <h2 id="timeline-title">打卡记录</h2>
          <button v-if="selected" class="filter-reset" @click="selected = null" aria-label="清除口味筛选">{{ selected }} · {{ shown.length }} 次<X/></button>
        </div>
        <VisitHistory :key="selected || 'all'" :entries="shown" :places="places" @open="(entry, row) => $emit('open', entry, row)"/>
      </section>
    </div>
  </main>
</template>
