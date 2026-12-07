import { useMemo, useState } from 'react'
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Play, Plus } from 'lucide-react'
import type { WorkItem } from '@shared/types'
import { addDays, isPastDue, isSameDay, startOfWeek, toLocalDate, weekdayCn } from '@shared/time'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

export default function WorkCalendar({
  items,
  now,
  onOpen,
  onToggle,
  onCreateForDate,
  onReschedule,
  onCycleDoing,
  onPostponeOneDay,
  onStartFocus
}: {
  items: WorkItem[]
  now: Date
  onOpen: (w: WorkItem) => void
  onToggle: (w: WorkItem) => void
  onCreateForDate: (date: Date) => void
  onReschedule?: (workId: string, targetDate: Date) => void
  onCycleDoing?: (w: WorkItem) => void
  onPostponeOneDay?: (w: WorkItem) => void
  onStartFocus?: (w: WorkItem) => void
}) {
  const [monthOffset, setMonthOffset] = useState(0)
  const [selectedDayKey, setSelectedDayKey] = useState<string>(() => toLocalDate(now))
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverKey, setDragOverKey] = useState<string | null>(null)

  const viewMonth = useMemo(
    () => new Date(now.getFullYear(), now.getMonth() + monthOffset, 1, 12, 0, 0, 0),
    [now, monthOffset]
  )

  const byDay = useMemo(() => {
    const map = new Map<string, WorkItem[]>()
    for (const w of items) {
      const key = toLocalDate(new Date(w.dueAt))
      const arr = map.get(key)
      if (arr) arr.push(w)
      else map.set(key, [w])
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => {
        if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1
        if ((a.priority === 'high') !== (b.priority === 'high')) return a.priority === 'high' ? -1 : 1
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
      })
    }
    return map
  }, [items])

  const cells = useMemo(() => {
    const first = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1, 12, 0, 0, 0)
    const last = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0, 12, 0, 0, 0)
    const gridStart = startOfWeek(first)
    const totalDays = Math.ceil((last.getTime() - gridStart.getTime()) / 86_400_000) + 1
    const cellCount = Math.ceil(totalDays / 7) * 7
    return Array.from({ length: cellCount }, (_, idx) => {
      const date = addDays(gridStart, idx)
      const key = toLocalDate(date)
      return {
        date,
        key,
        inMonth: date.getMonth() === viewMonth.getMonth(),
        isToday: isSameDay(date, now),
        tasks: byDay.get(key) ?? []
      }
    })
  }, [viewMonth, now, byDay])

  const monthStats = useMemo(() => {
    let total = 0
    let open = 0
    for (const c of cells) {
      if (!c.inMonth) continue
      total += c.tasks.length
      open += c.tasks.filter((t) => t.status !== 'done').length
    }
    return { total, open }
  }, [cells])

  const selectedCell = useMemo(() => {
    const found = cells.find((c) => c.key === selectedDayKey)
    if (found) return found
    return cells.find((c) => c.isToday) ?? cells.find((c) => c.inMonth) ?? cells[0]
  }, [cells, selectedDayKey])

  return (
    <div className="cal-wrap">
      <div className="card cal-card">
        <div className="cal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>
              <CalendarDays size={17} color="var(--primary)" />
              {viewMonth.getFullYear()}年{viewMonth.getMonth() + 1}月排期日历
            </h3>
            <span className="tag primary">本月 {monthStats.total} 项</span>
            {monthStats.open > 0 ? <span className="tag">待处理 {monthStats.open} 项</span> : null}
          </div>
          <div className="period-stepper">
            <button
              type="button"
              className="icon-btn"
              title="上个月"
              onClick={() => setMonthOffset((m) => m - 1)}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="period-stepper-label"
              disabled={monthOffset === 0}
              onClick={() => {
                setMonthOffset(0)
                setSelectedDayKey(toLocalDate(now))
              }}
              title="回到本月"
            >
              {monthOffset === 0 ? '本月' : `${viewMonth.getFullYear()}-${String(viewMonth.getMonth() + 1).padStart(2, '0')}`}
            </button>
            <button
              type="button"
              className="icon-btn"
              title="下个月"
              onClick={() => setMonthOffset((m) => m + 1)}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="cal-weekdays">
          {WEEKDAYS.map((d) => (
            <div key={d} className="cal-weekday">
              周{d}
            </div>
          ))}
        </div>

        <div className="cal-grid">
          {cells.map((cell) => {
            const isSelected = selectedCell?.key === cell.key
            const previewTasks = cell.tasks.slice(0, 3)
            const extraCount = cell.tasks.length - previewTasks.length
            return (
              <div
                key={cell.key}
                className={`cal-cell ${cell.inMonth ? '' : 'out-month'} ${cell.isToday ? 'today' : ''} ${isSelected ? 'selected' : ''} ${dragOverKey === cell.key ? 'drag-over' : ''}`}
                onClick={() => setSelectedDayKey(cell.key)}
                onDragOver={(e) => {
                  if (!onReschedule) return
                  e.preventDefault()
                  if (dragOverKey !== cell.key) setDragOverKey(cell.key)
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDragOverKey((prev) => (prev === cell.key ? null : prev))
                  }
                }}
                onDrop={(e) => {
                  if (!onReschedule) return
                  e.preventDefault()
                  const wid = draggingId || e.dataTransfer.getData('text/plain')
                  setDraggingId(null)
                  setDragOverKey(null)
                  if (wid) {
                    onReschedule(wid, cell.date)
                    setSelectedDayKey(cell.key)
                  }
                }}
              >
                <div className="cal-cell-top">
                  <span className="cal-day-num">{cell.date.getDate()}</span>
                  <button
                    type="button"
                    className="cal-add-btn"
                    title={`在 ${cell.date.getMonth() + 1}月${cell.date.getDate()}日 新建事项`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onCreateForDate(cell.date)
                    }}
                  >
                    <Plus size={12} />
                  </button>
                </div>

                <div className="cal-pills">
                  {previewTasks.map((w) => {
                    const done = w.status === 'done'
                    const overdue = !done && isPastDue(w.dueAt, now)
                    const tone = done
                      ? 'done'
                      : overdue
                        ? 'danger'
                        : w.priority === 'high'
                          ? 'high'
                          : w.status === 'doing'
                            ? 'doing'
                            : 'normal'
                    return (
                      <button
                        key={w.id}
                        type="button"
                        draggable={Boolean(onReschedule)}
                        onDragStart={(e) => {
                          setDraggingId(w.id)
                          e.dataTransfer.effectAllowed = 'move'
                          e.dataTransfer.setData('text/plain', w.id)
                        }}
                        onDragEnd={() => {
                          setDraggingId(null)
                          setDragOverKey(null)
                        }}
                        className={`cal-pill ${tone} ${draggingId === w.id ? 'dragging' : ''}`}
                        title={`${w.title}${w.priority === 'high' ? '（重点）' : ''}${onReschedule ? ' · 可拖拽改期' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpen(w)
                        }}
                      >
                        <span>{w.title}</span>
                      </button>
                    )
                  })}
                  {extraCount > 0 ? <div className="cal-more">+{extraCount} 项</div> : null}
                </div>

                {cell.tasks.length > 0 ? (
                  <div className="cal-mobile-dots" aria-hidden="true">
                    {cell.tasks.slice(0, 4).map((w) => (
                      <i
                        key={w.id}
                        className={
                          w.status === 'done'
                            ? 'done'
                            : isPastDue(w.dueAt, now) || w.priority === 'high'
                              ? 'danger'
                              : 'primary'
                        }
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>

      {selectedCell ? (
        <div className="card cal-day-panel">
          <div className="section-head" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3>
                {selectedCell.date.getMonth() + 1}月{selectedCell.date.getDate()}日 · 周{weekdayCn(selectedCell.date)}
              </h3>
              {selectedCell.isToday ? <span className="tag primary">今天</span> : null}
              <span className="tag">{selectedCell.tasks.length} 项截止</span>
            </div>
            <button
              type="button"
              className="btn small"
              onClick={() => onCreateForDate(selectedCell.date)}
            >
              <Plus size={13} />
              新建当天事项
            </button>
          </div>
          {selectedCell.tasks.length ? (
            <div className="work-list">
              {selectedCell.tasks.map((w) => {
                const isDone = w.status === 'done'
                const isDoing = w.status === 'doing'
                const overdue = !isDone && isPastDue(w.dueAt, now)
                return (
                  <div
                    key={w.id}
                    className={`work ${isDone ? 'done' : ''} ${isDoing ? 'doing' : ''} ${overdue ? 'overdue' : ''}`}
                  >
                    <button
                      type="button"
                      className={`check ${isDone ? 'on' : isDoing ? 'doing' : ''}`}
                      onClick={() => onToggle(w)}
                      title={isDone ? '标为未完成' : '标为已完成'}
                    />
                    <div style={{ minWidth: 0, cursor: 'pointer' }} onClick={() => onOpen(w)}>
                      <div className="title">
                        <span className="title-text">{w.title}</span>
                        {!isDone && w.priority === 'high' ? <span className="tag danger">重点</span> : null}
                        {isDoing ? <span className="tag primary">进行中</span> : null}
                        {overdue ? <span className="tag danger">已逾期</span> : null}
                        {w.tags.map((t) => (
                          <span key={t} className="tag">
                            #{t}
                          </span>
                        ))}
                      </div>
                      {w.notes.trim() ? <div className="work-note-line">{w.notes.trim()}</div> : null}
                    </div>
                    <div className="work-actions">
                      {!isDone && onCycleDoing ? (
                        <button
                          type="button"
                          className="btn ghost small"
                          title={isDoing ? '暂停推进' : '开始推进'}
                          onClick={() => onCycleDoing(w)}
                        >
                          {isDoing ? '暂停' : '推进'}
                        </button>
                      ) : null}
                      {!isDone && onPostponeOneDay ? (
                        <button
                          type="button"
                          className="icon-btn"
                          title="顺延 1 天"
                          onClick={() => onPostponeOneDay(w)}
                        >
                          <CalendarPlus size={14} />
                        </button>
                      ) : null}
                      {!isDone && onStartFocus ? (
                        <button
                          type="button"
                          className="icon-btn"
                          title="开始番茄专注"
                          onClick={() => onStartFocus(w)}
                        >
                          <Play size={14} />
                        </button>
                      ) : null}
                      <button type="button" className="btn ghost small" onClick={() => onOpen(w)}>
                        编辑
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="empty" style={{ padding: '16px 8px' }}>
              这一天暂无截止事项，点击右上角「新建当天事项」即可快速排期。
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
