import { useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Copy,
  FastForward,
  HeartPulse,
  RefreshCw,
  Timer,
  Trash2,
  X
} from 'lucide-react'
import type { HealthReminder, PageId, WorkItem } from '@shared/types'
import { createId } from '@shared/ids'
import { formatDateCn, formatDateTimeCn, inWorkHours, isSameDay, nowIso } from '@shared/time'
import pinkCatBanner from '../assets/pink-cat-banner.svg'
import guangshengMascot from '../assets/guangsheng-mascot.png'
import DateWeatherWidget from '../components/DateWeatherWidget'
import PageHead from '../components/PageHead'
import QuickComposer from '../components/QuickComposer'
import type { useAppState } from '../state'
import WorkEditor from '../components/WorkEditor'
import WorkList from '../components/WorkList'
import type { WorkFilter } from './WorkPage'

async function copyQuoteText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fallback below
  }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}

export default function TodayPage({
  app,
  go,
  goWorkWithFilter
}: {
  app: ReturnType<typeof useAppState>
  go: (p: PageId) => void
  goWorkWithFilter: (f: WorkFilter) => void
}) {
  const [editing, setEditing] = useState<WorkItem | null>(null)
  const clearComposerRef = useRef<(() => void) | null>(null)
  const [showAnswer, setShowAnswer] = useState(false)
  const [copiedQuote, setCopiedQuote] = useState(false)
  const [copiedList, setCopiedList] = useState(false)
  const [scheduleTab, setScheduleTab] = useState<'priority' | 'today' | 'doing'>('priority')
  const [inboxFilter, setInboxFilter] = useState<'all' | 'unread' | 'work' | 'health' | 'quote'>('all')
  const [notifyBannerHidden, setNotifyBannerHidden] = useState(() => {
    try {
      return sessionStorage.getItem('rian-hide-notify-banner') === '1'
    } catch {
      return false
    }
  })

  const quote =
    app.state.quotes.find((q) => q.id === app.state.quoteSettings.lastQuoteId) ??
    app.state.quotes.find((q) => q.enabled)

  const upcoming = useMemo(() => {
    const open = app.state.workItems.filter((w) => w.status !== 'done')
    const scoped =
      scheduleTab === 'today'
        ? open.filter((w) => isSameDay(new Date(w.dueAt), app.now))
        : scheduleTab === 'doing'
          ? open.filter((w) => w.status === 'doing')
          : open
    return scoped
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
        const pa = a.priority === 'high' ? 0 : 1
        const pb = b.priority === 'high' ? 0 : 1
        const da = new Date(a.dueAt).getTime()
        const db = new Date(b.dueAt).getTime()
        if (Math.abs(da - db) < 3600_000 && pa !== pb) return pa - pb
        return da - db
      })
      .slice(0, 7)
  }, [app.state.workItems, app.now, scheduleTab])

  const inboxCounts = useMemo(() => {
    let unread = 0
    let work = 0
    let health = 0
    let quoteCount = 0
    for (const n of app.state.inbox) {
      if (!n.read) unread++
      if (n.source === 'work') work++
      else if (n.source === 'health') health++
      else if (n.source === 'quote') quoteCount++
    }
    return { all: app.state.inbox.length, unread, work, health, quote: quoteCount }
  }, [app.state.inbox])

  const filteredInbox = useMemo(
    () =>
      app.state.inbox.filter((n) => {
        if (inboxFilter === 'all') return true
        if (inboxFilter === 'unread') return !n.read
        return n.source === inboxFilter
      }),
    [app.state.inbox, inboxFilter]
  )

  const upcomingHealth = useMemo(() => {
    const enabled = app.state.health.filter((h) => h.enabled)
    if (!enabled.length) return []
    const scored = enabled.map((h) => {
      const inWin = !h.workHoursOnly || inWorkHours(app.now, h.workStart, h.workEnd)
      const elapsedMin = h.lastFiredAt
        ? Math.max(0, (app.now.getTime() - new Date(h.lastFiredAt).getTime()) / 60_000)
        : 0
      const remainMin = Math.max(1, Math.ceil(h.intervalMinutes - elapsedMin))
      return { item: h, inWin, remainMin }
    })
    scored.sort((a, b) => {
      if (a.inWin !== b.inWin) return a.inWin ? -1 : 1
      return a.remainMin - b.remainMin
    })
    return scored.slice(0, 2)
  }, [app.state.health, app.now])

  const quickCheckInHealth = (h: HealthReminder): void => {
    const at = nowIso()
    app.patch((s) => ({
      ...s,
      health: s.health.map((x) => (x.id === h.id ? { ...x, lastFiredAt: at } : x))
    }))
    app.setFlash({
      id: createId('fl'),
      title: `${h.emoji} 已打卡：${h.title}`,
      body: `计时器已重置，将在 ${h.intervalMinutes} 分钟后再次提醒。`,
      source: 'health'
    })
  }

  const handleCopyQuote = async (): Promise<void> => {
    if (!quote) return
    const payload = quote.answer ? `${quote.content}\n答案：${quote.answer}` : quote.content
    if (await copyQuoteText(payload)) {
      setCopiedQuote(true)
      window.setTimeout(() => setCopiedQuote(false), 1800)
    }
  }

  const handleCopyScheduleList = async (): Promise<void> => {
    if (!upcoming.length) return
    const tabTitle =
      scheduleTab === 'today' ? '今日到期事项' : scheduleTab === 'doing' ? '正在推进事项' : '近期优先排期'
    const lines = upcoming.map((w, idx) => {
      const prio = w.priority === 'high' ? '【重点】' : ''
      const st = w.status === 'doing' ? ' [进行中]' : ''
      const sub = w.subtasks?.length
        ? `（步骤 ${w.subtasks.filter((s) => s.done).length}/${w.subtasks.length}）`
        : ''
      return `${idx + 1}. ${prio}${w.title}${st}${sub}（截止 ${formatDateCn(w.dueAt)}）`
    })
    const payload = `${tabTitle}（${formatDateCn(app.now.toISOString())}）\n${lines.join('\n')}`
    if (await copyQuoteText(payload)) {
      setCopiedList(true)
      window.setTimeout(() => setCopiedList(false), 1800)
    }
  }

  const isExisting = Boolean(editing && app.state.workItems.some((w) => w.id === editing.id))
  const activeHealthCount = app.state.health.filter((h) => h.enabled).length
  const totalTasks = app.stats.open + app.stats.done
  const completionPct = totalTasks > 0 ? Math.round((app.stats.done / totalTasks) * 100) : 0

  return (
    <>
      <PageHead
        now={app.now}
        sub="一句话快速排期，今日待办、专注计时与健康节律一屏掌控。"
        right={
          <>
            {!window.rian && app.notifyPerm !== 'granted' && !notifyBannerHidden ? (
              <div className="notify-pill-wrap">
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => void app.enableNotifications()}
                  title="开启浏览器系统通知，切页也能准时收到提醒"
                >
                  <Bell size={13} color="var(--primary)" />
                  开启桌面提醒
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="本次会话暂不提示"
                  onClick={() => {
                    setNotifyBannerHidden(true)
                    try {
                      sessionStorage.setItem('rian-hide-notify-banner', '1')
                    } catch {
                      // ignore storage errors
                    }
                  }}
                >
                  <X size={13} />
                </button>
              </div>
            ) : null}
            {app.stats.dndActive ? (
              <button className="btn ghost small" onClick={() => app.setDndMinutes(0)}>
                勿扰模式开启中 · 点击恢复提醒
              </button>
            ) : null}
          </>
        }
      />

      <DateWeatherWidget />

      {app.theme === 'guangsheng' ? (
        <div className="card guangsheng-hero-card">
          <div className="guangsheng-hero-copy">
            <div className="guangsheng-hero-top">
              <span className="guangsheng-kicker">广晟风华工作台</span>
              <span className="guangsheng-kicker-green">FAITH 经营理念</span>
            </div>
            <h3>心怀美好梦想，敢干敢拼敢创 · 实业强国重器</h3>
            <p className="muted" style={{ margin: 0, lineHeight: 1.55 }}>
              {app.stats.dueToday > 0
                ? `今日有 ${app.stats.dueToday} 项到期事项待闭环，${activeHealthCount} 项健康节律全程护航。大晟与你并肩，行胜于言、追求卓越！`
                : `当前有 ${app.stats.open} 项待办事项与 ${activeHealthCount} 项健康节律运行中，聚焦主业、稳步推进每一项交付。`}
            </p>
            <div className="guangsheng-faith-pills" aria-label="FAITH 行为导向">
              <span className="guangsheng-faith-pill">
                <b>F</b>聚焦主业
              </span>
              <span className="guangsheng-faith-pill is-gold">
                <b>A</b>行胜于言
              </span>
              <span className="guangsheng-faith-pill">
                <b>I</b>创新制胜
              </span>
              <span className="guangsheng-faith-pill is-green">
                <b>T</b>技术自强
              </span>
              <span className="guangsheng-faith-pill is-green">
                <b>H</b>以人为本
              </span>
            </div>
            <div className="guangsheng-hero-actions">
              <button
                className="btn small"
                onClick={() => {
                  if (!app.focusTimer.active) app.startFocus()
                }}
              >
                {app.focusTimer.active ? '番茄专注运行中' : `开启 ${app.defaultFocusMinutes}m 专注`}
              </button>
              <button className="btn ghost small" onClick={() => go('health')}>
                查看健康节律
              </button>
              <button className="btn ghost small" onClick={() => go('quotes')}>
                翻阅每日寄语
              </button>
            </div>
          </div>
          <div className="guangsheng-hero-visual">
            <img
              className="guangsheng-hero-mascot"
              src={guangshengMascot}
              alt="广晟控股官方 IP 大晟形象（手持 FAITH 如意金箍棒）"
            />
          </div>
        </div>
      ) : null}

      {app.theme === 'pinkcat' ? (
        <div className="card pinkcat-hero-card">
          <div className="pinkcat-hero-copy">
            <span className="pinkcat-kicker">粉萌喵喵工作台</span>
            <h3>小猫已就位，陪你甜甜顺顺安排今天～</h3>
            <p className="muted" style={{ margin: 0, lineHeight: 1.55 }}>
              {app.stats.dueToday > 0
                ? `今日有 ${app.stats.dueToday} 项到期事项，还有 ${activeHealthCount} 项健康节律守护你喝水与放松。`
                : `当前有 ${app.stats.open} 项待办事项与 ${activeHealthCount} 项健康节律运行中，按自己的节奏慢慢推进吧。`}
            </p>
            <div className="pinkcat-hero-actions">
              <button className="btn small" onClick={() => go('health')}>
                查看健康节律
              </button>
              <button className="btn ghost small" onClick={() => go('quotes')}>
                抽一条今日喵语
              </button>
            </div>
          </div>
          <img
            className="pinkcat-hero-art"
            src={pinkCatBanner}
            alt="粉萌卡通小猫在粉色书桌前陪伴办公的插画"
          />
        </div>
      ) : null}

      <div className="grid-4" style={{ marginBottom: 16 }}>
        <div
          className="card stat stat-primary clickable"
          role="button"
          tabIndex={0}
          onClick={() => goWorkWithFilter('open')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              goWorkWithFilter('open')
            }
          }}
          title="点击查看全部未完成事项"
        >
          <div className="stat-top">
            <span>待处理事项</span>
            <div className="stat-icon primary">
              <ClipboardList size={18} />
            </div>
          </div>
          <div className="stat-bottom">
            <b>{app.stats.open}</b>
            <span className="stat-hint">
              {app.stats.doing > 0 ? `进行中 ${app.stats.doing} 项` : `总完成率 ${completionPct}%`}
            </span>
          </div>
        </div>
        <div
          className="card stat stat-honey clickable"
          role="button"
          tabIndex={0}
          onClick={() => goWorkWithFilter('today')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              goWorkWithFilter('today')
            }
          }}
          title="点击筛选今日到期事项"
        >
          <div className="stat-top">
            <span>今日到期</span>
            <div className="stat-icon honey">
              <CalendarClock size={18} />
            </div>
          </div>
          <div className="stat-bottom">
            <b>{app.stats.dueToday}</b>
            <span className="stat-hint">{app.stats.dueToday > 0 ? '点击聚焦今日' : '今日排期清爽'}</span>
          </div>
        </div>
        <div
          className={`card stat ${app.stats.overdue > 0 ? 'stat-danger' : 'stat-neutral'} clickable`}
          role="button"
          tabIndex={0}
          onClick={() => goWorkWithFilter('overdue')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              goWorkWithFilter('overdue')
            }
          }}
          title="点击筛选已逾期事项"
        >
          <div className="stat-top">
            <span>已逾期</span>
            <div className="stat-icon terra">
              <AlertCircle size={18} />
            </div>
          </div>
          <div className="stat-bottom">
            <b style={app.stats.overdue > 0 ? { color: 'var(--danger)' } : undefined}>{app.stats.overdue}</b>
            <span className="stat-hint">{app.stats.overdue > 0 ? '点击查看或顺延' : '进度均在掌控中'}</span>
          </div>
        </div>
        <div
          className="card stat stat-forest clickable"
          role="button"
          tabIndex={0}
          onClick={() => {
            if (app.focusTimer.active) app.pauseResumeFocus()
            else app.startFocus()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              if (app.focusTimer.active) app.pauseResumeFocus()
              else app.startFocus()
            }
          }}
          title={
            app.focusTimer.active
              ? app.focusTimer.paused
                ? '点击继续番茄专注'
                : '点击暂停番茄专注'
              : `点击开启 ${app.defaultFocusMinutes} 分钟番茄专注`
          }
        >
          <div className="stat-top">
            <span>今日专注</span>
            <div className="stat-icon forest">
              <Timer size={18} />
            </div>
          </div>
          <div className="stat-bottom">
            <b style={{ color: 'var(--forest)' }}>
              {app.stats.todayFocusMinutes}
              <small className="stat-unit">分钟</small>
            </b>
            <span className="stat-hint">
              {app.focusTimer.active
                ? app.focusTimer.paused
                  ? '已暂停 · 点此继续'
                  : '专注中 · 点此暂停'
                : `点此开始 ${app.defaultFocusMinutes}m`}
            </span>
          </div>
        </div>
      </div>

      <QuickComposer
        app={app}
        onOpenDetailed={(draftItem, clearInput) => {
          clearComposerRef.current = clearInput
          setEditing(draftItem)
        }}
      />

      <div className="grid-2">
        <div className="card">
          <div className="section-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h3>近期排期</h3>
              <div className="seg-tabs">
                <button
                  type="button"
                  className={scheduleTab === 'priority' ? 'on' : ''}
                  onClick={() => setScheduleTab('priority')}
                >
                  优先 ({app.stats.open})
                </button>
                <button
                  type="button"
                  className={scheduleTab === 'today' ? 'on' : ''}
                  onClick={() => setScheduleTab('today')}
                >
                  今日 ({app.stats.dueToday})
                </button>
                <button
                  type="button"
                  className={scheduleTab === 'doing' ? 'on' : ''}
                  onClick={() => setScheduleTab('doing')}
                >
                  推进中 ({app.stats.doing})
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {upcoming.length > 0 ? (
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() => void handleCopyScheduleList()}
                  title="一键复制当前清单，方便群聊同步或早会汇报"
                >
                  {copiedList ? <Check size={13} color="var(--forest)" /> : <Copy size={13} />}
                  {copiedList ? '已复制' : '复制清单'}
                </button>
              ) : null}
              {app.stats.overdue > 0 ? (
                <button
                  className="btn ghost small"
                  onClick={() => app.postponeOverdue(1)}
                  title="将所有已逾期未完成事项统一顺延到明天"
                >
                  <FastForward size={13} />
                  顺延逾期 ({app.stats.overdue})
                </button>
              ) : null}
              <button className="btn ghost small" onClick={() => go('work')}>
                全部事项
              </button>
            </div>
          </div>
          <WorkList
            items={upcoming}
            now={app.now}
            empty={
              scheduleTab === 'today'
                ? '今天没有到期事项，保持从容节奏。'
                : scheduleTab === 'doing'
                  ? '暂无标记为「进行中」的事项，点击事项右侧「推进」即可开始。'
                  : '当前暂无待办事项。在上方输入一句话即可快速排期。'
            }
            emptyAction={
              app.state.workItems.length === 0
                ? { label: '导入 3 条体验示例', onClick: app.loadDemoWork }
                : undefined
            }
            onToggle={(w) => app.toggleWork(w)}
            onOpen={setEditing}
            onDelete={(w) => app.deleteWork(w.id)}
            onStartFocus={(w) => app.startFocus(undefined, w.id)}
            onTogglePin={(id) => app.togglePinWork(id)}
            onToggleSubtask={(wId, sId) => app.toggleSubtask(wId, sId)}
            onAddSubtask={(wId, title) => app.addSubtask(wId, title)}
            onCycleDoing={(w) => app.setWorkStatus(w.id, w.status === 'doing' ? 'todo' : 'doing')}
            onPostponeOneDay={(w) => app.postponeWorkItem(w.id, 1)}
          />
        </div>

        <div className="today-side-col">
          <div className="card quote-hero">
            <div className="section-head" style={{ marginBottom: 4 }}>
              <div className="quote-kind">
                {quote?.kind === 'joke' ? '工作间歇' : quote?.kind === 'riddle' ? '思维热身' : '每日寄语'}
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  className="icon-btn"
                  title="复制这一句"
                  onClick={() => void handleCopyQuote()}
                >
                  {copiedQuote ? <Check size={14} color="var(--forest)" /> : <Copy size={14} />}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="换一句"
                  onClick={() => {
                    setShowAnswer(false)
                    app.shuffleQuote()
                  }}
                >
                  <RefreshCw size={14} />
                </button>
              </div>
            </div>
            <p className="quote-body">{quote?.content ?? '张弛有度，方能行稳致远。'}</p>
            {quote?.answer ? (
              <div style={{ marginTop: 10 }}>
                {showAnswer ? (
                  <p className="muted" style={{ margin: 0 }}>
                    答案：{quote.answer}{' '}
                    <button className="riddle-btn" onClick={() => setShowAnswer(false)}>
                      收起
                    </button>
                  </p>
                ) : (
                  <button className="riddle-btn" onClick={() => setShowAnswer(true)}>
                    揭晓答案
                  </button>
                )}
              </div>
            ) : null}
          </div>

          <div className="card health-peek-card">
            <div className="section-head" style={{ marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>
                <HeartPulse size={16} color="var(--forest)" /> 健康节律护航
              </h3>
              <button type="button" className="btn ghost small" onClick={() => go('health')}>
                管理 ({activeHealthCount}/{app.state.health.length})
              </button>
            </div>
            {upcomingHealth.length > 0 ? (
              <div className="health-peek-list">
                {upcomingHealth.map(({ item, inWin, remainMin }) => (
                  <div className="health-peek-row" key={item.id}>
                    <div className="emoji-badge health-peek-emoji">{item.emoji}</div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{item.title}</div>
                      <div className="muted" style={{ marginTop: 2 }}>
                        {inWin
                          ? `约 ${remainMin} 分钟后提醒 · 每 ${item.intervalMinutes}m`
                          : `${item.workStart}–${item.workEnd} 自动守护`}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn ghost small"
                      title="完成本次休息并重置计时"
                      onClick={() => quickCheckInHealth(item)}
                    >
                      <CheckCircle2 size={13} />
                      打卡
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="muted">暂未启用健康节律，点击右上角「管理」可一键开启。</div>
            )}
          </div>

          <div className="card">
            <div className="section-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0 }}>
                  <Bell size={15} color="var(--primary)" /> 消息动态
                </h3>
                {app.stats.unreadInbox > 0 ? (
                  <span className="tag primary">{app.stats.unreadInbox} 未读</span>
                ) : app.state.inbox.length > 0 ? (
                  <span className="tag">共 {app.state.inbox.length} 条</span>
                ) : null}
              </div>
              {app.state.inbox.length > 0 ? (
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  {app.stats.unreadInbox > 0 ? (
                    <button
                      type="button"
                      className="btn ghost small"
                      style={{ padding: '4px 9px', fontSize: 12 }}
                      title="将全部未读消息标为已读"
                      onClick={app.markAllInboxRead}
                    >
                      <CheckCheck size={13} />
                      全部已读
                    </button>
                  ) : null}
                  <button type="button" className="icon-btn" title="清空通知记录" onClick={app.clearInbox}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ) : null}
            </div>
            {app.state.inbox.length > 0 ? (
              <div className="filters" style={{ marginBottom: 8 }}>
                {(
                  [
                    ['all', `全部 (${inboxCounts.all})`],
                    ['unread', `未读 (${inboxCounts.unread})`],
                    ['work', inboxCounts.work > 0 ? `事项 (${inboxCounts.work})` : '事项'],
                    ['health', inboxCounts.health > 0 ? `健康 (${inboxCounts.health})` : '健康'],
                    ['quote', inboxCounts.quote > 0 ? `文库 (${inboxCounts.quote})` : '文库']
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={`chip ${inboxFilter === k ? 'on' : ''}`}
                    onClick={() => setInboxFilter(k)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="inbox">
              {filteredInbox.length ? (
                <ul>
                  {filteredInbox.map((n) => (
                    <li
                      key={n.id}
                      className={n.read ? '' : 'unread'}
                      style={{ cursor: n.workId || !n.read ? 'pointer' : 'default' }}
                      title={!n.read ? '点击标为已读' : n.workId ? '点击查看关联事项' : undefined}
                      onClick={() => {
                        if (!n.read) app.markInboxRead(n.id)
                        if (!n.workId) return
                        const found = app.state.workItems.find((w) => w.id === n.workId)
                        if (found) setEditing(found)
                      }}
                    >
                      <span className={`inbox-dot is-${n.source}`} />
                      <div>
                        <b style={{ opacity: n.read ? 0.78 : 1 }}>{n.title}</b>
                        <div className="muted">
                          {formatDateTimeCn(n.at)} · {n.body}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty" style={{ padding: '18px 8px' }}>
                  {inboxFilter === 'unread' && app.state.inbox.length > 0
                    ? '所有消息均已阅读。'
                    : inboxFilter !== 'all' && app.state.inbox.length > 0
                      ? '该分类下暂无消息记录。'
                      : '暂无消息记录，系统将按设定计划准时推送。'}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {editing ? (
        <WorkEditor
          item={editing}
          app={app}
          onClose={() => setEditing(null)}
          onSave={(item) => {
            app.saveWork(item)
            setEditing(null)
            clearComposerRef.current?.()
            clearComposerRef.current = null
          }}
          onDelete={
            isExisting
              ? (item) => {
                  app.deleteWork(item.id)
                  setEditing(null)
                }
              : undefined
          }
        />
      ) : null}
    </>
  )
}
