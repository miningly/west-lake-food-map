import { nextTick, ref, type Ref } from 'vue'

export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')

export function firstVisit() {
  if (reduceMotion.matches) return false
  try {
    if (sessionStorage.getItem('shiji-opening')) return false
    sessionStorage.setItem('shiji-opening', '1')
  } catch { /* One opening for this document when storage is disabled. */ }
  return true
}

export function sparkle(button: EventTarget | null) {
  if (reduceMotion.matches || !(button instanceof HTMLElement)) return
  const icon = button.querySelector('svg')
  if (!icon) return
  icon.animate([
    { transform: 'scale(.78)', fill: 'transparent' },
    { transform: 'scale(1.32) rotate(-9deg)', fill: 'currentColor', offset: .45 },
    { transform: 'scale(1)' },
  ], { duration: 355, easing: 'ease-out' })
  const box = icon.getBoundingClientRect()
  for (let i = 0; i < 6; i++) {
    const angle = (i + .35) * Math.PI / 3
    const star = document.createElement('i')
    star.className = 'favorite-star'
    star.setAttribute('aria-hidden', 'true')
    star.style.left = box.left + box.width / 2 + 'px'
    star.style.top = box.top + box.height / 2 + 'px'
    document.body.append(star)
    const at = (radius: number) => `translate(${Math.cos(angle) * radius}px,${Math.sin(angle) * radius}px)`
    const burst = star.animate([
      { transform: at(9) + ' scale(0)' },
      { transform: at(18) + ' scale(1)', opacity: 1, offset: .42 },
      { transform: at(i % 2 ? 26 : 31) + ' scale(.2) rotate(60deg)', opacity: 0 },
    ], { duration: 365, delay: i * 7, fill: 'both', easing: 'ease-out' })
    burst.onfinish = burst.oncancel = () => star.remove()
  }
}

// Keep movement local to the visible rows, even when a search returns the entire directory.
export async function moveResults(list: HTMLElement) {
  if (reduceMotion.matches) return
  const visible = () => Array.from(list.querySelectorAll<HTMLElement>('[data-place]'))
    .filter(el => el.offsetTop + el.offsetHeight > list.scrollTop && el.offsetTop < list.scrollTop + list.clientHeight)
  const previous = new Map(visible().map(el => [el.dataset.place, el.getBoundingClientRect().top]))
  await nextTick()
  if (!list.isConnected) return
  visible().forEach((el, i) => {
    const old = previous.get(el.dataset.place)
    const dy = old === undefined ? 12 : old - el.getBoundingClientRect().top
    if (!dy) return
    el.animate([
      { opacity: old === undefined ? 0 : .6, transform: `translateY(${Math.max(-90, Math.min(90, dy))}px)` },
      { opacity: 1, transform: 'none' },
    ], { duration: 255, delay: Math.min(i, 5) * 23, fill: 'backwards', easing: 'cubic-bezier(.2,.74,.26,1)' })
  })
}

export function useSheetDrag(sheet: Ref<HTMLElement | undefined>, open: Ref<boolean>, closeDetail: () => void) {
  const height = ref<number>()
  let drag: { id: number; y: number; start: number; last: number; time: number; velocity: number; detail: boolean } | undefined
  let suppressClick = false
  function start(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !sheet.value) return
    const handle = event.currentTarget as HTMLElement
    if (!handle.matches('.mobile-toggle') && !matchMedia('(max-width: 760px)').matches) return
    handle.setPointerCapture(event.pointerId)
    suppressClick = false
    drag = { id: event.pointerId, y: event.clientY, start: sheet.value.offsetHeight, last: event.clientY,
      time: event.timeStamp, velocity: 0, detail: handle.matches('.detail-back') }
  }
  function move(event: PointerEvent) {
    if (drag?.id !== event.pointerId || !sheet.value) return
    const delta = drag.y - event.clientY
    if (!suppressClick && Math.abs(delta) < 5) return
    suppressClick = true
    const dt = event.timeStamp - drag.time
    if (dt > 0) drag.velocity = (drag.last - event.clientY) / dt
    drag.time = event.timeStamp
    drag.last = event.clientY
    const available = sheet.value.parentElement!.clientHeight
    const min = drag.detail ? 96 : Math.min(155, available * .28)
    const max = drag.detail ? drag.start : available * .54
    height.value = Math.max(min, Math.min(max, drag.start + delta))
  }
  function cancel() {
    height.value = undefined
    drag = undefined
  }
  function finish(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return
    const delta = drag.y - event.clientY
    const fling = event.timeStamp - drag.time < 90 && Math.abs(drag.velocity) > .4
    const detail = drag.detail
    cancel()
    if (Math.abs(delta) < (fling ? 10 : 48)) return
    if (detail && delta < 0) closeDetail()
    else if (!detail) open.value = delta > 0
  }
  function click(event: MouseEvent, detail: boolean) {
    if (!suppressClick || event.detail === 0) {
      if (detail) closeDetail()
      else open.value = !open.value
    }
    suppressClick = false
  }
  return { height, start, move, finish, cancel, click }
}
