import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AppState,
  CustomAppearance,
  NotifyChannel,
  NotifyEvent,
  SavedCustomTheme,
  ThemeMode,
  WorkItem,
  WorkStatus
} from '@shared/types'
import {
  DEFAULT_THEME_VERSION,
  EMPTY_STATE,
  normalizePriority,
  normalizeTheme,
  resolveMigratedTheme,
  resolveNotifyTargets,
  THEME_OPTIONS
} from '@shared/types'
import {
  buildAppearanceCssVars,
  CUSTOM_APPEARANCE_CSS_KEYS,
  sanitizeCustomAppearance,
  sanitizeSavedCustomThemes
} from '@shared/appearance'
import {
  HEALTH_CATALOG_VERSION,
  mergeBuiltinHealth,
  mergeBuiltinQuotes,
  QUOTES_CATALOG_VERSION,
  seedDemoWork,
  seedHealth,
  seedQuotes
} from '@shared/defaults'
import { createId } from '@shared/ids'
import { addDays, isPastDue, isSameDay, nowIso, toLocalDate } from '@shared/time'
import {
  batchPostponeOverdue,
  completeWorkItem,
  isDndActive,
  recordFocusMinutes,
  rolloverRepeats,
  sanitizeInbox,
  snoozeWorkItem,
  tickScheduler
} from '@shared/scheduler'
import { previewNotifyDate } from '@shared/parser'
import { playFocusChime, playNotifyChime, showSystemNotify, unlockNotifySound } from './notify'
import { getThemeLogo } from './themeAssets'

export interface FlashMessage {
  id: string
  title: string
  body: string
  source?: 'work' | 'quote' | 'health' | 'info'
  actionLabel?: string
  onAction?: () => void
}

export interface FocusTimerState {
  active: boolean
  paused: boolean
  mode: 'focus' | 'break'
  totalSeconds: number
  remainingSeconds: number
  workId?: string
}

const IDLE_FOCUS: FocusTimerState = {
  active: false,
  paused: false,
  mode: 'focus',
  totalSeconds: 25 * 60,
  remainingSeconds: 25 * 60
}

const THEME_META_COLOR: Record<ThemeMode, string> = Object.fromEntries(
  THEME_OPTIONS.map((t) => [t.id, t.metaColor])
) as Record<ThemeMode, string>

function fallbackState(): AppState {
  return {
    ...EMPTY_STATE,
    quotes: seedQuotes(),
    quoteSettings: { ...EMPTY_STATE.quoteSettings, catalogVersion: QUOTES_CATALOG_VERSION },
    health: seedHealth(),
    settings: { ...EMPTY_STATE.settings, healthCatalogVersion: HEALTH_CATALOG_VERSION }
  }
}

function hydrate(raw: Partial<AppState> | null | undefined): AppState {
  const base = fallbackState()
  const safe = raw && typeof raw === 'object' ? raw : {}
  const prevCatalog = safe.quoteSettings?.catalogVersion ?? 1
  const rawQuotes = Array.isArray(safe.quotes) && safe.quotes.length ? safe.quotes : base.quotes
  const quotes =
    prevCatalog < QUOTES_CATALOG_VERSION && Array.isArray(safe.quotes) && safe.quotes.length
      ? mergeBuiltinQuotes(rawQuotes).quotes
      : rawQuotes
  const prevHealthCatalog = safe.settings?.healthCatalogVersion ?? 1
  const rawHealth = Array.isArray(safe.health) && safe.health.length ? safe.health : base.health
  const health =
    prevHealthCatalog < HEALTH_CATALOG_VERSION && Array.isArray(safe.health) && safe.health.length
      ? mergeBuiltinHealth(rawHealth).health
      : rawHealth
  const legacyAppearance = sanitizeCustomAppearance(safe.settings?.customAppearance)
  let customThemes = sanitizeSavedCustomThemes(safe.settings?.customThemes)
  let activeCustomThemeId =
    typeof safe.settings?.activeCustomThemeId === 'string' &&
    customThemes.some((c) => c.id === safe.settings?.activeCustomThemeId)
      ? safe.settings.activeCustomThemeId
      : undefined

  // Migrate legacy customAppearance into a named custom theme once so built-in themes stay clean
  if (legacyAppearance && customThemes.length === 0) {
    const migrated: SavedCustomTheme = {
      id: createId('th'),
      name: '我的自定义主题',
      baseTheme: normalizeTheme(safe.settings?.theme),
      appearance: legacyAppearance,
      createdAt: nowIso()
    }
    customThemes = [migrated]
    activeCustomThemeId = migrated.id
  }

  const prevDefaultThemeVersion = safe.settings?.defaultThemeVersion ?? 1

  return {
    ...base,
    ...safe,
    workItems: Array.isArray(safe.workItems)
      ? safe.workItems.map((w) => ({
          ...w,
          tags: Array.isArray(w.tags) ? w.tags : [],
          priority: normalizePriority(w.priority),
          subtasks: Array.isArray(w.subtasks) ? w.subtasks : []
        }))
      : [],
    quotes,
    health,
    quoteSettings: {
      ...base.quoteSettings,
      ...(safe.quoteSettings ?? {}),
      catalogVersion: Math.max(prevCatalog, QUOTES_CATALOG_VERSION)
    },
    settings: {
      ...base.settings,
      ...(safe.settings ?? {}),
      theme: resolveMigratedTheme(safe.settings, Boolean(activeCustomThemeId)),
      defaultThemeVersion: Math.max(prevDefaultThemeVersion, DEFAULT_THEME_VERSION),
      healthCatalogVersion: Math.max(prevHealthCatalog, HEALTH_CATALOG_VERSION),
      customAppearance: undefined,
      customThemes,
      activeCustomThemeId
    },
    reports: Array.isArray(safe.reports) ? safe.reports : [],
    inbox: sanitizeInbox(safe.inbox),
    focusStats: { ...base.focusStats!, ...(safe.focusStats ?? {}) }
  }
}

function mergeWorkItem(s: AppState, item: WorkItem): WorkItem[] {
  const prev = s.workItems.find((w) => w.id === item.id)
  const scheduleChanged = Boolean(
    prev &&
      (prev.dueAt !== item.dueAt ||
        prev.notify.enabled !== item.notify.enabled ||
        prev.notify.advanceDays !== item.notify.advanceDays ||
        prev.notify.time !== item.notify.time ||
        prev.notify.frequency !== item.notify.frequency ||
        JSON.stringify(prev.notify.times ?? []) !== JSON.stringify(item.notify.times ?? []))
  )
  const clean = scheduleChanged
    ? { ...item, notify: { ...item.notify, lastFiredAt: undefined, snoozedUntil: undefined } }
    : item
  const exists = s.workItems.some((w) => w.id === item.id)
  return exists ? s.workItems.map((w) => (w.id === item.id ? clean : w)) : [clean, ...s.workItems]
}

export function useAppState() {
  const [state, setState] = useState<AppState>(fallbackState)
  const [ready, setReady] = useState(false)
  const [now, setNow] = useState<Date>(() => new Date())
  const [flash, setFlash] = useState<FlashMessage | null>(null)
  const [reminderQueue, setReminderQueue] = useState<NotifyEvent[]>([])
  const reminderQueueRef = useRef(reminderQueue)
  reminderQueueRef.current = reminderQueue
  const [focusTimer, setFocusTimer] = useState<FocusTimerState>(IDLE_FOCUS)
  const focusTimerRef = useRef(focusTimer)
  focusTimerRef.current = focusTimer
  const focusEndAtRef = useRef<number | null>(null)
  const defaultFaviconRef = useRef<string | null>(null)
  const lastStorageRawRef = useRef<string | null>(null)
  const [notifyPerm, setNotifyPerm] = useState<NotificationPermission>(
    typeof Notification === 'undefined' ? 'denied' : Notification.permission
  )
  const stateRef = useRef(state)
  stateRef.current = state

  const customThemes = state.settings.customThemes ?? []
  const activeCustomTheme = state.settings.activeCustomThemeId
    ? customThemes.find((c) => c.id === state.settings.activeCustomThemeId)
    : undefined
  const theme: ThemeMode = activeCustomTheme ? 'slate' : normalizeTheme(state.settings.theme)
  const customAppearance = activeCustomTheme?.appearance

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme

    for (const key of CUSTOM_APPEARANCE_CSS_KEYS) {
      root.style.removeProperty(key)
    }
    const vars = buildAppearanceCssVars(customAppearance, theme)
    for (const [key, val] of Object.entries(vars)) {
      root.style.setProperty(key, val)
    }

    if (customAppearance?.bgImage) {
      root.dataset.hasBg = '1'
    } else {
      delete root.dataset.hasBg
    }

    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', customAppearance?.accentColor ?? THEME_META_COLOR[theme])
    }

    const activeIcon = customAppearance?.logoImage || getThemeLogo(theme)
    const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (favicon) {
      if (defaultFaviconRef.current === null) {
        defaultFaviconRef.current = favicon.getAttribute('href') ?? ''
      }
      favicon.href = activeIcon || defaultFaviconRef.current
    }
    const appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
    if (appleIcon && activeIcon) {
      appleIcon.href = activeIcon
    }
  }, [theme, customAppearance])

  useEffect(() => {
    const syncNow = (): void => setNow(new Date())
    const id = window.setInterval(syncNow, 30_000)
    const onVisible = (): void => {
      if (!document.hidden) syncNow()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const pushReminders = useCallback((events: NotifyEvent[]) => {
    const modals = events.filter((e) => e.modal)
    if (!modals.length) return
    setReminderQueue((q) => {
      const next = [...q]
      for (const ev of modals) {
        if (ev.workId) {
          const idx = next.findIndex((x) => x.workId === ev.workId)
          if (idx >= 0) {
            next[idx] = ev
            continue
          }
        }
        next.push(ev)
      }
      return next
    })
  }, [])

  const persist = useCallback(async (next: AppState) => {
    stateRef.current = next
    setState(next)
    if (window.rian) {
      await window.rian.setState(next)
    } else {
      try {
        const serialized = JSON.stringify(next)
        localStorage.setItem('rian-state', serialized)
        lastStorageRawRef.current = serialized
      } catch {
        setFlash({
          id: createId('fl'),
          title: '本地存储空间不足',
          body: '图片体积可能偏大，建议使用较小的图片或改用图片链接。',
          source: 'info'
        })
      }
    }
  }, [])

  const patch = useCallback(
    (fn: (s: AppState) => AppState) => {
      const next = fn(stateRef.current)
      if (next !== stateRef.current) {
        void persist(next)
      }
    },
    [persist]
  )

  const dismissReminder = useCallback(() => {
    const active = reminderQueueRef.current[0]
    setReminderQueue((q) => q.slice(1))
    if (!active) return
    patch((s) => {
      const hasUnread = s.inbox.some((n) => n.id === active.id && !n.read)
      if (!hasUnread) return s
      return {
        ...s,
        inbox: s.inbox.map((n) => (n.id === active.id ? { ...n, read: true } : n))
      }
    })
  }, [patch])

  const setTheme = useCallback(
    (nextTheme: ThemeMode) => {
      patch((s) => ({
        ...s,
        settings: {
          ...s.settings,
          theme: nextTheme,
          activeCustomThemeId: undefined,
          customAppearance: undefined
        }
      }))
    },
    [patch]
  )

  const selectCustomTheme = useCallback(
    (id: string) => {
      patch((s) => {
        const found = (s.settings.customThemes ?? []).find((c) => c.id === id)
        if (!found) return s
        return {
          ...s,
          settings: {
            ...s.settings,
            activeCustomThemeId: found.id,
            customAppearance: undefined
          }
        }
      })
    },
    [patch]
  )

  const saveCustomTheme = useCallback(
    (payload: { id?: string; name: string; appearance: CustomAppearance }): SavedCustomTheme | null => {
      const cleaned = sanitizeCustomAppearance(payload.appearance)
      const safeAppearance: CustomAppearance = cleaned ?? { accentColor: '#2563eb' }
      const existingList = stateRef.current.settings.customThemes ?? []
      const cleanName = payload.name.trim().slice(0, 24) || `自定义主题 ${existingList.length + 1}`
      const isEdit = Boolean(payload.id && existingList.some((c) => c.id === payload.id))
      const saved: SavedCustomTheme = {
        id: isEdit ? payload.id! : createId('th'),
        name: cleanName,
        appearance: safeAppearance,
        createdAt: isEdit
          ? (existingList.find((c) => c.id === payload.id)?.createdAt ?? nowIso())
          : nowIso()
      }
      patch((s) => {
        const list = s.settings.customThemes ?? []
        const nextList = isEdit ? list.map((c) => (c.id === saved.id ? saved : c)) : [...list, saved]
        return {
          ...s,
          settings: {
            ...s.settings,
            customThemes: nextList,
            activeCustomThemeId: saved.id,
            customAppearance: undefined
          }
        }
      })
      setFlash({
        id: createId('fl'),
        title: isEdit ? `已更新自定义主题「${saved.name}」` : `已保存自定义主题「${saved.name}」`,
        body: '已立即应用该自定义主题，原有内置主题保持不变。',
        source: 'info'
      })
      return saved
    },
    [patch]
  )

  const deleteCustomTheme = useCallback(
    (id: string) => {
      const target = (stateRef.current.settings.customThemes ?? []).find((c) => c.id === id)
      if (!target) return
      patch((s) => {
        const nextList = (s.settings.customThemes ?? []).filter((c) => c.id !== id)
        const wasActive = s.settings.activeCustomThemeId === id
        return {
          ...s,
          settings: {
            ...s.settings,
            customThemes: nextList,
            activeCustomThemeId: wasActive ? undefined : s.settings.activeCustomThemeId
          }
        }
      })
      setFlash({
        id: createId('fl'),
        title: `已删除自定义主题「${target.name}」`,
        body: '相关内置主题不受影响。',
        source: 'info'
      })
    },
    [patch]
  )

  const updateAppearance = useCallback(
    (partial: Partial<CustomAppearance>) => {
      patch((s) => {
        const activeId = s.settings.activeCustomThemeId
        if (!activeId) return s
        const list = s.settings.customThemes ?? []
        const target = list.find((c) => c.id === activeId)
        if (!target) return s
        const merged: CustomAppearance = { ...target.appearance, ...partial }
        for (const [k, v] of Object.entries(partial)) {
          if (v === undefined || v === '') {
            delete merged[k as keyof CustomAppearance]
          }
        }
        const cleaned = sanitizeCustomAppearance(merged) ?? {}
        return {
          ...s,
          settings: {
            ...s.settings,
            customThemes: list.map((c) => (c.id === activeId ? { ...c, appearance: cleaned } : c))
          }
        }
      })
    },
    [patch]
  )

  const resetAppearance = useCallback(() => {
    patch((s) => ({
      ...s,
      settings: {
        ...s.settings,
        activeCustomThemeId: undefined,
        customAppearance: undefined
      }
    }))
    setFlash({
      id: createId('fl'),
      title: '已切换回内置主题默认外观',
      body: '您保存的自定义主题仍保留在主题列表中。',
      source: 'info'
    })
  }, [patch])

  const setDndMinutes = useCallback(
    (minutes: number) => {
      const dndUntil =
        minutes > 0 ? new Date(Date.now() + minutes * 60_000).toISOString() : undefined
      patch((s) => ({ ...s, settings: { ...s.settings, dndUntil } }))
      setFlash({
        id: createId('fl'),
        title: minutes > 0 ? `已开启勿扰模式（${minutes} 分钟）` : '已退出勿扰模式',
        body: minutes > 0 ? '勿扰期间将暂停自动弹窗与提示音，可随时恢复。' : '定时通知与提醒已恢复正常。',
        source: 'info'
      })
    },
    [patch]
  )

  const snoozeReminder = useCallback(
    (workId: string, minutes: number) => {
      patch((s) => snoozeWorkItem(s, workId, minutes))
      dismissReminder()
    },
    [patch, dismissReminder]
  )

  const completeReminder = useCallback(
    (workId: string) => {
      patch((s) => completeWorkItem(s, workId))
      dismissReminder()
    },
    [patch, dismissReminder]
  )

  const getRendererNotifyTargets = useCallback((channel?: NotifyChannel) => {
    const isForeground =
      !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus())
    const canSystem =
      Boolean(window.rian) || (typeof Notification !== 'undefined' && Notification.permission === 'granted')
    const raw = resolveNotifyTargets(channel, isForeground)
    return {
      system: raw.system && canSystem,
      inApp: raw.inApp || (raw.system && !canSystem)
    }
  }, [])

  const announce = useCallback(
    (ev: NotifyEvent, system = true) => {
      if (ev.modal) {
        pushReminders([ev])
        playNotifyChime(stateRef.current.settings.sound)
        return
      }
      const targets = system
        ? getRendererNotifyTargets(stateRef.current.settings.notifyChannel)
        : { inApp: true, system: false }
      if (targets.inApp) {
        setFlash({ id: ev.id, title: ev.title, body: ev.body, source: ev.source })
        playNotifyChime(stateRef.current.settings.sound)
      }
      const next = { ...stateRef.current, inbox: [ev, ...stateRef.current.inbox].slice(0, 100) }
      void persist(next)
      if (targets.system) void showSystemNotify(ev, stateRef.current.settings.sound)
    },
    [persist, pushReminders, getRendererNotifyTargets]
  )

  // Wall-clock accurate Focus / Pomodoro timer
  const startFocus = useCallback(
    (minutes?: number, workId?: string, mode: 'focus' | 'break' = 'focus') => {
      unlockNotifySound()
      const mins = Math.max(1, minutes ?? stateRef.current.settings.focusMinutesDefault ?? 25)
      const totalSeconds = mins * 60
      focusEndAtRef.current = Date.now() + totalSeconds * 1000
      setFocusTimer({
        active: true,
        paused: false,
        mode,
        totalSeconds,
        remainingSeconds: totalSeconds,
        workId
      })
      if (mode === 'focus' && workId) {
        patch((s) => ({
          ...s,
          workItems: s.workItems.map((w) =>
            w.id === workId && w.status === 'todo'
              ? { ...w, status: 'doing', updatedAt: nowIso() }
              : w
          )
        }))
      }
    },
    [patch]
  )

  const pauseResumeFocus = useCallback(() => {
    setFocusTimer((prev) => {
      if (!prev.active) return prev
      if (!prev.paused) {
        const rem = focusEndAtRef.current
          ? Math.max(1, Math.round((focusEndAtRef.current - Date.now()) / 1000))
          : prev.remainingSeconds
        focusEndAtRef.current = null
        return { ...prev, paused: true, remainingSeconds: rem }
      }
      focusEndAtRef.current = Date.now() + prev.remainingSeconds * 1000
      return { ...prev, paused: false }
    })
  }, [])

  const extendFocus = useCallback((extraMinutes = 5) => {
    const addSec = Math.max(1, extraMinutes) * 60
    setFocusTimer((prev) => {
      if (!prev.active) return prev
      if (!prev.paused && focusEndAtRef.current) {
        focusEndAtRef.current += addSec * 1000
      }
      return {
        ...prev,
        totalSeconds: prev.totalSeconds + addSec,
        remainingSeconds: prev.remainingSeconds + addSec
      }
    })
  }, [])

  const stopFocus = useCallback(() => {
    const cur = focusTimerRef.current
    const endAt = focusEndAtRef.current
    focusEndAtRef.current = null
    setFocusTimer(IDLE_FOCUS)

    if (!cur.active || cur.mode !== 'focus') return
    const rem = !cur.paused && endAt ? Math.max(0, Math.round((endAt - Date.now()) / 1000)) : cur.remainingSeconds
    const elapsedSec = Math.max(0, cur.totalSeconds - rem)
    const elapsedMins = Math.floor(elapsedSec / 60)
    if (elapsedMins >= 1) {
      const updated = recordFocusMinutes(stateRef.current, elapsedMins, cur.workId)
      void persist(updated)
      const workTitle = cur.workId ? stateRef.current.workItems.find((w) => w.id === cur.workId)?.title : undefined
      setFlash({
        id: createId('fl'),
        title: workTitle ? `已结束专注 · ${workTitle}` : '已结束本次专注',
        body: `已为你记录本次专注时长 ${elapsedMins} 分钟。`,
        source: 'work'
      })
    }
  }, [persist])

  useEffect(() => {
    if (!focusTimer.active || focusTimer.paused) return
    const tickFocus = (): void => {
      const endAt = focusEndAtRef.current
      if (!endAt) return
      const rem = Math.max(0, Math.ceil((endAt - Date.now()) / 1000))
      if (rem > 0) {
        setFocusTimer((prev) => (prev.remainingSeconds === rem ? prev : { ...prev, remainingSeconds: rem }))
        return
      }
      // Completed!
      focusEndAtRef.current = null
      const mins = Math.max(1, Math.round(focusTimer.totalSeconds / 60))
      const finishedMode = focusTimer.mode
      const targetWorkId = focusTimer.workId
      const workTitle = targetWorkId
        ? stateRef.current.workItems.find((w) => w.id === targetWorkId)?.title
        : undefined
      setFocusTimer(IDLE_FOCUS)
      playFocusChime(stateRef.current.settings.sound)

      if (finishedMode === 'focus') {
        const updated = recordFocusMinutes(stateRef.current, mins, targetWorkId)
        const ev: NotifyEvent = {
          id: createId('nt'),
          at: nowIso(),
          title: workTitle ? `专注完成 · ${workTitle}` : `已完成 ${mins} 分钟专注`,
          body: '起来活动一下眼睛和肩膀，休息 5 分钟再继续吧。',
          source: 'work',
          read: false,
          workId: targetWorkId
        }
        const withInbox = { ...updated, inbox: [ev, ...updated.inbox].slice(0, 100) }
        void persist(withInbox)
        const targets = getRendererNotifyTargets(stateRef.current.settings.notifyChannel)
        if (targets.system) void showSystemNotify(ev, stateRef.current.settings.sound)
        if (targets.inApp) {
          setFlash({
            id: ev.id,
            title: ev.title,
            body: ev.body,
            source: 'work',
            actionLabel: '休息 5 分钟',
            onAction: () => startFocus(5, undefined, 'break')
          })
        }
      } else {
        const ev: NotifyEvent = {
          id: createId('nt'),
          at: nowIso(),
          title: '休息结束',
          body: '状态回满，随时开启下一段专注。',
          source: 'health',
          read: false
        }
        announce(ev, true)
      }
    }
    const id = window.setInterval(tickFocus, 500)
    return () => window.clearInterval(id)
  }, [focusTimer.active, focusTimer.paused, focusTimer.totalSeconds, focusTimer.mode, focusTimer.workId, persist, announce, startFocus, getRendererNotifyTargets])

  useEffect(() => {
    if (!flash) return
    const id = window.setTimeout(() => setFlash(null), 7000)
    return () => window.clearTimeout(id)
  }, [flash])

  useEffect(() => {
    let unsub = (): void => undefined
    const boot = async (): Promise<void> => {
      if (window.rian) {
        const remote = await window.rian.getState()
        const hydrated = hydrate(remote)
        stateRef.current = hydrated
        setState(hydrated)
        setNotifyPerm('granted')
        unsub = window.rian.onEvent(({ state: next, events }) => {
          const synced = hydrate(next)
          stateRef.current = synced
          setState(synced)
          const firstToast = events.find((ev) => !ev.modal)
          if (firstToast) {
            setFlash({
              id: firstToast.id,
              title: firstToast.title,
              body: firstToast.body,
              source: firstToast.source
            })
            playNotifyChime(synced.settings.sound)
          }
        })
      } else {
        const raw = localStorage.getItem('rian-state')
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as Partial<AppState>
            const hydrated = hydrate(parsed)
            stateRef.current = hydrated
            setState(hydrated)
            if (
              (parsed.quoteSettings?.catalogVersion ?? 1) < QUOTES_CATALOG_VERSION ||
              (parsed.settings?.healthCatalogVersion ?? 1) < HEALTH_CATALOG_VERSION ||
              (parsed.settings?.defaultThemeVersion ?? 1) < DEFAULT_THEME_VERSION
            ) {
              const upgraded = JSON.stringify(hydrated)
              localStorage.setItem('rian-state', upgraded)
              lastStorageRawRef.current = upgraded
            } else {
              lastStorageRawRef.current = raw
            }
          } catch {
            const fb = fallbackState()
            stateRef.current = fb
            setState(fb)
          }
        }
        if (typeof Notification !== 'undefined') setNotifyPerm(Notification.permission)
        const onStorage = (e: StorageEvent): void => {
          if (e.key !== 'rian-state' || !e.newValue) return
          try {
            const synced = hydrate(JSON.parse(e.newValue) as AppState)
            lastStorageRawRef.current = e.newValue
            stateRef.current = synced
            setState(synced)
          } catch {
            // ignore corrupted cross-tab payload
          }
        }
        window.addEventListener('storage', onStorage)
        unsub = () => window.removeEventListener('storage', onStorage)
      }
      setReady(true)
    }
    void boot()
    return () => unsub()
  }, [])

  useEffect(() => {
    if (!ready || window.rian) return
    const tick = (): void => {
      try {
        const latestRaw = localStorage.getItem('rian-state')
        if (latestRaw && latestRaw !== lastStorageRawRef.current) {
          const synced = hydrate(JSON.parse(latestRaw) as Partial<AppState>)
          lastStorageRawRef.current = latestRaw
          stateRef.current = synced
          setState(synced)
        }
      } catch {
        // fallback to in-memory stateRef
      }
      const current = stateRef.current
      const rolled = rolloverRepeats(current)
      const { state: next, events } = tickScheduler(rolled)
      if (!events.length && next === current) return
      void persist(next)
      if (!events.length) return
      const hasModal = events.some((ev) => ev.modal)
      pushReminders(events)
      const targets = getRendererNotifyTargets(next.settings.notifyChannel)
      let playedChime = false
      for (const ev of events) {
        if (!ev.modal && targets.system) {
          void showSystemNotify(ev, next.settings.sound)
          playedChime = true
        }
      }
      const firstToast = events.find((ev) => !ev.modal)
      if (firstToast && targets.inApp) {
        setFlash({
          id: firstToast.id,
          title: firstToast.title,
          body: firstToast.body,
          source: firstToast.source
        })
        if (!playedChime) {
          playNotifyChime(next.settings.sound)
          playedChime = true
        }
      }
      if (hasModal && !playedChime) {
        playNotifyChime(next.settings.sound)
      }
    }
    const wait = window.setTimeout(tick, 1200)
    const id = window.setInterval(tick, 20_000)
    const onVisible = (): void => {
      if (!document.hidden) tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(wait)
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [ready, persist, pushReminders, getRendererNotifyTargets])

  const enableNotifications = useCallback(async (): Promise<boolean> => {
    if (window.rian) {
      setNotifyPerm('granted')
      announce({
        id: createId('nt'),
        at: nowIso(),
        title: '通知已就绪',
        body: '到点将在系统托盘弹出提醒。',
        source: 'health',
        read: false
      })
      return true
    }
    if (typeof Notification === 'undefined') return false
    const perm = await Notification.requestPermission()
    setNotifyPerm(perm)
    if (perm !== 'granted') return false
    unlockNotifySound()
    announce({
      id: createId('nt'),
      at: nowIso(),
      title: '浏览器通知已启用',
      body: '保持当前标签页开启即可在后台接收准点系统提醒。',
      source: 'health',
      read: false
    })
    return true
  }, [announce])

  const testNotify = useCallback(() => {
    unlockNotifySound()
    announce({
      id: createId('nt'),
      at: nowIso(),
      title: '广晟工作助手 · 通道正常',
      body: '系统通知与声音提醒测试通过，工作项将按设定计划准时推送。',
      source: 'health',
      read: false
    })
  }, [announce])

  const upsertWork = useCallback(
    (item: WorkItem) => {
      patch((s) => ({ ...s, workItems: mergeWorkItem(s, item) }))
    },
    [patch]
  )

  const setWorkStatus = useCallback(
    (workId: string, status: WorkStatus) => {
      if (status === 'done') {
        const target = stateRef.current.workItems.find((w) => w.id === workId)
        if (!target || target.status === 'done') return
        const prevItems = stateRef.current.workItems
        patch((s) => completeWorkItem(s, workId))
        setFlash({
          id: createId('fl'),
          title: `已完成「${target.title}」`,
          body:
            target.repeat !== 'none'
              ? '已自动排期下一周期循环事项，误点可撤销。'
              : '已归档至已完成列表，误点可随时撤销。',
          source: 'work',
          actionLabel: '撤销',
          onAction: () => {
            patch((s) => ({ ...s, workItems: prevItems }))
            setFlash(null)
          }
        })
      } else {
        patch((s) => ({
          ...s,
          workItems: s.workItems.map((item) =>
            item.id === workId
              ? { ...item, status, completedAt: undefined, updatedAt: nowIso() }
              : item
          )
        }))
      }
    },
    [patch]
  )

  const toggleWork = useCallback(
    (w: WorkItem) => {
      setWorkStatus(w.id, w.status !== 'done' ? 'done' : 'todo')
    },
    [setWorkStatus]
  )

  const togglePinWork = useCallback(
    (workId: string) => {
      patch((s) => ({
        ...s,
        workItems: s.workItems.map((w) =>
          w.id === workId ? { ...w, pinned: !w.pinned, updatedAt: nowIso() } : w
        )
      }))
    },
    [patch]
  )

  const toggleSubtask = useCallback(
    (workId: string, subtaskId: string) => {
      patch((s) => ({
        ...s,
        workItems: s.workItems.map((w) => {
          if (w.id !== workId || !w.subtasks) return w
          return {
            ...w,
            updatedAt: nowIso(),
            subtasks: w.subtasks.map((st) => (st.id === subtaskId ? { ...st, done: !st.done } : st))
          }
        })
      }))
    },
    [patch]
  )

  const addSubtask = useCallback(
    (workId: string, title: string) => {
      const clean = title.trim()
      if (!clean) return
      patch((s) => ({
        ...s,
        workItems: s.workItems.map((w) =>
          w.id === workId
            ? {
                ...w,
                updatedAt: nowIso(),
                subtasks: [...(w.subtasks ?? []), { id: createId('st'), title: clean, done: false }]
              }
            : w
        )
      }))
    },
    [patch]
  )

  const deleteWork = useCallback(
    (workId: string) => {
      const target = stateRef.current.workItems.find((x) => x.id === workId)
      if (!target) return
      const prevItems = stateRef.current.workItems
      patch((s) => ({ ...s, workItems: s.workItems.filter((x) => x.id !== workId) }))
      setFlash({
        id: createId('fl'),
        title: `已删除「${target.title}」`,
        body: '如需恢复可点击撤销。',
        source: 'info',
        actionLabel: '撤销',
        onAction: () => {
          patch((s) => ({ ...s, workItems: prevItems }))
          setFlash(null)
        }
      })
    },
    [patch]
  )

  const clearCompletedWork = useCallback(() => {
    const prevItems = stateRef.current.workItems
    const doneCount = prevItems.filter((w) => w.status === 'done').length
    if (!doneCount) return
    patch((s) => ({ ...s, workItems: s.workItems.filter((w) => w.status !== 'done') }))
    setFlash({
      id: createId('fl'),
      title: `已归档清理 ${doneCount} 项已完成事项`,
      body: '误操作可随时点击撤销恢复。',
      source: 'info',
      actionLabel: '撤销',
      onAction: () => {
        patch((s) => ({ ...s, workItems: prevItems }))
        setFlash(null)
      }
    })
  }, [patch])

  const postponeOverdue = useCallback(
    (days = 1) => {
      const prevItems = stateRef.current.workItems
      const { state: next, count } = batchPostponeOverdue(stateRef.current, days)
      if (!count) return
      void persist(next)
      setFlash({
        id: createId('fl'),
        title: `已顺延 ${count} 项逾期工作`,
        body: days === 0 ? '截止时间已统一调整至今天 18:00。' : `截止时间已统一顺延至 ${days} 天后。`,
        source: 'work',
        actionLabel: '撤销',
        onAction: () => {
          patch((s) => ({ ...s, workItems: prevItems }))
          setFlash(null)
        }
      })
    },
    [persist, patch]
  )

  const batchCompleteWork = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids)
      const prevItems = stateRef.current.workItems
      let nextState = stateRef.current
      let count = 0
      for (const w of prevItems) {
        if (idSet.has(w.id) && w.status !== 'done') {
          nextState = completeWorkItem(nextState, w.id)
          count++
        }
      }
      if (!count) return
      void persist(nextState)
      setFlash({
        id: createId('fl'),
        title: `已批量完成 ${count} 项工作`,
        body: '相关循环事项已自动生成下一周期计划。',
        source: 'work',
        actionLabel: '撤销',
        onAction: () => {
          patch((s) => ({ ...s, workItems: prevItems }))
          setFlash(null)
        }
      })
    },
    [persist, patch]
  )

  const batchPostponeWork = useCallback(
    (ids: string[], days = 1) => {
      const idSet = new Set(ids)
      const prevItems = stateRef.current.workItems
      const nowRef = new Date()
      const at = nowIso()
      let count = 0
      const updated = prevItems.map((w) => {
        if (!idSet.has(w.id) || w.status === 'done') return w
        count++
        const baseDay = isPastDue(w.dueAt, nowRef)
          ? new Date(nowRef.getFullYear(), nowRef.getMonth(), nowRef.getDate(), 18, 0, 0, 0)
          : new Date(w.dueAt)
        return {
          ...w,
          dueAt: addDays(baseDay, Math.max(1, days)).toISOString(),
          updatedAt: at,
          notify: { ...w.notify, lastFiredAt: undefined, snoozedUntil: undefined }
        }
      })
      if (!count) return
      patch((s) => ({ ...s, workItems: updated }))
      setFlash({
        id: createId('fl'),
        title: `已批量顺延 ${count} 项工作`,
        body: `截止日期已顺延 ${days} 天。`,
        source: 'work',
        actionLabel: '撤销',
        onAction: () => {
          patch((s) => ({ ...s, workItems: prevItems }))
          setFlash(null)
        }
      })
    },
    [patch]
  )

  const batchSetPriority = useCallback(
    (ids: string[], priority: 'high' | 'normal') => {
      const idSet = new Set(ids)
      const prevItems = stateRef.current.workItems
      const at = nowIso()
      let count = 0
      const updated = prevItems.map((w) => {
        if (!idSet.has(w.id)) return w
        count++
        return { ...w, priority, updatedAt: at }
      })
      if (!count) return
      patch((s) => ({ ...s, workItems: updated }))
      setFlash({
        id: createId('fl'),
        title: `已将 ${count} 项标为「${priority === 'high' ? '重点优先' : '一般工作'}」`,
        body: '可随时点击右侧撤销恢复。',
        source: 'work',
        actionLabel: '撤销',
        onAction: () => {
          patch((s) => ({ ...s, workItems: prevItems }))
          setFlash(null)
        }
      })
    },
    [patch]
  )

  const batchDeleteWork = useCallback(
    (ids: string[]) => {
      const idSet = new Set(ids)
      const prevItems = stateRef.current.workItems
      const remaining = prevItems.filter((w) => !idSet.has(w.id))
      const removed = prevItems.length - remaining.length
      if (!removed) return
      patch((s) => ({ ...s, workItems: remaining }))
      setFlash({
        id: createId('fl'),
        title: `已批量删除 ${removed} 项工作`,
        body: '误删可点击右侧撤销恢复全部事项。',
        source: 'info',
        actionLabel: '撤销',
        onAction: () => {
          patch((s) => ({ ...s, workItems: prevItems }))
          setFlash(null)
        }
      })
    },
    [patch]
  )

  const deleteReport = useCallback(
    (reportId: string) => {
      const target = stateRef.current.reports.find((r) => r.id === reportId)
      if (!target) return
      const prevReports = stateRef.current.reports
      patch((s) => ({ ...s, reports: s.reports.filter((r) => r.id !== reportId) }))
      setFlash({
        id: createId('fl'),
        title: `已移除归档「${target.title}」`,
        body: '仍可随时重新汇总该期报告，或点击撤销恢复。',
        source: 'info',
        actionLabel: '撤销',
        onAction: () => {
          patch((s) => ({ ...s, reports: prevReports }))
          setFlash(null)
        }
      })
    },
    [patch]
  )

  const loadDemoWork = useCallback(() => {
    const demo = seedDemoWork(new Date())
    patch((s) => ({ ...s, workItems: [...demo, ...s.workItems] }))
    setFlash({
      id: createId('fl'),
      title: `已导入 ${demo.length} 条体验示例`,
      body: '可直接体验子步骤勾选、看板拖拽、周月报汇总与 Excel 台账导出。',
      source: 'work'
    })
  }, [patch])

  const postponeWorkItem = useCallback(
    (workId: string, days = 1) => {
      const target = stateRef.current.workItems.find((w) => w.id === workId)
      if (!target || target.status === 'done') return
      const prevDue = target.dueAt
      const nowRef = new Date()
      const baseDay = isPastDue(target.dueAt, nowRef)
        ? new Date(nowRef.getFullYear(), nowRef.getMonth(), nowRef.getDate(), 18, 0, 0, 0)
        : new Date(target.dueAt)
      const nextDue = addDays(baseDay, Math.max(1, days)).toISOString()
      const at = nowIso()
      patch((s) => ({
        ...s,
        workItems: s.workItems.map((w) =>
          w.id === workId
            ? {
                ...w,
                dueAt: nextDue,
                updatedAt: at,
                notify: { ...w.notify, lastFiredAt: undefined, snoozedUntil: undefined }
              }
            : w
        )
      }))
      setFlash({
        id: createId('fl'),
        title: `已顺延「${target.title}」`,
        body: `新截止日期：${toLocalDate(new Date(nextDue))}。`,
        source: 'work',
        actionLabel: '撤销',
        onAction: () => {
          patch((s) => ({
            ...s,
            workItems: s.workItems.map((w) => (w.id === workId ? { ...w, dueAt: prevDue } : w))
          }))
          setFlash(null)
        }
      })
    },
    [patch]
  )

  const rescheduleWorkItem = useCallback(
    (workId: string, targetDate: Date) => {
      const target = stateRef.current.workItems.find((w) => w.id === workId)
      if (!target) return
      const targetDayKey = toLocalDate(targetDate)
      if (toLocalDate(new Date(target.dueAt)) === targetDayKey) return
      const prevDue = target.dueAt
      const nextDue = new Date(
        targetDate.getFullYear(),
        targetDate.getMonth(),
        targetDate.getDate(),
        18,
        0,
        0,
        0
      ).toISOString()
      const at = nowIso()
      patch((s) => ({
        ...s,
        workItems: s.workItems.map((w) =>
          w.id === workId
            ? {
                ...w,
                dueAt: nextDue,
                updatedAt: at,
                notify: { ...w.notify, lastFiredAt: undefined, snoozedUntil: undefined }
              }
            : w
        )
      }))
      setFlash({
        id: createId('fl'),
        title: `已改期「${target.title}」`,
        body: `截止日期已调整为 ${targetDayKey}。`,
        source: 'work',
        actionLabel: '撤销',
        onAction: () => {
          patch((s) => ({
            ...s,
            workItems: s.workItems.map((w) => (w.id === workId ? { ...w, dueAt: prevDue, updatedAt: nowIso() } : w))
          }))
          setFlash(null)
        }
      })
    },
    [patch]
  )

  const shuffleQuote = useCallback(() => {
    const s = stateRef.current.quoteSettings
    const pool = stateRef.current.quotes.filter((q) => q.enabled && s.kinds.includes(q.kind))
    if (!pool.length) return
    const unused = pool.filter((q) => q.id !== s.lastQuoteId)
    const pick = unused[Math.floor(Math.random() * unused.length)] ?? pool[0]
    patch((st) => ({
      ...st,
      quoteSettings: { ...st.quoteSettings, lastQuoteId: pick.id }
    }))
  }, [patch])

  const saveWork = useCallback(
    (item: WorkItem) => {
      const normalized: WorkItem = {
        ...item,
        title: item.title.trim() || '未命名工作项',
        priority: normalizePriority(item.priority),
        tags: item.tags ?? [],
        subtasks: item.subtasks ?? []
      }
      const dueHint = normalized.notify.enabled
        ? `提醒安排：${previewNotifyDate(normalized.dueAt, normalized.notify.advanceDays, normalized.notify.time, normalized.notify.frequency, normalized.notify.times)}。`
        : '已关闭该事项的定时提醒。'
      const ev: NotifyEvent = {
        id: createId('nt'),
        at: nowIso(),
        title: `已保存「${normalized.title}」`,
        body: dueHint,
        source: 'work',
        read: true,
        workId: normalized.id
      }
      patch((s) => ({
        ...s,
        workItems: mergeWorkItem(s, normalized),
        inbox: [ev, ...s.inbox].slice(0, 100)
      }))
      setFlash({ id: ev.id, title: ev.title, body: ev.body, source: 'work' })
    },
    [patch]
  )

  const markInboxRead = useCallback(
    (inboxId: string) => {
      patch((s) => ({
        ...s,
        inbox: s.inbox.map((n) => (n.id === inboxId && !n.read ? { ...n, read: true } : n))
      }))
    },
    [patch]
  )

  const markAllInboxRead = useCallback(() => {
    patch((s) => ({ ...s, inbox: s.inbox.map((n) => (n.read ? n : { ...n, read: true })) }))
  }, [patch])

  const clearInbox = useCallback(() => {
    patch((s) => ({ ...s, inbox: [] }))
  }, [patch])

  const exportState = useCallback((): string => {
    return JSON.stringify(stateRef.current, null, 2)
  }, [])

  const importState = useCallback(
    async (rawJson: string): Promise<{ ok: boolean; message: string }> => {
      try {
        const parsed = JSON.parse(rawJson) as Partial<AppState>
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return { ok: false, message: '备份文件格式不正确（应为 JSON 对象）。' }
        }
        const hasKnownField =
          Array.isArray(parsed.workItems) ||
          Array.isArray(parsed.quotes) ||
          Array.isArray(parsed.health) ||
          Array.isArray(parsed.reports)
        if (!hasKnownField) {
          return { ok: false, message: '未在文件中找到有效的小猫工作助手数据。' }
        }
        const next = hydrate(parsed)
        await persist(next)
        return {
          ok: true,
          message: `已导入 ${next.workItems.length} 条工作项、${next.quotes.length} 条语录与 ${next.reports.length} 份报告。`
        }
      } catch {
        return { ok: false, message: 'JSON 解析失败，请确认文件完整未被修改。' }
      }
    },
    [persist]
  )

  const stats = useMemo(() => {
    const open = state.workItems.filter((w) => w.status !== 'done')
    const doing = open.filter((w) => w.status === 'doing')
    const dueToday = open.filter((w) => isSameDay(new Date(w.dueAt), now))
    const overdue = open.filter((w) => isPastDue(w.dueAt, now))
    const todayStr = toLocalDate(now)
    const todayFocusMinutes =
      state.focusStats?.todayDate === todayStr ? state.focusStats.todayMinutes : 0
    const unreadInbox = state.inbox.filter((n) => !n.read).length
    const dndActive = isDndActive(state.settings, now)
    return {
      open: open.length,
      doing: doing.length,
      dueToday: dueToday.length,
      overdue: overdue.length,
      done: state.workItems.filter((w) => w.status === 'done').length,
      todayFocusMinutes,
      totalFocusMinutes: state.focusStats?.totalMinutes ?? 0,
      unreadInbox,
      dndActive
    }
  }, [state.workItems, state.focusStats, state.inbox, state.settings, now])

  return {
    state,
    theme,
    setTheme,
    customThemes,
    activeCustomTheme,
    activeCustomThemeId: activeCustomTheme?.id,
    selectCustomTheme,
    saveCustomTheme,
    deleteCustomTheme,
    customAppearance,
    updateAppearance,
    resetAppearance,
    setDndMinutes,
    ready,
    now,
    flash,
    setFlash,
    focusTimer,
    defaultFocusMinutes: state.settings.focusMinutesDefault ?? 25,
    startFocus,
    pauseResumeFocus,
    extendFocus,
    stopFocus,
    reminder: reminderQueue[0] ?? null,
    dismissReminder,
    snoozeReminder,
    completeReminder,
    notifyPerm,
    enableNotifications,
    testNotify,
    announce,
    persist,
    patch,
    upsertWork,
    setWorkStatus,
    toggleWork,
    togglePinWork,
    toggleSubtask,
    addSubtask,
    deleteWork,
    clearCompletedWork,
    postponeOverdue,
    postponeWorkItem,
    rescheduleWorkItem,
    batchCompleteWork,
    batchPostponeWork,
    batchSetPriority,
    batchDeleteWork,
    deleteReport,
    loadDemoWork,
    shuffleQuote,
    saveWork,
    markInboxRead,
    markAllInboxRead,
    clearInbox,
    exportState,
    importState,
    stats
  }
}

export function newWorkItem(partial: Partial<WorkItem>): WorkItem {
  const t = nowIso()
  return {
    id: createId('wk'),
    title: '未命名工作项',
    notes: '',
    dueAt: t,
    createdAt: t,
    updatedAt: t,
    status: 'todo',
    priority: 'normal',
    subtasks: [],
    notify: { enabled: true, advanceDays: 0, time: '09:00', frequency: 'once' },
    repeat: 'none',
    tags: [],
    ...partial
  }
}
