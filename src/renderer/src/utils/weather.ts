/**
 * Lightweight, zero-API-key local city & weather service using Open-Meteo + GeoJS/ipwho.is.
 * Supports automatic IP/GPS detection, Chinese city presets, geocoding search, and 20-minute caching.
 */

export interface WeatherLocation {
  name: string
  region?: string
  lat: number
  lon: number
}

export interface WeatherSnapshot {
  location: WeatherLocation
  temperature: number
  apparentTemperature: number
  humidity: number
  windSpeed: number
  weatherCode: number
  tempMin: number
  tempMax: number
  isDay: boolean
  updatedAt: string
}

export interface WeatherDescription {
  label: string
  emoji: string
  tip: string
}

export const PRESET_CITIES: WeatherLocation[] = [
  { name: '广州', region: '广东', lat: 23.1291, lon: 113.2644 },
  { name: '深圳', region: '广东', lat: 22.5431, lon: 114.0579 },
  { name: '北京', region: '北京', lat: 39.9042, lon: 116.4074 },
  { name: '上海', region: '上海', lat: 31.2304, lon: 121.4737 },
  { name: '杭州', region: '浙江', lat: 30.2741, lon: 120.1551 },
  { name: '成都', region: '四川', lat: 30.5728, lon: 104.0668 },
  { name: '武汉', region: '湖北', lat: 30.5928, lon: 114.3055 },
  { name: '南京', region: '江苏', lat: 32.0603, lon: 118.7969 },
  { name: '西安', region: '陕西', lat: 34.3416, lon: 108.9398 },
  { name: '重庆', region: '重庆', lat: 29.563, lon: 106.5516 },
  { name: '佛山', region: '广东', lat: 23.0215, lon: 113.1214 },
  { name: '东莞', region: '广东', lat: 23.0207, lon: 113.7518 }
]

const LOCATION_STORAGE_KEY = 'rian-weather-location'
const CACHE_STORAGE_KEY = 'rian-weather-cache'
const CACHE_TTL_MS = 20 * 60 * 1000

export function describeWeatherCode(code: number, isDay = true): WeatherDescription {
  if (code === 0) {
    return isDay
      ? { label: '晴朗', emoji: '☀️', tip: '阳光正好，注意防晒补水' }
      : { label: '晴夜', emoji: '🌙', tip: '夜色晴朗，适合放松休息' }
  }
  if (code === 1) return { label: '大部晴朗', emoji: isDay ? '🌤️' : '🌙', tip: '天气舒适，效率拉满' }
  if (code === 2) return { label: '多云', emoji: isDay ? '⛅' : '☁️', tip: '云淡风轻，体感宜人' }
  if (code === 3) return { label: '阴天', emoji: '☁️', tip: '光线柔和，久看屏幕记得远眺' }
  if (code === 45 || code === 48) return { label: '有雾', emoji: '🌫️', tip: '能见度偏低，出行注意安全' }
  if (code >= 51 && code <= 57) return { label: '毛毛雨', emoji: '🌦️', tip: '细雨微凉，出门备把伞' }
  if (code >= 61 && code <= 65) {
    const label = code === 61 ? '小雨' : code === 63 ? '中雨' : '大雨'
    return { label, emoji: '🌧️', tip: '降雨天气，记得携带雨具' }
  }
  if (code === 66 || code === 67) return { label: '冻雨', emoji: '🌨️', tip: '路面湿滑，注意防寒防滑' }
  if (code >= 71 && code <= 77) return { label: '降雪', emoji: '❄️', tip: '天冷添衣，注意保暖' }
  if (code >= 80 && code <= 82) return { label: '阵雨', emoji: '🌦️', tip: '局地阵雨，随身带伞更安心' }
  if (code === 85 || code === 86) return { label: '阵雪', emoji: '🌨️', tip: '飘雪降温，注意防风保暖' }
  if (code >= 95) return { label: '雷阵雨', emoji: '⛈️', tip: '强对流天气，尽量减少外出' }
  return { label: '多云', emoji: '⛅', tip: '保持好心情，稳步推进今日事项' }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6000): Promise<T> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return (await res.json()) as T
  } finally {
    window.clearTimeout(timer)
  }
}

export function loadSavedLocation(): WeatherLocation | null {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<WeatherLocation>
    if (
      typeof parsed.name === 'string' &&
      parsed.name.trim() &&
      typeof parsed.lat === 'number' &&
      typeof parsed.lon === 'number' &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lon)
    ) {
      return {
        name: parsed.name.trim(),
        region: typeof parsed.region === 'string' ? parsed.region : undefined,
        lat: parsed.lat,
        lon: parsed.lon
      }
    }
  } catch {
    // ignore storage errors
  }
  return null
}

export function saveLocation(loc: WeatherLocation): void {
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc))
  } catch {
    // ignore storage errors
  }
}

export function loadCachedWeather(loc?: WeatherLocation | null): WeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as WeatherSnapshot
    if (!parsed || !parsed.location || !parsed.updatedAt) return null
    const age = Date.now() - new Date(parsed.updatedAt).getTime()
    if (!Number.isFinite(age) || age > CACHE_TTL_MS) return null
    if (
      loc &&
      (Math.abs(parsed.location.lat - loc.lat) > 0.05 || Math.abs(parsed.location.lon - loc.lon) > 0.05)
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

function saveCachedWeather(snapshot: WeatherSnapshot): void {
  try {
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    // ignore storage errors
  }
}

export async function detectLocationByIp(): Promise<WeatherLocation> {
  try {
    const geo = await fetchJsonWithTimeout<{
      city?: string
      region?: string
      latitude?: string | number
      longitude?: string | number
    }>('https://get.geojs.io/v1/ip/geo.json', 5000)
    const lat = Number(geo.latitude)
    const lon = Number(geo.longitude)
    if (Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)) {
      return {
        name: (geo.city || geo.region || '当前城市').trim(),
        region: geo.region?.trim(),
        lat,
        lon
      }
    }
  } catch {
    // fallback below
  }

  try {
    const who = await fetchJsonWithTimeout<{
      success?: boolean
      city?: string
      region?: string
      latitude?: number
      longitude?: number
    }>('https://ipwho.is/', 5000)
    if (
      who.success !== false &&
      typeof who.latitude === 'number' &&
      typeof who.longitude === 'number'
    ) {
      return {
        name: (who.city || who.region || '当前城市').trim(),
        region: who.region?.trim(),
        lat: who.latitude,
        lon: who.longitude
      }
    }
  } catch {
    // fallback below
  }

  return PRESET_CITIES[0]
}

export function detectLocationByGps(): Promise<WeatherLocation> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('当前浏览器不支持定位'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000
        const lon = Math.round(pos.coords.longitude * 10000) / 10000
        resolve({ name: '当前定位', lat, lon })
      },
      () => reject(new Error('定位权限未开启或获取失败，可手动搜索城市')),
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 600_000 }
    )
  })
}

export async function searchCities(query: string): Promise<WeatherLocation[]> {
  const q = query.trim()
  if (!q) return PRESET_CITIES
  const localMatches = PRESET_CITIES.filter(
    (c) => c.name.includes(q) || (c.region && c.region.includes(q))
  )
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=zh&format=json`
    const data = await fetchJsonWithTimeout<{
      results?: Array<{
        name: string
        admin1?: string
        country?: string
        latitude: number
        longitude: number
      }>
    }>(url, 5500)
    const remote: WeatherLocation[] = (data.results ?? []).map((r) => ({
      name: r.name,
      region: r.admin1 || r.country,
      lat: r.latitude,
      lon: r.longitude
    }))
    if (remote.length > 0) return remote
  } catch {
    // fallback to local presets
  }
  return localMatches
}

export async function fetchWeatherForLocation(location: WeatherLocation): Promise<WeatherSnapshot> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(location.lat)}` +
    `&longitude=${encodeURIComponent(location.lon)}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m` +
    `&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=auto`

  const data = await fetchJsonWithTimeout<{
    current?: {
      temperature_2m?: number
      relative_humidity_2m?: number
      apparent_temperature?: number
      is_day?: number
      weather_code?: number
      wind_speed_10m?: number
    }
    daily?: {
      temperature_2m_max?: number[]
      temperature_2m_min?: number[]
    }
  }>(url, 7000)

  const cur = data.current
  if (!cur || typeof cur.temperature_2m !== 'number') {
    throw new Error('天气数据暂时不可用')
  }

  const snapshot: WeatherSnapshot = {
    location,
    temperature: Math.round(cur.temperature_2m),
    apparentTemperature: Math.round(cur.apparent_temperature ?? cur.temperature_2m),
    humidity: Math.round(cur.relative_humidity_2m ?? 0),
    windSpeed: Math.round(cur.wind_speed_10m ?? 0),
    weatherCode: cur.weather_code ?? 0,
    tempMin: Math.round(data.daily?.temperature_2m_min?.[0] ?? cur.temperature_2m),
    tempMax: Math.round(data.daily?.temperature_2m_max?.[0] ?? cur.temperature_2m),
    isDay: cur.is_day !== 0,
    updatedAt: new Date().toISOString()
  }
  saveCachedWeather(snapshot)
  return snapshot
}
