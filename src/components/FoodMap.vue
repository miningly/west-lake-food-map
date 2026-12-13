<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Map as MapLibre, Marker, ScaleControl, setWorkerCount, setWorkerUrl, type GeoJSONSource, type LngLat, type MapGeoJSONFeature } from 'maplibre-gl'
import type { FeatureCollection, Point } from 'geojson'
import workerCode from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Plus, Minus, Scan, Waves, Layers, Crosshair } from '@lucide/vue'
import { reduceMotion } from '../motion'
import { type GeoPoint } from '../entries'
import { daylightStyle, type Restaurant, type XihuData } from '../xihu'

const props = withDefaults(defineProps<{
  data: XihuData
  places?: Restaurant[]
  selectedId?: string | null
  hoveredId?: string | null
  picking?: boolean
  previewPlace?: Restaurant
  intro?: boolean
}>(), { places: () => [], selectedId: null, hoveredId: null, picking: false })
const emit = defineEmits<{
  open: [place: Restaurant]
  browse: []
  pick: [point: GeoPoint]
  cancel: []
}>()

const stage = ref<HTMLElement>()
const container = ref<HTMLDivElement>()
const mapError = ref('')
const loadingMap = ref(true)
let map: MapLibre | undefined
let ready = false
let frame = 0
let workerUrl: string | undefined
let browseView: { center: LngLat; zoom: number } | undefined
let selectionMarker: Marker | undefined
let hoverMarker: Marker | undefined
const sourceId = 'restaurants'
const markerLayerId = 'restaurant-hit-targets'
const markers = new Map<string, { marker: Marker; button: HTMLButtonElement; feature: MapGeoJSONFeature }>()
const allPlaces = new Map(props.data.restaurants.map(place => [place.id, place]))
const scenic: Marker[] = []
let intro = props.intro
const gliding = ref(false)
const paused = ref(false)
const rollEffects: Animation[] = []
const area = ref<'lake' | 'district' | ''>('lake')
const landmarks = [
  ['lake', '西湖', 120.145, 30.246],
  ['boat', '', 120.1457, 30.2402],
  ['tower', '雷峰塔', 120.1433, 30.2315],
  ['bridge', '断桥', 120.1488, 30.2586],
  ['pavilion', '曲院风荷', 120.126, 30.2486],
] as const

function addLandmarks() {
  if (!map) return
  for (const [kind, label, lng, lat] of landmarks) {
    const el = document.createElement('div')
    el.className = 'scenic ' + kind
    el.setAttribute('aria-hidden', 'true')
    if (kind === 'boat') {
      const cruise = document.createElement('div')
      cruise.className = 'cruise'
      cruise.append(document.createElement('i'))
      el.append(cruise)
    } else if (kind === 'lake') {
      const birds = document.createElement('div')
      birds.className = 'swallows'
      for (let i = 0; i < 3; i++) birds.append(document.createElement('b'))
      el.append(birds)
    } else el.append(document.createElement('i'))
    if (label) {
      const name = document.createElement('span')
      name.textContent = label
      el.append(name)
    }
    scenic.push(new Marker({ element: el }).setLngLat([lng, lat]).addTo(map))
  }
  const update = () => {
    const zoom = map!.getZoom()
    const narrow = map!.getCanvas().clientWidth < 540
    scenic.forEach(marker => {
      const el = marker.getElement()
      const title = el.classList.contains('lake')
      el.hidden = zoom < (title ? 10.8 : narrow ? 11.65 : 12.05) || zoom > (title ? 15 : 15.5)
      el.classList.toggle('small', zoom < 12.7)
      if (el.classList.contains('boat')) {
        // Keep the bow between 120.1436° and 120.1478° across zoom levels.
        const reach = Math.min(72, 512 * 2 ** zoom * .0021 / 360)
        el.style.setProperty('--reach', reach + 'px')
      }
    })
  }
  map.on('movestart', () => { gliding.value = true })
  map.on('moveend', () => { gliding.value = false })
  map.on('resize', update)
  map.on('zoom', update)
  update()
}

const lakeBounds: [[number, number], [number, number]] = [[120.112, 30.223], [120.165, 30.274]]

function placeGeoJson(): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: props.places.map(place => ({
      type: 'Feature',
      properties: { restaurantId: place.id },
      geometry: { type: 'Point', coordinates: [place.position.lng, place.position.lat] },
    })),
  }
}

function showCluster(feature: MapGeoJSONFeature) {
  if (feature.geometry.type !== 'Point' || !map) return
  const instance = map
  const center = feature.geometry.coordinates as [number, number]
  const source = instance.getSource<GeoJSONSource>(sourceId)
  if (!source) return
  emit('browse')
  area.value = ''
  void source.getClusterExpansionZoom(Number(feature.properties.cluster_id)).then(zoom => {
    if (instance === map) instance.easeTo({ center, zoom, offset: cameraOffset(), duration: 620 })
  }).catch(() => {
    if (instance === map) instance.easeTo({ center, zoom: Math.min(instance.getZoom() + 2, instance.getMaxZoom()), offset: cameraOffset(), duration: 450 })
  })
}

function activate(feature: MapGeoJSONFeature) {
  if (feature.properties.cluster) {
    showCluster(feature)
    return
  }
  const place = allPlaces.get(feature.properties.restaurantId)
  if (!place || !props.places.includes(place)) return
  emit('open', place)
}

function syncMarkers() {
  if (!map || !ready) return
  const current = new Set<string>()
  const restaurantIds = new Set(props.places.map(place => place.id))
  for (const feature of map.queryRenderedFeatures({ layers: [markerLayerId] })) {
    if (feature.geometry.type !== 'Point') continue
    const cluster = Boolean(feature.properties.cluster)
    const restaurantId = feature.properties.restaurantId as string | undefined
    if (!cluster && (!restaurantId || restaurantId === props.selectedId || !restaurantIds.has(restaurantId))) continue
    const key = cluster ? `cluster-${feature.properties.cluster_id}` : restaurantId!
    if (current.has(key)) continue
    current.add(key)
    const position = feature.geometry.coordinates as [number, number]
    let item = markers.get(key)
    if (!item) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = cluster ? 'osm-marker osm-cluster' : 'osm-marker osm-restaurant'
      const mark = document.createElement('span')
      mark.setAttribute('aria-hidden', 'true')
      button.append(mark)
      if (intro && !reduceMotion.matches) {
        mark.animate([
          { scale: .45, opacity: 0, translate: '0 -12px' },
          { scale: 1.12, opacity: 1, translate: '0 2px', offset: .7 },
          { scale: 1, translate: '0 0' },
        ], { duration: 315, delay: (current.size % 8) * 38, easing: 'ease-out', fill: 'backwards' })
      }
      item = { marker: new Marker({ element: button }).setLngLat(position).addTo(map), button, feature }
      const entry = item
      button.addEventListener('click', event => {
        event.stopPropagation()
        activate(entry.feature)
      })
      markers.set(key, item)
    }
    item.feature = feature
    const previous = item.marker.getLngLat()
    if (previous.lng !== position[0] || previous.lat !== position[1]) item.marker.setLngLat(position)
    if (cluster) {
      const count = Number(feature.properties.point_count)
      item.button.firstElementChild!.textContent = String(count)
      item.button.setAttribute('aria-label', `放大查看 ${count} 家餐馆`)
      item.button.dataset.size = count >= 30 ? 'large' : count >= 10 ? 'medium' : 'small'
    } else {
      const place = allPlaces.get(restaurantId!)!
      item.button.setAttribute('aria-label', place.name)
      item.button.dataset.name = place.name
      item.button.classList.toggle('is-highlighted', restaurantId === props.hoveredId)
    }
  }
  if (current.size) intro = false
  for (const [key, item] of markers) {
    if (current.has(key)) continue
    item.marker.remove()
    markers.delete(key)
  }
}

function endRoll() {
  for (const effect of rollEffects.splice(0)) effect.cancel()
}

function rollPins() {
  endRoll()
  if (!container.value || reduceMotion.matches) return
  const bounds = container.value.getBoundingClientRect()
  const candidates = Array.from(markers.values()).filter(({ button }) => {
    const box = button.getBoundingClientRect()
    const x = box.left + box.width / 2
    const y = box.top + box.height / 2
    return y > bounds.top + 25 && button.contains(document.elementFromPoint(x, y))
  })
  for (let i = 0; i < 5 && candidates.length; i++) {
    const [item] = candidates.splice(Math.floor(Math.random() * candidates.length), 1)
    const face = item?.button.firstElementChild
    if (!face) continue
    rollEffects.push(face.animate([
      { scale: 1, outlineColor: 'transparent' },
      { scale: 1.27, outline: '6px solid #ffbe55a8', background: '#e98624', offset: .45 },
      { scale: 1, outlineColor: 'transparent' },
    ], { duration: 230, delay: i * 91, easing: 'ease-out' }))
  }
}

// Change the screen-space center without resetting a user's zoom or moving to a preset.
function shiftPanel(closed: boolean) {
  const panel = stage.value?.parentElement?.querySelector<HTMLElement>('.restaurant-dock')
  if (!map || !panel) return
  const shift = (panel.offsetWidth + panel.offsetLeft) / 2
  map.panBy([closed ? shift : -shift, 0], { duration: 320, easing: t => 1 - (1 - t) ** 3 })
}

function previewRestaurant() {
  hoverMarker?.remove()
  hoverMarker = undefined
  if (!map || !props.hoveredId || props.selectedId || props.picking || !matchMedia('(hover: hover)').matches) return
  const place = allPlaces.get(props.hoveredId)
  if (!place) return
  const element = document.createElement('div')
  element.className = 'hover-pin'
  element.setAttribute('aria-hidden', 'true')
  const name = document.createElement('span')
  name.textContent = place.name
  element.append(name)
  hoverMarker = new Marker({ element }).setLngLat([place.position.lng, place.position.lat]).addTo(map)
}

function scheduleMarkers() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    syncMarkers()
  })
}

function showArea(lake: boolean) {
  emit('browse')
  area.value = lake ? 'lake' : 'district'
  void nextTick(() => map?.fitBounds(lake ? lakeBounds : props.data.overview, { padding: overviewPadding(), duration: 550, maxZoom: 14 }))
}

function fitResults(filtered: boolean) {
  if (!map || !props.places.length || props.picking) return
  if (!filtered) {
    area.value = 'lake'
    map.fitBounds(lakeBounds, { padding: overviewPadding(), duration: 450 })
    return
  }
  area.value = ''
  const lng = props.places.map(p => p.position.lng)
  const lat = props.places.map(p => p.position.lat)
  map.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]],
    { padding: overviewPadding(true), maxZoom: 15, duration: 480 })
}

function overviewPadding(results = false) {
  const node = stage.value?.parentElement
  const w = node?.clientWidth || 1000
  const h = node?.clientHeight || 650
  const dock = node?.querySelector<HTMLElement>('.restaurant-dock')
  if (w <= 760) {
    const bottom = results && node?.classList.contains('expanded') ? h * .54 : Math.min(186, h * .32)
    return { top: Math.min(results ? 108 : 80, h * .23), left: 21, right: 21, bottom: Math.min(bottom + 30, h * .59) }
  }
  const panelWidth = node?.classList.contains('folded') ? 0 : (dock?.offsetWidth || Math.max(354, Math.min(408, w * .29)))
  const inset = Math.min(results ? 72 : 32, Math.floor((w - panelWidth) / 5))
  return { top: 52, left: panelWidth + inset + 32, right: inset + 24, bottom: 68 }
}

function cameraOffset(detail = false): [number, number] {
  const padding = overviewPadding()
  const node = stage.value?.parentElement
  const h = node?.clientHeight || 650
  const mobile = (node?.clientWidth || 1000) <= 760
  const dock = node?.querySelector<HTMLElement>('.restaurant-dock')
  if (mobile && detail) return [0, -Math.min(h * .28, (dock?.offsetHeight || 280) / 2) + 16]
  return [(padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2]
}

function centerRestaurant(point: GeoPoint) {
  if (!map) return
  browseView ??= { center: map.getCenter(), zoom: map.getZoom() }
  const pin = selectionMarker?.getElement().querySelector('i')
  if (pin && !reduceMotion.matches) {
    map.once('moveend', () => {
      if (pin.isConnected && !reduceMotion.matches) pin.animate([
        { translate: '0 0' }, { translate: '0 -14px', offset: .24 },
        { translate: '0 0', offset: .48 }, { translate: '0 -6px', offset: .70 },
        { translate: '0 0' },
      ], { duration: 420, easing: 'ease-out' })
    })
  }
  map.flyTo({
    center: [point.lng, point.lat], zoom: 15.55,
    offset: cameraOffset(true), duration: 620,
  })
}

function finishInspection(restore: boolean) {
  if (restore && browseView) map?.easeTo({ ...browseView, duration: 490 })
  browseView = undefined
}

function syncSelection() {
  selectionMarker?.remove()
  selectionMarker = undefined
  const place = props.previewPlace ?? (props.selectedId ? allPlaces.get(props.selectedId) : undefined)
  if (!map || !ready || !place) return

  const element = document.createElement('div')
  element.className = 'osm-selection'
  element.setAttribute('aria-hidden', 'true')
  const pin = document.createElement('i')
  const name = document.createElement('span')
  name.textContent = place.name
  element.append(pin, name)
  selectionMarker = new Marker({ element }).setLngLat([place.position.lng, place.position.lat]).addTo(map)
}

function useCenter() {
  const point = map?.getCenter()
  if (point) emit('pick', { lng: point.lng, lat: point.lat })
}

function changeZoom(offset: number) {
  area.value = ''
  map?.zoomTo(map.getZoom() + offset, { duration: 240 })
}

defineExpose({ rollPins, endRoll, shiftPanel, fitResults, centerRestaurant, finishInspection, resize: () => map?.resize() })

onMounted(() => {
  if (!container.value) return
  try {
    workerUrl = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }))
    setWorkerUrl(workerUrl)
    setWorkerCount(1)
    const preview = props.previewPlace
    map = new MapLibre({
      container: container.value,
      style: daylightStyle(props.data),
      ...(preview ? { center: [preview.position.lng, preview.position.lat], zoom: 14.8 } :
        { bounds: lakeBounds, fitBoundsOptions: { padding: overviewPadding() } }),
      interactive: !preview,
      minZoom: 9, maxZoom: 19, maxBounds: props.data.bounds, maxPitch: 0, pitchWithRotate: false, dragRotate: false,
      touchPitch: false, renderWorldCopies: false, attributionControl: false,
      localIdeographFontFamily: 'Microsoft YaHei, PingFang SC, sans-serif',
    })
    if (!preview && props.places.length !== props.data.restaurants.length && !props.picking) fitResults(true)
    map.touchZoomRotate.disableRotation()
    map.keyboard.disableRotation()
    map.addControl(new ScaleControl({ maxWidth: 95 }), 'bottom-left')
    map.on('error', event => {
      console.error(event.error)
      mapError.value = preview ? '地图预览暂不可用。' : '地图加载遇到问题。仍可使用餐馆列表查看详情。'
    })
    map.on('click', event => {
      if (props.picking) emit('pick', { lng: event.lngLat.lng, lat: event.lngLat.lat })
    })
    map.on('load', () => {
      if (!map) return
      if (preview) {
        ready = true
        syncSelection()
        loadingMap.value = false
        return
      }
      addLandmarks()
      map.on('dragstart', () => { area.value = '' })
      map.on('zoomstart', e => { if (e.originalEvent) area.value = '' })
      map.addSource(sourceId, {
        type: 'geojson', data: placeGeoJson(), cluster: true,
        clusterRadius: 51, clusterMaxZoom: 16, maxzoom: 18,
      })
      map.addLayer({
        id: markerLayerId, type: 'circle', source: sourceId,
        paint: { 'circle-radius': 20, 'circle-opacity': 0 },
      })
      ready = true
      syncSelection()
      scheduleMarkers()
      map.once('idle', () => { loadingMap.value = false })
    })
    if (!preview) map.on('render', scheduleMarkers)
  } catch (error) {
    console.error(error)
    mapError.value = props.previewPlace ? '地图预览暂不可用。' : '当前浏览器无法启动地图。仍可使用餐馆列表查看详情。'
  }
})

watch(() => props.places, () => {
  void map?.getSource<GeoJSONSource>(sourceId)?.setData(placeGeoJson())
})
watch(() => [props.hoveredId, props.selectedId, props.picking], () => {
  previewRestaurant()
  scheduleMarkers()
})
watch(() => props.selectedId, syncSelection)
watch(() => props.picking, async picking => {
  if (picking) {
    await nextTick()
    stage.value?.focus({ preventScroll: true })
  }
})

onUnmounted(() => {
  endRoll()
  cancelAnimationFrame(frame)
  selectionMarker?.remove()
  hoverMarker?.remove()
  for (const item of markers.values()) item.marker.remove()
  for (const marker of scenic) marker.remove()
  map?.remove()
  map = undefined
  if (workerUrl) URL.revokeObjectURL(workerUrl)
})
</script>

<template>
  <section ref="stage" class="map-stage" :class="{ 'map-picking': picking, 'lake-paused': gliding || picking || paused || selectedId }" :aria-label="previewPlace ? `${previewPlace.name}的位置` : '杭州市西湖区餐馆地图'" tabindex="-1">
    <div ref="container" class="map-canvas"></div>
    <div v-if="picking" class="map-pick-actions">
      <strong><Crosshair/>点击地图选择位置</strong>
      <button class="primary-button" type="button" :disabled="!!mapError" @click="useCenter">使用地图中心</button>
      <button type="button" class="plain-button" @click="emit('cancel')">取消</button>
    </div>
    <div v-if="picking" class="map-crosshair" aria-hidden="true"></div>
    <div v-if="mapError" class="map-loading" role="alert">{{ mapError }}</div>
    <div v-else-if="loadingMap" class="map-loading" role="status">{{ previewPlace ? '正在加载小地图…' : '正在绘制街道与餐馆…' }}</div>
    <template v-else-if="!picking && !previewPlace">
      <div class="map-area-controls" role="group" aria-label="地图范围">
        <button aria-label="聚焦西湖" :aria-pressed="area === 'lake' && !selectedId" @click="showArea(true)"><Waves/>西湖周边</button>
        <button aria-label="回到西湖区全览" :aria-pressed="area === 'district' && !selectedId" @click="showArea(false)"><Scan/>全区</button>
      </div>
      <div class="map-controls" role="group" aria-label="地图控制">
        <details class="map-legend">
          <summary aria-label="地图图例" title="地图图例"><Layers/></summary>
          <div class="map-legend-body">
            <p><b>12</b>附近餐馆数，点击放大</p>
            <p><i></i>单家餐馆，点击查看</p>
            <label class="ambient-toggle"><input v-model="paused" type="checkbox">暂停湖面动效</label>
            <small>插画仅作示意，餐馆资料来自 OpenStreetMap 快照。</small>
          </div>
        </details>
        <div class="map-zoom-controls">
          <button aria-label="放大地图" @click="changeZoom(1)"><Plus/></button>
          <button aria-label="缩小地图" @click="changeZoom(-1)"><Minus/></button>
        </div>
      </div>
    </template>
    <div class="map-credit">
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
    </div>
  </section>
</template>
