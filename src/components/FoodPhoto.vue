<script setup lang="ts">
import { watchEffect, ref } from 'vue'
import { samplePhotoUrl, type SamplePhoto } from '../entries'

const props = defineProps<{ sample?: SamplePhoto; photo?: Blob; category: string }>()
const url = ref('')
watchEffect(onCleanup => {
  url.value = props.photo ? URL.createObjectURL(props.photo) : ''
  const activeUrl = url.value
  if (activeUrl) onCleanup(() => URL.revokeObjectURL(activeUrl))
})
</script>

<template>
  <div class="food-photo" :class="{ 'food-photo-empty': !url && !sample }" aria-hidden="true">
    <img v-if="url" :src="url" alt="" class="food-upload">
    <img v-else-if="sample" :src="samplePhotoUrl" alt="" class="food-sample" :class="`food-sample-${sample}`">
    <span v-else class="dish-glyph">{{ category.slice(0, 1) }}</span>
  </div>
</template>
