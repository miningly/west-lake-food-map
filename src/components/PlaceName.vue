<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ name: string }>()
// Keep a trailing branch designation together when it fits on the next line.
const parts = computed(() => props.name.match(/^(.+?)([（(][^()（）]+[)）])$/))
</script>

<template>
  <template v-if="parts">{{ parts[1] }}<span class="branch-name">{{ parts[2] }}</span></template>
  <template v-else>{{ name }}</template>
</template>
