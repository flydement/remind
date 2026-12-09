import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  Droplets,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Wind,
  X
} from 'lucide-react'
import { pad2, weekdayCn } from '@shared/time'
import {
  describeWeatherCode,
  detectLocationAuto,
  detectLocationByIp,
  fetchWeatherForLocation,
  loadCachedWeather,
  loadSavedLocation,
  PRESET_CITIES,
  saveLocation,
  searchCities,
  type WeatherLocation,
  type WeatherSnapshot
} from '../utils/weather'

function dayPeriodLabel(hour: number): string {
  if (hour < 6) return '凌晨'
  if (hour < 9) return '清晨'
  if (hour < 12) return '上午'
  if (hour < 14) return '午间'
  if (hour < 18) return '下午'
  if (hour < 20) return '傍晚'
  return '夜晚'
}

export default function DateWeatherWidget() {
  const [clockNow, setClockNow] = useState<Date>(() => new Date())
  const [weather, setWeather] = useState<WeatherSnapshot | null>(() => {
    const saved = loadSavedLocation()
    return loadCachedWeather(saved)
  })
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [cityQuery, setCityQuery] = useState('')
  const [cityResults, setCityResults] = useState<WeatherLocation[]>(PRESET_CITIES)
  const [searchingCity, setSearchingCity] = useState(false)
  const [locatingGps, setLocatingGps] = useState(false)
  const pickerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const loadWeather = useCallback(async (explicitLoc?: WeatherLocation, forceRefresh = false) => {
    setLoading(true)
    setErrorMsg(null)
    try {
      let target = explicitLoc ?? loadSavedLocation()
      if (!target) {
        target = await detectLocationByIp()
        saveLocation(target)
      }
      if (!forceRefresh) {
        const cached = loadCachedWeather(target)
        if (cached) {
          setWeather(cached)
          setLoading(false)
          return
        }
      }
      const snap = await fetchWeatherForLocation(target)
      setWeather(snap)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '天气获取失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadWeather(undefined, false)
    const refreshId = window.setInterval(() => {
      void loadWeather(undefined, true)
    }, 30 * 60 * 1000)
    return () => window.clearInterval(refreshId)
  }, [loadWeather])

  useEffect(() => {
    if (!pickerOpen) return
    const onDown = (e: MouseEvent): void => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [pickerOpen])

  const handleSelectCity = (loc: WeatherLocation): void => {
    saveLocation(loc)
    setPickerOpen(false)
    setCityQuery('')
    setCityResults(PRESET_CITIES)
    void loadWeather(loc, true)
  }

  const handleSearchCity = async (): Promise<void> => {
    const q = cityQuery.trim()
    if (!q) {
      setCityResults(PRESET_CITIES)
      return
    }
    setSearchingCity(true)
    try {
      const list = await searchCities(q)
      setCityResults(list)
    } finally {
      setSearchingCity(false)
    }
  }

  const handleGpsLocate = async (): Promise<void> => {
    setLocatingGps(true)
    setErrorMsg(null)
    try {
      const loc = await detectLocationAuto()
      saveLocation(loc)
      setPickerOpen(false)
      await loadWeather(loc, true)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '定位失败，可手动搜索城市')
    } finally {
      setLocatingGps(false)
    }
  }

  const hh = pad2(clockNow.getHours())
  const mm = pad2(clockNow.getMinutes())
  const ss = pad2(clockNow.getSeconds())
  const dateText = `${clockNow.getFullYear()}年${clockNow.getMonth() + 1}月${clockNow.getDate()}日`
  const weekText = `星期${weekdayCn(clockNow)}`
  const periodText = dayPeriodLabel(clockNow.getHours())

  const desc = weather ? describeWeatherCode(weather.weatherCode, weather.isDay) : null

  return (
    <div className="card date-weather-bar" ref={pickerRef}>
      <div className="dw-clock-side">
        <div className="dw-time-row">
          <span className="dw-clock" aria-label="当前时间">
            {hh}:{mm}
            <small>:{ss}</small>
          </span>
          <span className="dw-period-pill">{periodText}</span>
        </div>
        <div className="dw-date-row">
          <span>{dateText}</span>
          <span className="dw-dot">·</span>
          <span>{weekText}</span>
        </div>
      </div>

      <div className="dw-divider" aria-hidden="true" />

      <div className="dw-weather-side">
        {weather && desc ? (
          <div className="dw-weather-main">
            <span className="dw-weather-emoji" aria-hidden="true">
              {desc.emoji}
            </span>
            <div className="dw-weather-info">
              <div className="dw-weather-top">
                <b className="dw-temp">{weather.temperature}°C</b>
                <span className="dw-cond">{desc.label}</span>
                <span className="dw-range">
                  {weather.tempMin}° ~ {weather.tempMax}°
                </span>
              </div>
              <div className="dw-weather-meta">
                <span>
                  <Droplets size={12} /> {weather.humidity}%
                </span>
                <span>
                  <Wind size={12} /> {weather.windSpeed} km/h
                </span>
                <span className="dw-tip-text">{desc.tip}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="dw-weather-main">
            <span className="dw-weather-emoji" aria-hidden="true">
              ⛅
            </span>
            <div className="dw-weather-info">
              <div className="dw-weather-top">
                <span className="dw-cond">{loading ? '正在获取当地天气…' : errorMsg || '暂未获取天气'}</span>
              </div>
              <div className="dw-weather-meta">
                <span>点击右侧切换城市或刷新重试</span>
              </div>
            </div>
          </div>
        )}

        <div className="dw-actions">
          <button
            type="button"
            className={`dw-city-btn ${pickerOpen ? 'active' : ''}`}
            onClick={() => setPickerOpen((v) => !v)}
            title="切换所在城市"
          >
            <MapPin size={13} />
            <span>{weather?.location.name ?? loadSavedLocation()?.name ?? '选择城市'}</span>
            <ChevronDown size={12} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="重新定位当前位置"
            disabled={locatingGps}
            onClick={() => void handleGpsLocate()}
          >
            <LocateFixed size={14} className={locatingGps ? 'dw-spin' : ''} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="刷新实时天气"
            disabled={loading}
            onClick={() => void loadWeather(weather?.location, true)}
          >
            <RefreshCw size={14} className={loading ? 'dw-spin' : ''} />
          </button>
        </div>
      </div>

      {pickerOpen ? (
        <div className="dw-city-popover" role="dialog" aria-label="选择所在城市">
          <div className="dw-city-pop-head">
            <b>切换所在城市</b>
            <button type="button" className="icon-btn" onClick={() => setPickerOpen(false)} title="关闭">
              <X size={13} />
            </button>
          </div>
          <div className="dw-city-search">
            <Search size={13} className="dw-city-search-icon" />
            <input
              value={cityQuery}
              placeholder="输入城市名（如 广州、苏州、Tokyo）"
              onChange={(e) => setCityQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void handleSearchCity()
                }
              }}
            />
            <button type="button" className="mini-btn" onClick={() => void handleSearchCity()} disabled={searchingCity}>
              {searchingCity ? '搜索中' : '搜索'}
            </button>
          </div>
          <div className="dw-city-grid">
            {cityResults.length > 0 ? (
              cityResults.map((c) => (
                <button
                  key={`${c.name}-${c.lat}-${c.lon}`}
                  type="button"
                  className={`dw-city-chip ${weather?.location.name === c.name ? 'active' : ''}`}
                  onClick={() => handleSelectCity(c)}
                >
                  <span>{c.name}</span>
                  {c.region && c.region !== c.name ? <small>{c.region}</small> : null}
                </button>
              ))
            ) : (
              <div className="muted" style={{ gridColumn: '1 / -1', padding: '6px 2px', fontSize: 12 }}>
                未找到匹配城市，请尝试更完整的城市名称。
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
