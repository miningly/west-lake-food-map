import type { GeoPoint } from './entries'

export const placeHash = (id: string) => `#/place/${encodeURIComponent(id)}`
export const placeSource = (id: string) => `https://www.openstreetmap.org/${id}`

export function readPlaceHash(hash: string): string | null {
  const match = /^#\/place(?:\/(.*))?$/.exec(hash)
  if (!match) return null
  try { return decodeURIComponent(match[1] ?? '') }
  catch { return '' }
}

// Hangzhou's OSM coordinates are WGS-84. Amap's navigation URI takes GCJ-02.
function amapPoint({ lng, lat }: GeoPoint): GeoPoint {
  const x = lng - 105
  const y = lat - 35
  const sin = (value: number) => Math.sin(value * Math.PI)
  const first = (20 * sin(6 * x) + 20 * sin(2 * x)) * 2 / 3
  const latShift = -100 + 2 * x + 3 * y + .2 * y * y + .1 * x * y + .2 * Math.sqrt(Math.abs(x)) + first
    + (20 * sin(y) + 40 * sin(y / 3) + 160 * sin(y / 12) + 320 * sin(y / 30)) * 2 / 3
  const lngShift = 300 + x + 2 * y + .1 * x * x + .1 * x * y + .1 * Math.sqrt(Math.abs(x)) + first
    + (20 * sin(x) + 40 * sin(x / 3) + 150 * sin(x / 12) + 300 * sin(x / 30)) * 2 / 3
  const radians = lat * Math.PI / 180
  const eccentricity = .006693421622965943
  const radius = 6378245
  const magic = 1 - eccentricity * Math.sin(radians) ** 2
  return {
    lat: lat + (latShift * 180 * magic ** 1.5) / (radius * (1 - eccentricity) * Math.PI),
    lng: lng + (lngShift * 180 * Math.sqrt(magic)) / (radius * Math.cos(radians) * Math.PI),
  }
}

export function placeNavigation(point: GeoPoint, name: string) {
  const { lng, lat } = amapPoint(point)
  const parameters = new URLSearchParams({
    to: `${lng.toFixed(6)},${lat.toFixed(6)},${name.replaceAll(',', '，')}`,
    mode: 'walk', src: 'west-lake-food-map',
  })
  return `https://uri.amap.com/navigation?${parameters}`
}
