import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { WorkItem } from '@shared/types'
import { isPastDue, isSameDay, toLocalDate, weekdayCn } from '@shared/time'
import WorkList from './WorkList'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

interface CalendarDay {
  date: Date
  key: string
  inMonth: boolean
  isToday: boolean
  items: WorkItem[]
}

export default function WorkCalendar({
  items,
  now,
  onCreateOnDate,
  onToggle,
  onOpen,
  onDelete,
  onStartFocus,
  onTogglePin,
  onToggleSubtask,
  onAddSubtask,
  onCycleDoing,
  onPostponeOneDay,
  onTagClick
}: {
  items: WorkItem[]
  now: Date
  onCreateOnDate: (date: Date) => void
  onToggle: (w: WorkItem) => void
  onOpen: (w: WorkItem) => void
  onDelete: (w: WorkItem) => void
  onStartFocus: (w: WorkItem) => void
  onTogglePin: (workId: string) => void
  onToggleSubtask: (workId: string, subtaskId: string) => void
  onAddSubtask: (workId: string, title: string) => void
  onCycleDoing: (w: WorkItem) => void
  onPostponeOneDay: (w: WorkItem) => void
  onTagClick: (tag: string) => void
}) {
  const [monthCursor, setMonthCursor] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), 1)
  )
  const [selectedKey, setSelectedKey] = useState<string>(() => toLocalDate(now))

  const year = monthCursor.getFullYear()
  const month = monthCursor.getMonth()
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth()

  const itemsByDay = useMemo(() => {
    const map = new Map<string, WorkItem[]>()
    for (const w of items) {
      const d = new Date(w.dueAt)
      if (!Number.isFinite(d.getTime())) continue
      const k = toLocalDate(d)
      const list = map.get(k)
      if (list) list.push(w)
      else map.set(k, [w])
    }
    for (const list of map.values()) {
      list.sort((a, b) => {
        if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
        const pa = a.priority === 'high' ? 0 : 1
        const pb = b.priority === 'high' ? 0 : 1
        if (pa !== pb) return pa - pb
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
      })
    }
    return map
  }, [items])

  const cells = useMemo<CalendarDay[]>(() => {
    const firstOfMonth = new Date(year, month, 1)
    const firstWeekday = (firstOfMonth.getDay() + 6) % 7 // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7
    const start = new Date(year, month, 1 - firstWeekday)

    const out: CalendarDay[] = []
    for (let i = 0; i < totalCells; i++) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
      const key = toLocalDate(date)
      out.push({
        date,
        key,
        inMonth: date.getMonth() === month,
        isToday: isSameDay(date, now),
        items: itemsByDay.get(key) ?? []
      })
    }
    return out
  }, [year, month, now, itemsByDay])

  const monthStats = useMemo(() => {
    let open = 0
    let done = 0
    let overdue = 0
    for (const c of cells) {
      if (!c.inMonth) continue
      for (const w of c.items) {
        if (w.status === 'done') done++
        else {
          open++
          if (isPastDue(w.dueAt, now)) overdue++
        }
      }
    }
    return { open, done, overdue }
  }, [cells, now])

  const selectedDate = useMemo(() => {
    const parts = selectedKey.split('-').map(Number)
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      return new Date(parts[0], parts[1] - 1, parts[2])
    }
    return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }, [selectedKey, now])

  const selectedItems = itemsByDay.get(selectedKey) ?? []

  const shiftMonth = (delta: number): void => {
    const next = new Date(year, month + delta, 1)
    setMonthCursor(next)
    if (next.getFullYear() === now.getFullYear() && next.getMonth() === now.getMonth()) {
      setSelectedKey(toLocalDate(now))
    } else {
      setSelectedKey(toLocalDate(next))
    }
  }

  const jumpToday = (): void => {
    setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1))
    setSelectedKey(toLocalDate(now))
  }

  return (
    <div className="calendar-layout">
      <div className="card calendar-card">
        <div className="calendar-head">
          <div className="calendar-nav">
            <button type="button" className="icon-btn" title="上个月" onClick={() => shiftMonth(-1)}>
              <ChevronLeft size={15} />
            </button>
            <h3 className="calendar-month-title">
              {year} 年 {month + 1} 月
            </h3>
            <button type="button" className="icon-btn" title="下个月" onClick={() => shiftMonth(1)}>
              <ChevronRight size={15} />
            </button>
            {!isCurrentMonth || selectedKey !== toLocalDate(now) ? (
              <button type="button" className="btn ghost small" onClick={jumpToday}>
                回到今天
              </button>
            ) : null}
          </div>
          <div className="calendar-summary">
            <span className="tag primary">本月待办 {monthStats.open}</span>
            <span className="tag accent">已完成 {monthStats.done}</span>
            {monthStats.overdue > 0 ? (
              <span className="tag danger">逾期 {monthStats.overdue}</span>
            ) : null}
          </div>
        </div>

        <div className="calendar-weekdays">
          {WEEKDAYS.map((wd) => (
            <div key={wd} className="calendar-weekday">
              周{wd}
            </div>
          ))}
        </div>

        <div className="calendar-grid">
          {cells.map((cell) => {
            const isSelected = cell.key === selectedKey
            const openCount = cell.items.filter((w) => w.status !== 'done').length
            return (
              <div
                key={cell.key}
                role="button"
                tabIndex={0}
                className={`calendar-cell ${cell.inMonth ? '' : 'outside'} ${cell.isToday ? 'today' : ''} ${
                  isSelected ? 'selected' : ''
                }`}
                onClick={() => {
                  setSelectedKey(cell.key)
                  if (!cell.inMonth) {
                    setMonthCursor(new Date(cell.date.getFullYear(), cell.date.getMonth(), 1))
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setSelectedKey(cell.key)
                  }
                }}
              >
                <div className="calendar-cell-top">
                  <span className="calendar-day-num">{cell.date.getDate()}</span>
                  {openCount > 0 ? <span className="calendar-day-count">{openCount}</span> : null}
                  <button
                    type="button"
                    className="calendar-cell-add"
                    title={`在 ${cell.date.getMonth() + 1}月${cell.date.getDate()}日 新建事项`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setSelectedKey(cell.key)
                      onCreateOnDate(cell.date)
                    }}
                  >
                    <Plus size={11} />
                  </button>
                </div>

                {cell.items.length > 0 ? (
                  <>
                    <div className="calendar-cell-pills">
                      {cell.items.slice(0, 2).map((w) => {
                        const isDone = w.status === 'done'
                        const overdue = !isDone && isPastDue(w.dueAt, now)
                        const tone = isDone
                          ? 'done'
                          : overdue
                            ? 'danger'
                            : w.priority === 'high'
                              ? 'high'
                              : w.status === 'doing'
                                ? 'doing'
                                : ''
                        return (
                          <button
                            key={w.id}
                            type="button"
                            className={`calendar-pill ${tone}`}
                            title={w.title}
                            onClick={(e) => {
                              e.stopPropagation()
                              onOpen(w)
                            }}
                          >
                            {w.title}
                          </button>
                        )
                      })}
                      {cell.items.length > 2 ? (
                        <span className="calendar-more">+{cell.items.length - 2} 项</span>
                      ) : null}
                    </div>
                    <div className="calendar-cell-dots" aria-hidden="true">
                      {cell.items.slice(0, 4).map((w) => {
                        const isDone = w.status === 'done'
                        const overdue = !isDone && isPastDue(w.dueAt, now)
                        const tone = isDone ? 'done' : overdue ? 'danger' : w.priority === 'high' ? 'high' : 'open'
                        return <i key={w.id} className={`cal-dot ${tone}`} />
                      })}
                    </div>
                  </>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>

      <div className="card">
        <div className="section-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>
              {selectedDate.getMonth() + 1}月{selectedDate.getDate()}日 周{weekdayCn(selectedDate)}
              {isSameDay(selectedDate, now) ? ' · 今天' : ''}
            </h3>
            <span className="tag">{selectedItems.length} 项</span>
          </div>
          <button
            type="button"
            className="btn small"
            onClick={() => onCreateOnDate(selectedDate)}
          >
            <Plus size={13} />
            在此日新建事项
          </button>
        </div>
        <WorkList
          items={selectedItems}
          now={now}
          empty="这一天暂无排期事项，点击右上角即可为当天安排任务。"
          onToggle={onToggle}
          onOpen={onOpen}
          onDelete={onDelete}
          onStartFocus={onStartFocus}
          onTogglePin={onTogglePin}
          onToggleSubtask={onToggleSubtask}
          onAddSubtask={onAddSubtask}
          onCycleDoing={onCycleDoing}
          onPostponeOneDay={onPostponeOneDay}
          onTagClick={onTagClick}
        />
      </div>
    </div>
  )
}
