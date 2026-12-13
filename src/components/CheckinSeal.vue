<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { reduceMotion } from '../motion'

const props = defineProps<{ created: string; destination?: HTMLElement; mapView: boolean }>()
const emit = defineEmits<{ done: [] }>()
const seal = ref<HTMLElement>()
const date = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', day: '2-digit', month: '2-digit', year: 'numeric',
}).format(new Date(props.created)).replaceAll('-', '.')
let flight: Animation | undefined
function stop() {
  flight?.cancel()
  emit('done')
}
onMounted(() => {
  if (!seal.value || reduceMotion.matches) return stop()
  const target = props.destination?.getBoundingClientRect()
  const page = document.querySelector('.map-layout')
  const dock = page?.querySelector('.restaurant-dock')?.getBoundingClientRect()
  const phone = innerWidth <= 760
  const left = !phone && props.mapView && dock ? Math.max(0, dock.right) : 0
  const bottom = phone && props.mapView && dock ? dock.top : innerHeight
  const x = (innerWidth + left) / 2
  const y = Math.max(130, (bottom + 68) / 2)
  seal.value.style.left = x + 'px'
  seal.value.style.top = y + 'px'
  const visible = target && target.bottom > 0
  const dx = visible ? target.left + target.width / 2 - x : 0
  const dy = visible ? target.top + target.height / 2 - y : -70
  flight = seal.value.animate([
    { transform: 'translateY(-36px) scale(1.65) rotate(-18deg)', opacity: 0, easing: 'ease-in' },
    { transform: 'scale(.90) rotate(-9deg)', opacity: 1, offset: .14, easing: 'ease-out' },
    { transform: 'scale(1.04) rotate(-9deg)', offset: .20 },
    { transform: 'scale(1) rotate(-9deg)', offset: .26 },
    { transform: 'scale(1) rotate(-9deg)', opacity: 1, offset: .64, easing: 'ease-in' },
    { transform: `translate(${dx * .40}px, ${dy * .61}px) scale(.55) rotate(-4deg)`, opacity: 1, offset: .82, easing: 'ease-out' },
    { transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(0)`, opacity: 0 },
  ], { duration: 1380, fill: 'both' })
  flight.onfinish = () => {
    if (visible && !reduceMotion.matches) props.destination?.querySelector('svg')?.animate([
      { scale: 1 }, { scale: 1.35, color: '#e4532e' }, { scale: 1 },
    ], { duration: 330 })
    emit('done')
  }
  reduceMotion.addEventListener('change', stop)
  window.addEventListener('resize', stop)
})
onUnmounted(() => {
  reduceMotion.removeEventListener('change', stop)
  window.removeEventListener('resize', stop)
  flight?.cancel()
})
</script>

<template>
  <div ref="seal" aria-hidden="true" class="checkin-seal">
    <svg viewBox="0 0 160 160" fill="none">
      <defs>
        <filter id="seal-ink" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency=".38" numOctaves="2" result="grain" seed="22"/>
          <feDisplacementMap in="SourceGraphic" in2="grain" scale="2.5" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </defs>
      <g stroke="currentColor" filter="url(#seal-ink)">
        <rect x="5" y="5" width="150" height="150" rx="22" stroke-width="6"/>
        <rect x="13" y="13" width="134" height="134" rx="15" stroke-width="1.6"/>
        <path d="M26 36H48M112 36H134M24 111H136" stroke-width="2.4"/>
        <g text-anchor="middle" fill="currentColor" stroke="none">
          <text x="80" y="42" font-size="16" font-weight="700">已打卡</text>
          <text x="80" y="100" font-size="61" font-family="Lake Brush, KaiTi, serif">食迹</text>
          <text x="80" y="134" font-family="monospace" font-size="16" font-weight="bold" letter-spacing="1">{{ date }}</text>
        </g>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.checkin-seal {
  position: fixed; z-index: 15; width: 146px; height: 146px; margin: -73px;
  pointer-events: none; color: #d4472b; background: #fffaf0; border-radius: 24px;
  box-shadow: 0 8px 32px #4620082e, 0 2px 6px #622c1824;
}
.checkin-seal svg { width: 100%; height: 100% }
.checkin-seal::before, .checkin-seal::after {
  content: ''; position: absolute; inset: 1px; border-radius: 22px; border: 3px solid;
  opacity: 0; animation: ink .48s .19s ease-out;
}
.checkin-seal::after { animation-delay: .26s; border: 2px dashed }
@keyframes ink {
  from { opacity: .47; scale: .98 }
  to { opacity: 0; scale: 1.38 }
}
</style>
