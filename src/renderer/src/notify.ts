import type { NotifyEvent } from '@shared/types'

const TITLE = '广晟工作助手'
let audioCtx: AudioContext | null = null
let titleTimer = 0

export async function registerNotifyWorker(): Promise<void> {
  if (window.rian) return
  if (!('serviceWorker' in navigator)) return
  try {
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
    await navigator.serviceWorker.ready
  } catch {
    // file:// or unsupported
  }
}

export function unlockNotifySound(): void {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return
  audioCtx = audioCtx ?? new Ctor()
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined)
  }
}

if (typeof window !== 'undefined') {
  const unlockOnce = (): void => {
    unlockNotifySound()
    window.removeEventListener('pointerdown', unlockOnce)
    window.removeEventListener('keydown', unlockOnce)
  }
  window.addEventListener('pointerdown', unlockOnce, { passive: true })
  window.addEventListener('keydown', unlockOnce, { passive: true })
}

function scheduleTone(ctx: AudioContext, freq: number, startOffset: number, duration: number, gainVal = 0.16): void {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const t0 = ctx.currentTime + startOffset
  osc.type = 'sine'
  osc.frequency.setValueAtTime(freq, t0)
  gain.gain.setValueAtTime(0.0001, t0)
  gain.gain.exponentialRampToValueAtTime(gainVal, t0 + 0.018)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(t0)
  osc.stop(t0 + duration + 0.025)
}

function playSequence(notes: Array<[number, number, number, number]>): void {
  unlockNotifySound()
  const ctx = audioCtx
  if (!ctx) return
  const run = (): void => {
    for (const [freq, offset, dur, vol] of notes) {
      scheduleTone(ctx, freq, offset, dur, vol)
    }
  }
  if (ctx.state === 'suspended') {
    void ctx.resume().then(run).catch(() => undefined)
  } else {
    run()
  }
}

export function playNotifyChime(enabled = true): void {
  if (!enabled) return
  playSequence([
    [659.25, 0, 0.14, 0.16],
    [880, 0.13, 0.22, 0.16]
  ])
}

export function playFocusChime(enabled = true): void {
  if (!enabled) return
  playSequence([
    [587.33, 0, 0.18, 0.16],
    [783.99, 0.16, 0.18, 0.16],
    [1046.5, 0.32, 0.28, 0.16]
  ])
}

let baseTitle = '广晟工作助手 · 任务与效率中枢'

export function setBaseTitle(next: string): void {
  baseTitle = next || TITLE
  if (!titleTimer) {
    document.title = baseTitle
  }
}

function flashTitle(text: string): void {
  window.clearInterval(titleTimer)
  titleTimer = 0
  if (!document.hidden) {
    document.title = baseTitle
    return
  }
  let on = true
  document.title = `【提醒】${text}`
  titleTimer = window.setInterval(() => {
    if (!document.hidden) {
      window.clearInterval(titleTimer)
      titleTimer = 0
      document.title = baseTitle
      return
    }
    document.title = on ? `【提醒】${text}` : baseTitle
    on = !on
  }, 900)
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    window.clearInterval(titleTimer)
    titleTimer = 0
    document.title = baseTitle
  }
})

export async function showSystemNotify(ev: NotifyEvent, soundEnabled = true): Promise<void> {
  if (window.rian) {
    await window.rian.notify(ev)
    return
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return

  const icon = `${import.meta.env.BASE_URL}icon.png`
  const options: NotificationOptions = {
    body: ev.body,
    tag: ev.source,
    icon,
    silent: !soundEnabled,
    requireInteraction: ev.source === 'work'
  }

  try {
    const reg = await navigator.serviceWorker?.ready
    if (reg) await reg.showNotification(ev.title, options)
    else new Notification(ev.title, options)
  } catch {
    try {
      new Notification(ev.title, options)
    } catch {
      // ignore
    }
  }

  if (soundEnabled) playNotifyChime(true)
  if (document.hidden) {
    flashTitle(ev.title)
  }
}
