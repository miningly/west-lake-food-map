<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Map as MapLibre, Marker, ScaleControl, setWorkerCount, setWorkerUrl, type GeoJSONSource, type MapGeoJSONFeature } from 'maplibre-gl'
import type { FeatureCollection, Point } from 'geojson'
import workerCode from 'maplibre-gl/dist/maplibre-gl-worker.mjs?raw'
import 'maplibre-gl/dist/maplibre-gl.css'
import { categoryColors, type GeoPoint } from '../entries'
import { daylightStyle, type Restaurant, type XihuData } from '../xihu'

const props = defineProps<{
  data: XihuData
  places: Restaurant[]
  selectedId: string | null
  hoveredId: string | null
  picking: boolean
}>()
const emit = defineEmits<{
  open: [place: Restaurant]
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
const sourceId = 'restaurants'
const markerLayerId = 'restaurant-hit-targets'
const markers = new Map<string, { marker: Marker; button: HTMLButtonElement; feature: MapGeoJSONFeature }>()
const allPlaces = new Map(props.data.restaurants.map(place => [place.id, place]))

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
  void source.getClusterExpansionZoom(Number(feature.properties.cluster_id)).then(zoom => {
    if (instance === map) instance.easeTo({ center, zoom, duration: 620 })
  }).catch(() => {
    if (instance === map) instance.easeTo({ center, zoom: Math.min(instance.getZoom() + 2, instance.getMaxZoom()), duration: 450 })
  })
}

function activate(feature: MapGeoJSONFeature) {
  if (feature.properties.cluster) {
    showCluster(feature)
    return
  }
  const place = allPlaces.get(feature.properties.restaurantId)
  if (!place || !props.places.includes(place)) return
  if (props.picking) emit('pick', place.position)
  else emit('open', place)
}

function syncMarkers() {
  if (!map || !ready) return
  const current = new Set<string>()
  const restaurantIds = new Set(props.places.map(place => place.id))
  for (const feature of map.queryRenderedFeatures({ layers: [markerLayerId] })) {
    if (feature.geometry.type !== 'Point') continue
    const cluster = Boolean(feature.properties.cluster)
    const restaurantId = feature.properties.restaurantId as string | undefined
    if (!cluster && (!restaurantId || !restaurantIds.has(restaurantId))) continue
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
      item.button.title = place.name
      item.button.style.setProperty('--pin-color', categoryColors[place.category])
      item.button.setAttribute('aria-pressed', String(restaurantId === props.selectedId))
      item.button.classList.toggle('is-highlighted', restaurantId === props.selectedId || restaurantId === props.hoveredId)
    }
  }
  for (const [key, item] of markers) {
    if (current.has(key)) continue
    item.marker.remove()
    markers.delete(key)
  }
}

function scheduleMarkers() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    syncMarkers()
  })
}

function resetView(duration = 550) {
  map?.fitBounds(props.data.overview, { padding: 43, duration, maxZoom: 14 })
}

function centerRestaurant(point: GeoPoint) {
  if (!map) return
  const mobile = window.matchMedia('(max-width: 700px)').matches
  map.flyTo({
    center: [point.lng, point.lat], zoom: Math.max(map.getZoom(), 16.2),
    offset: mobile ? [0, -50] : [-105, -25], duration: 680,
  })
  if (mobile) stage.value?.scrollIntoView({ block: 'nearest' })
}

function useCenter() {
  const point = map?.getCenter()
  if (point) emit('pick', { lng: point.lng, lat: point.lat })
}

function changeZoom(offset: number) {
  map?.zoomTo(map.getZoom() + offset, { duration: 240 })
}

defineExpose({ resetView, centerRestaurant })

onMounted(() => {
  if (!container.value) return
  try {
    workerUrl = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }))
    setWorkerUrl(workerUrl)
    setWorkerCount(1)
    map = new MapLibre({
      container: container.value,
      style: daylightStyle(props.data),
      bounds: props.data.overview,
      fitBoundsOptions: { padding: 43 },
      minZoom: 9, maxZoom: 19, maxBounds: props.data.bounds, maxPitch: 0, pitchWithRotate: false, dragRotate: false,
      touchPitch: false, renderWorldCopies: false, attributionControl: false,
      localIdeographFontFamily: 'Microsoft YaHei, PingFang SC, sans-serif',
    })
    map.touchZoomRotate.disableRotation()
    map.keyboard.disableRotation()
    map.addControl(new ScaleControl({ maxWidth: 95 }), 'bottom-left')
    map.on('error', event => {
      console.error(event.error)
      mapError.value = '地图加载遇到问题。仍可使用餐馆列表查看详情。'
    })
    map.on('click', event => {
      if (props.picking) emit('pick', { lng: event.lngLat.lng, lat: event.lngLat.lat })
    })
    map.on('load', () => {
      if (!map) return
      map.addSource(sourceId, {
        type: 'geojson', data: placeGeoJson(), cluster: true,
        clusterRadius: 48, clusterMaxZoom: 16, maxzoom: 18,
      })
      map.addLayer({
        id: markerLayerId, type: 'circle', source: sourceId,
        paint: { 'circle-radius': 20, 'circle-opacity': 0 },
      })
      ready = true
      scheduleMarkers()
      map.once('idle', () => { loadingMap.value = false })
    })
    map.on('render', scheduleMarkers)
  } catch (error) {
    console.error(error)
    mapError.value = '当前浏览器无法启动地图。仍可使用餐馆列表查看详情。'
  }
})

watch(() => props.places, () => {
  void map?.getSource<GeoJSONSource>(sourceId)?.setData(placeGeoJson())
})
watch(() => [props.hoveredId, props.selectedId], scheduleMarkers)
watch(() => props.picking, async picking => {
  if (picking) {
    await nextTick()
    stage.value?.focus({ preventScroll: true })
  }
})

onUnmounted(() => {
  cancelAnimationFrame(frame)
  for (const item of markers.values()) item.marker.remove()
  map?.remove()
  map = undefined
  if (workerUrl) URL.revokeObjectURL(workerUrl)
})
</script>

<template>
  <section ref="stage" class="map-stage" :class="{ 'map-picking': picking }" aria-label="杭州市西湖区餐馆地图" tabindex="-1">
    <div ref="container" class="map-canvas"></div>
    <div class="map-name"><i class="map-status"></i><span>杭州市 · 西湖区</span></div>
    <div v-if="picking" class="map-pick-actions">
      <strong>点击地图选择位置</strong>
      <button type="button" :disabled="!!mapError" @click="useCenter">使用地图中心</button>
      <button type="button" class="plain-button" @click="emit('cancel')">取消</button>
    </div>
    <div v-if="picking" class="map-crosshair" aria-hidden="true"></div>
    <div v-if="mapError" class="map-loading" role="alert">{{ mapError }}</div>
    <div v-else-if="loadingMap" class="map-loading" role="status">正在绘制街道与餐馆…</div>
    <div v-else class="map-controls" aria-label="地图控制">
      <div>
        <button type="button" aria-label="放大地图" @click="changeZoom(1)">+</button>
        <button type="button" aria-label="缩小地图" @click="changeZoom(-1)">−</button>
      </div>
      <button type="button" aria-label="回到西湖区总览" @click="resetView()"><i class="target-icon" aria-hidden="true"></i></button>
    </div>
    <div class="map-credit">
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
    </div>
  </section>
</template>
