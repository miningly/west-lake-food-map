import { illustration, type Restaurant } from './xihu'

// 24-unit, round-ended paths. These are local constants, never restaurant data.
const icons = {
  noodles: 'M2 12h20a10 9 0 0 1-20 0Zm1 3h18M7 12V8a2.5 2.5 0 0 1 5 0v4M12 6l9-4m-9 7 10-3',
  bao: 'M10 10c-4 1-8 4-8 8 0 5 20 5 20 0 0-4-4-7-8-8Zm0 0-1-2m5 2 1-2m-4 2q-3 2-3 5m5-5q3 2 3 5M8 5q-2-1 0-3m5 3q-2-1 0-3',
  tea: 'M3 9h14v5a7 7 0 0 1-14 0Zm14 1h2a3 3 0 0 1 0 6h-2M2 21h19M6 6q2-1 0-4m5 4q2-1 0-4m5 4q2-1 0-4',
  fish: 'M2 12c4-7 12-7 16 0-4 7-12 7-16 0Zm16 0 4-4v8Zm-11 0h.2',
  burger: 'M3 10a9 8 0 0 1 18 0ZM2 14h5l4 2 3-2h8M3 17q0 4 4 4h10q4 0 4-4M9 6h.1m4 1h.1',
  sushi: 'M3 11c0-5 5-7 11-7q8 0 8 7H3Zm2 0v5q0 3 4 3h7q4 0 4-3v-5M9 5l-2 6m7-7-3 7m8-6-3 6',
  pork: 'M3 4v5q0 3 4 3t4-3V4M7 4v17m13 0V3q-5 2-5 10h5',
  stew: 'M2 12h20q-1 8-10 8T2 12Zm6 9h8M4 12a4 4 0 0 1 4-5 4.4 4.4 0 0 1 8 0 4 4 0 0 1 4 5M9 10l1-1m4 0 .5.5',
  cake: 'M3 13 17 7q4 1 4 6v8H3Zm0 0h18M3 17h18M14 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0-4 2-2',
  pizza: 'M3 3q16 1 18 17L3 21ZM4 7q11 0 13 13M8 15h.2m4 2h.2M7 11h.2',
}
function iconFor(place: Restaurant) {
  if (place.category === '甜品') return icons.cake
  if (place.category === '咖啡') return icons.tea
  if (/披萨|比萨|必胜客|Papa John/.test(place.name)) return icons.pizza
  return icons[illustration(place)]
}

// Both silhouettes share the same tip. Only the petals rotate around the icon.
export const petal = 'M22 9C24 -2 40 -2 42 9C51 3 63 15 55 22C67 24 67 40 55 42C62 51 51 62 42 55C40 67 24 67 22 55C13 62 2 51 9 42C-3 40 -3 24 9 22C2 13 13 2 22 9Z'
export function pinFace(place: Restaurant) {
  const face = document.createElement('span')
  face.className = 'pin-face'
  face.setAttribute('aria-hidden', 'true')
  face.innerHTML = `<svg viewBox="0 0 64 76" fill="currentColor">
    <circle cx="32" cy="76" r="4"/>
    <path d="M17 54L32 76L47 54Z"/>
    <circle class="pin-disc" cx="32" cy="32" r="31"/>
    <path class="pin-flower" d="${petal}" stroke="white" stroke-width="1.8"/>
    <path class="pin-icon" d="${iconFor(place)}" transform="translate(13 13) scale(1.58)" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`
  return face
}
