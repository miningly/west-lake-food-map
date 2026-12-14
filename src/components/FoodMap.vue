<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Map as MapLibre, Marker, ScaleControl, setWorkerCount, setWorkerUrl, type GeoJSONSource, LngLat, type MapGeoJSONFeature } from 'maplibre-gl'
import type { FeatureCollection, Point } from 'geojson'
import workerCode from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Plus, Minus, Scan, Waves, Layers, Crosshair, LocateFixed } from '@lucide/vue'
import { pinFace, petal } from '../mapPin'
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
  locate: [point: GeoPoint]
  notice: [message: string]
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
let locationMarker: Marker | undefined
const locating = ref(false)
const legend = ref<HTMLDetailsElement>()
let hoverMarker: Marker | undefined
const sourceId = 'restaurants'
const markerLayerId = 'restaurant-hit-targets'
type Pin = { marker: Marker; button: HTMLButtonElement; cluster?: MapGeoJSONFeature; restoring?: number }
const markers = new Map<string, Pin>()
const visibleIds = computed(() => new Set(props.places.map(p => p.id)))
const allPlaces = new Map(props.data.restaurants.map(place => [place.id, place]))
let intro = props.intro
const rollEffects: Animation[] = []
const area = ref<'lake' | 'district' | ''>('lake')

function addLakeLabel() {
  if (!map) return
  const label = document.createElement('div')
  label.className = 'lake-label'
  label.textContent = '西 湖'
  const update = () => { label.hidden = !map || map.getZoom() < 11 || map.getZoom() > 15.5 }
  new Marker({ element: label }).setLngLat([120.143, 30.246]).addTo(map)
  map.on('zoom', update)
  update()
}

function locate() {
  if (locating.value) return
  const fail = () => {
    locating.value = false
    emit('notice', '未能获取定位，可继续按街道找店')
  }
  if (!navigator.geolocation) return fail()
  locating.value = true
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    locating.value = false
    if (!map) return
    const point = new LngLat(coords.longitude, coords.latitude)
    emit('locate', { lng: point.lng, lat: point.lat })
    if (!map.getMaxBounds()?.contains(point)) {
      emit('notice', '当前位置超出地图范围，仅显示直线距离')
      return
    }
    if (!locationMarker) {
      const el = document.createElement('div')
      el.className = 'my-location'
      el.setAttribute('aria-label', '我的位置')
      locationMarker = new Marker({ element: el }).setLngLat(point).addTo(map)
    }
    locationMarker.setLngLat(point)
    if (!props.selectedId && !props.picking) {
      area.value = ''
      map.easeTo({ center: point, zoom: Math.max(14, map.getZoom()), offset: cameraOffset(), duration: 440 })
    }
  }, fail, { timeout: 9000, maximumAge: 60000 })
}

function lakeBounds(): [[number, number], [number, number]] {
  const width = stage.value?.clientWidth || 1000
  // Start at the north shore where several individual restaurants flank the lake.
  return width <= 760
    ? [[120.1215, 30.242], [120.1455, 30.268]]
    : [[120.112, 30.235], [120.159, 30.268]]
}

function placeGeoJson(): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: props.places.filter(p => p.id !== props.selectedId).map(place => ({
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
    if (instance === map && !props.selectedId) instance.easeTo({ center, zoom, offset: cameraOffset(), duration: 440 })
  }).catch(() => {
    if (instance === map && !props.selectedId) instance.easeTo({ center, zoom: Math.min(instance.getZoom() + 2, instance.getMaxZoom()), offset: cameraOffset(), duration: 450 })
  })
}

function createPin(key: string, position: [number, number], place?: Restaurant) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'osm-marker ' + (place ? 'osm-restaurant' : 'osm-cluster')
  if (place) {
    button.setAttribute('aria-label', place.name)
    button.setAttribute('aria-pressed', 'false')
    const label = document.createElement('span')
    label.className = 'pin-label'
    label.textContent = place.name
    label.setAttribute('aria-hidden', 'true')
    button.append(pinFace(place), label)
  } else button.append(document.createElement('span'))
  if (props.previewPlace) {
    button.disabled = true
    button.tabIndex = -1
  }
  const item: Pin = {
    marker: new Marker({ element: button, anchor: place ? 'bottom' : 'center' }).setLngLat(position).addTo(map!),
    button,
  }
  button.addEventListener('click', event => {
    event.stopPropagation()
    if (legend.value) legend.value.open = false
    if (place && visibleIds.value.has(place.id)) emit('open', place)
    else if (item.cluster) showCluster(item.cluster)
  })
  if (intro && !reduceMotion.matches && key !== props.selectedId) {
    button.firstElementChild!.animate([{ scale: .72, opacity: 0 }, { scale: 1, opacity: 1 }],
      { duration: 240, delay: (markers.size % 6) * 22, easing: 'ease-out', fill: 'backwards' })
  }
  markers.set(key, item)
  return item
}

function ensurePlace(place: Restaurant) {
  const { lng, lat } = place.position
  return markers.get(place.id) ?? createPin(place.id, [lng, lat], place)
}

function syncMarkers() {
  if (!map || !ready || props.previewPlace) return
  const current = new Set<string>()
  if (props.selectedId) current.add(props.selectedId)
  for (const feature of map.queryRenderedFeatures({ layers: [markerLayerId] })) {
    if (feature.geometry.type !== 'Point') continue
    const cluster = Boolean(feature.properties.cluster)
    const key = cluster ? `cluster-${feature.properties.cluster_id}` : feature.properties.restaurantId as string
    if (current.has(key) || (!cluster && !visibleIds.value.has(key))) continue
    current.add(key)
    if (!cluster) {
      const place = allPlaces.get(key)
      if (place) ensurePlace(place)
      continue
    }
    const position = feature.geometry.coordinates as [number, number]
    const item = markers.get(key) ?? createPin(key, position)
    item.cluster = feature
    const previous = item.marker.getLngLat()
    if (previous.lng !== position[0] || previous.lat !== position[1]) item.marker.setLngLat(position)
    const count = String(feature.properties.point_count)
    const face = item.button.firstElementChild!
    if (face.textContent !== count) {
      face.textContent = count
      item.button.setAttribute('aria-label', `放大查看 ${count} 家餐馆`)
      item.button.dataset.size = +count >= 30 ? 'large' : +count >= 10 ? 'medium' : 'small'
    }
  }
  if (current.size) intro = false
  for (const [key, item] of markers) {
    if (current.has(key) || item.restoring) continue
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
    if (button.getAttribute('aria-pressed') === 'true') return false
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
      { scale: 1 },
      { scale: 1.24, color: '#ffd2ba', offset: .45 },
      { scale: 1 },
    ], { duration: 230, delay: i * 91, easing: 'ease-out' }))
  }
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
  void nextTick(() => map?.fitBounds(lake ? lakeBounds() : props.data.overview, { padding: overviewPadding(), duration: 550, maxZoom: 14 }))
}

function fitResults(filtered: boolean) {
  if (!map || !props.places.length || props.picking) return
  if (!filtered) {
    area.value = 'lake'
    map.fitBounds(lakeBounds(), { padding: overviewPadding(), maxZoom: 14, duration: 450 })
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
  const mobile = w <= 760
  const list = node?.querySelector<HTMLElement>('.results-sheet')
  const inset = results ? Math.min(54, w * .1) : 16
  return {
    top: Math.min(h * .28, (mobile ? 122 : 138) + (results ? 30 : 0)),
    bottom: Math.min(h * .55, mobile && list ? h * .5 + 16 : 98),
    left: !mobile && list ? list.offsetWidth + 46 : inset,
    right: inset,
  }
}

function cameraOffset(detail = false): [number, number] {
  const padding = overviewPadding()
  if (!detail) return [(padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2]
  const node = stage.value?.parentElement
  const h = node?.clientHeight || 650
  const panel = node?.querySelector<HTMLElement>('.selection-sheet')
  const bottom = panel ? h - panel.offsetTop : 140
  const top = h <= 472 ? 70 : padding.top
  // Leave room for the 76px flower above the coordinate and 36px name below.
  return [0, (top - bottom) / 2 + 20]
}

function centerRestaurant(point: GeoPoint) {
  if (!map) return
  browseView ??= { center: map.getCenter(), zoom: map.getZoom() }
  // Open up space around a dense group without zooming back out after a manual zoom.
  const anchor = map.project(point)
  let nearest = Infinity
  for (const place of props.places) {
    if (place.id === props.selectedId) continue
    nearest = Math.min(nearest, anchor.dist(map.project(place.position)))
  }
  const base = map.getCanvas().clientWidth <= 760 ? 13.7 : 14.4
  const clearZoom = map.getZoom() + Math.log2(100 / Math.max(.01, nearest))
  const zoom = Math.max(map.getZoom(), base, Math.min(map.getMaxZoom(), clearZoom))
  map.easeTo({ center: [point.lng, point.lat], zoom, offset: cameraOffset(true), duration: 450 })
}

function finishInspection(restore: boolean) {
  if (restore && browseView) map?.easeTo({ ...browseView, duration: 410 })
  else {
    area.value = ''
    map?.stop()
  }
  browseView = undefined
}

function syncSelection(previousId?: string | null) {
  if (!map || !ready) return
  const previous = previousId && markers.get(previousId)
  if (previous) {
    previous.button.setAttribute('aria-pressed', 'false')
    // Keep the same DOM pin while the worker puts this restaurant back into its tile.
    if (!reduceMotion.matches) {
      previous.restoring = window.setTimeout(() => {
        previous.restoring = undefined
        scheduleMarkers()
      }, 290)
    }
  }
  const place = props.previewPlace ?? (props.selectedId ? allPlaces.get(props.selectedId) : undefined)
  if (!place) return
  const pin = ensurePlace(place)
  window.clearTimeout(pin.restoring)
  pin.restoring = undefined
  pin.button.setAttribute('aria-pressed', 'true')
}

function useCenter() {
  const point = map?.getCenter()
  if (point) emit('pick', { lng: point.lng, lat: point.lat })
}

function changeZoom(offset: number) {
  area.value = ''
  map?.zoomTo(map.getZoom() + offset, { duration: 240 })
}

defineExpose({ rollPins, endRoll, fitResults, centerRestaurant, finishInspection, resize: () => map?.resize() })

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
        { bounds: lakeBounds(), fitBoundsOptions: { padding: overviewPadding(), maxZoom: 14 } }),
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
    map.on('resize', () => {
      if (!map || !props.selectedId || !stage.value?.clientWidth) return
      const place = allPlaces.get(props.selectedId)
      if (place) map.easeTo({ center: place.position, offset: cameraOffset(true), duration: 0 })
    })
    map.on('click', event => {
      if (preview || (event.originalEvent.target as Element)?.closest('.osm-marker')) return
      if (legend.value) legend.value.open = false
      if (props.picking) emit('pick', { lng: event.lngLat.lng, lat: event.lngLat.lat })
      else emit('browse')
    })
    map.on('load', () => {
      if (!map) return
      if (preview) {
        ready = true
        syncSelection()
        loadingMap.value = false
        return
      }
      addLakeLabel()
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
    if (!preview) {
      map.on('move', scheduleMarkers)
      map.on('sourcedata', e => { if (e.sourceId === sourceId) scheduleMarkers() })
      map.on('idle', scheduleMarkers)
    }
  } catch (error) {
    console.error(error)
    mapError.value = props.previewPlace ? '地图预览暂不可用。' : '当前浏览器无法启动地图。仍可使用餐馆列表查看详情。'
  }
})

watch([() => props.places, () => props.selectedId], () => {
  void map?.getSource<GeoJSONSource>(sourceId)?.setData(placeGeoJson())
})
watch(() => [props.hoveredId, props.selectedId, props.picking], () => {
  previewRestaurant()
  scheduleMarkers()
})
watch(() => props.selectedId, (_, previous) => syncSelection(previous))
watch(() => props.picking, async picking => {
  if (picking) {
    await nextTick()
    stage.value?.focus({ preventScroll: true })
  }
})

onUnmounted(() => {
  endRoll()
  cancelAnimationFrame(frame)
  locationMarker?.remove()
  hoverMarker?.remove()
  for (const item of markers.values()) {
    window.clearTimeout(item.restoring)
    item.marker.remove()
  }
  map?.remove()
  map = undefined
  if (workerUrl) URL.revokeObjectURL(workerUrl)
})
</script>

<template>
  <section ref="stage" class="map-stage" :class="{ 'map-picking': picking, 'has-selection': selectedId }" :aria-label="previewPlace ? `${previewPlace.name}的位置` : '杭州市西湖区餐馆地图'" tabindex="-1">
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
        <button class="locate" title="获取当前位置和直线距离" aria-label="获取当前位置和直线距离" :aria-busy="locating" :disabled="locating" @click="locate"><LocateFixed/></button>
        <details ref="legend" class="map-legend">
          <summary aria-label="地图图例" title="地图图例"><Layers/></summary>
          <div class="map-legend-body">
            <p><b>12</b>附近餐馆数，点击放大</p>
            <p><svg viewBox="0 0 64 64" aria-hidden="true"><path :d="petal" fill="currentColor"/></svg>当前选中的餐馆</p>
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
