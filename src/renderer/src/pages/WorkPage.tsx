import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckSquare,
  Columns3,
  FastForward,
  FileSpreadsheet,
  Flag,
  LayoutList,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X
} from 'lucide-react'
import type { WorkItem, WorkStatus } from '@shared/types'
import { matchReportMetric, type ReportPeriodFilter } from '@shared/reports'
import { formatDateCn, isPastDue, isSameDay, relativeDaysLabel } from '@shared/time'
import PageHead from '../components/PageHead'
import QuickComposer from '../components/QuickComposer'
import { newWorkItem, type useAppState } from '../state'
import WorkEditor from '../components/WorkEditor'
import WorkList from '../components/WorkList'
import WorkCalendar from '../components/WorkCalendar'
import ExportExcelModal from '../components/ExportExcelModal'

export type WorkFilter = 'open' | 'doing' | 'today' | 'overdue' | 'done' | 'all'
type ViewMode = 'list' | 'kanban' | 'calendar'
type SortBy = 'due' | 'priority' | 'created'

interface WorkSection {
  id: string
  label: string
  tone?: 'danger' | 'warn' | 'primary' | 'accent'
  items: WorkItem[]
}

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const val = localStorage.getItem(key) as T | null
    return val && allowed.includes(val) ? val : fallback
  } catch {
    return fallback
  }
}

export default function WorkPage({
  app,
  initialFilter,
  reportFilter,
  onClearReportFilter,
  onBackToReports
}: {
  app: ReturnType<typeof useAppState>
  initialFilter?: WorkFilter | null
  reportFilter?: ReportPeriodFilter | null
  onClearReportFilter?: () => void
  onBackToReports?: () => void
}) {
  const [view, setView] = useState<ViewMode>(() =>
    readStored('rian-work-view', ['list', 'kanban', 'calendar'] as const, 'list')
  )
  const [filter, setFilter] = useState<WorkFilter>(initialFilter ?? 'open')
  const [sortBy, setSortBy] = useState<SortBy>(() =>
    readStored('rian-work-sort', ['due', 'priority', 'created'] as const, 'due')
  )
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [onlyHigh, setOnlyHigh] = useState(false)
  const [query, setQuery] = useState('')
  const [batchMode, setBatchMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [editing, setEditing] = useState<WorkItem | null>(null)
  const clearComposerRef = useRef<(() => void) | null>(null)
  const [excelOpen, setExcelOpen] = useState(false)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverCol, setDragOverCol] = useState<WorkStatus | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem('rian-work-view', view)
    } catch {
      // ignore storage errors
    }
    if (view !== 'list') {
      setBatchMode(false)
      setSelectedIds(new Set())
    }
  }, [view])

  useEffect(() => {
    try {
      localStorage.setItem('rian-work-sort', sortBy)
    } catch {
      // ignore storage errors
    }
  }, [sortBy])

  useEffect(() => {
    if (initialFilter) {
      setView('list')
      setFilter(initialFilter)
    }
  }, [initialFilter])

  useEffect(() => {
    if (reportFilter) {
      setView('list')
      setActiveTag(null)
      setOnlyHigh(false)
      setQuery('')
      if (reportFilter.metric === 'created') {
        setSortBy('created')
      }
    }
  }, [reportFilter])

  const allTags = useMemo(() => {
    const set = new Set<string>()
    for (const w of app.state.workItems) {
      for (const t of w.tags) set.add(t)
    }
    return Array.from(set)
  }, [app.state.workItems])

  const baseMatched = useMemo(() => {
    const q = query.trim().toLowerCase()
    return app.state.workItems.filter((w) => {
      if (
        reportFilter &&
        !matchReportMetric(w, reportFilter.periodStart, reportFilter.periodEnd, reportFilter.refAt, reportFilter.metric)
      ) {
        return false
      }
      if (onlyHigh && w.priority !== 'high') return false
      if (activeTag && !w.tags.includes(activeTag)) return false
      if (!q) return true
      return (
        w.title.toLowerCase().includes(q) ||
        w.notes.toLowerCase().includes(q) ||
        (w.assignee?.toLowerCase().includes(q) ?? false) ||
        w.tags.some((t) => t.toLowerCase().includes(q)) ||
        (w.subtasks?.some((s) => s.title.toLowerCase().includes(q)) ?? false)
      )
    })
  }, [app.state.workItems, reportFilter, onlyHigh, activeTag, query])

  const sortItems = (arr: WorkItem[], mode: SortBy, forDone = false): WorkItem[] => {
    return [...arr].sort((a, b) => {
      if (forDone) {
        const tb = b.completedAt ? new Date(b.completedAt).getTime() : 0
        const ta = a.completedAt ? new Date(a.completedAt).getTime() : 0
        return tb - ta
      }
      if (a.status !== b.status && (a.status === 'done' || b.status === 'done')) {
        return a.status === 'done' ? 1 : -1
      }
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1
      if (mode === 'priority') {
        const pa = a.priority === 'high' ? 0 : 1
        const pb = b.priority === 'high' ? 0 : 1
        if (pa !== pb) return pa - pb
      } else if (mode === 'created') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      }
      return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
    })
  }

  const listItems = useMemo(() => {
    if (reportFilter) {
      return sortItems(baseMatched, sortBy, reportFilter.metric === 'done')
    }
    const filtered = baseMatched.filter((w) => {
      if (filter === 'done') return w.status === 'done'
      if (filter === 'open') return w.status !== 'done'
      if (filter === 'doing') return w.status === 'doing'
      if (filter === 'today') return w.status !== 'done' && isSameDay(new Date(w.dueAt), app.now)
      if (filter === 'overdue') return w.status !== 'done' && isPastDue(w.dueAt, app.now)
      return true
    })
    return sortItems(filtered, sortBy, filter === 'done')
  }, [baseMatched, reportFilter, filter, sortBy, app.now])

  const groupedSections = useMemo<WorkSection[] | null>(() => {
    if (sortBy !== 'due' || (filter !== 'open' && filter !== 'all') || listItems.length === 0) {
      return null
    }
    const todayStart = new Date(app.now.getFullYear(), app.now.getMonth(), app.now.getDate()).getTime()
    const sevenDaysEnd = todayStart + 8 * 86_400_000

    const overdue: WorkItem[] = []
    const today: WorkItem[] = []
    const week: WorkItem[] = []
    const later: WorkItem[] = []
    const done: WorkItem[] = []

    for (const w of listItems) {
      if (w.status === 'done') {
        done.push(w)
      } else if (isPastDue(w.dueAt, app.now)) {
        overdue.push(w)
      } else if (isSameDay(new Date(w.dueAt), app.now)) {
        today.push(w)
      } else if (new Date(w.dueAt).getTime() < sevenDaysEnd) {
        week.push(w)
      } else {
        later.push(w)
      }
    }

    const sections: WorkSection[] = []
    if (overdue.length) sections.push({ id: 'overdue', label: '已逾期', tone: 'danger', items: overdue })
    if (today.length) sections.push({ id: 'today', label: '今日到期', tone: 'warn', items: today })
    if (week.length) sections.push({ id: 'week', label: '近 7 天', tone: 'primary', items: week })
    if (later.length) sections.push({ id: 'later', label: '后续排期', items: later })
    if (done.length) sections.push({ id: 'done', label: '已完成', tone: 'accent', items: done })

    // Only group when items span at least 2 time horizons (keeps single-bucket lists clean)
    return sections.length > 1 ? sections : null
  }, [listItems, sortBy, filter, app.now])

  const kanbanCols = useMemo(() => {
    return {
      todo: sortItems(baseMatched.filter((w) => w.status === 'todo'), sortBy),
      doing: sortItems(baseMatched.filter((w) => w.status === 'doing'), sortBy),
      done: sortItems(baseMatched.filter((w) => w.status === 'done'), sortBy, true).slice(0, 20)
    }
  }, [baseMatched, sortBy])

  const isExisting = Boolean(editing && app.state.workItems.some((w) => w.id === editing.id))

  const handleDropToCol = (targetCol: WorkStatus): void => {
    if (draggingId) {
      const found = app.state.workItems.find((w) => w.id === draggingId)
      if (found && found.status !== targetCol) {
        app.setWorkStatus(draggingId, targetCol)
      }
    }
    setDraggingId(null)
    setDragOverCol(null)
  }

  const renderKanbanCard = (w: WorkItem, col: WorkStatus) => {
    const overdue = col !== 'done' && isPastDue(w.dueAt, app.now)
    const rel = col !== 'done' ? relativeDaysLabel(w.dueAt, app.now) : null
    const sub = w.subtasks ?? []
    const doneSub = sub.filter((s) => s.done).length
    const hasBadges = (col !== 'done' && w.priority === 'high') || Boolean(rel) || w.tags.length > 0

    return (
      <div
        key={w.id}
        draggable
        onDragStart={(e) => {
          setDraggingId(w.id)
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', w.id)
        }}
        onDragEnd={() => {
          setDraggingId(null)
          setDragOverCol(null)
        }}
        className={`kanban-card ${overdue ? 'overdue' : ''} ${draggingId === w.id ? 'dragging' : ''}`}
        onClick={() => setEditing(w)}
      >
        {hasBadges ? (
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 6 }}>
            {col !== 'done' && w.priority === 'high' ? <span className="tag danger">重点</span> : null}
            {rel ? (
              <span
                className={`tag ${
                  rel.tone === 'danger'
                    ? 'danger'
                    : rel.tone === 'warn'
                      ? 'warn'
                      : rel.tone === 'accent'
                        ? 'accent'
                        : ''
                }`}
              >
                {rel.text}
              </span>
            ) : null}
            {w.tags.map((t) => (
              <span key={t} className="tag">
                #{t}
              </span>
            ))}
          </div>
        ) : null}
        <div
          style={{
            fontWeight: 600,
            fontSize: 13.5,
            lineHeight: 1.45,
            textDecoration: col === 'done' ? 'line-through' : 'none'
          }}
        >
          {w.title}
        </div>
        <div className="muted" style={{ marginTop: 5 }}>
          截止 {formatDateCn(w.dueAt)}
          {w.assignee ? ` · @${w.assignee}` : ''}
          {sub.length > 0 ? ` · 步骤 ${doneSub}/${sub.length}` : ''}
          {w.focusMinutes ? ` · 专注 ${w.focusMinutes}m` : ''}
        </div>
        <div className="kanban-card-foot" onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', gap: 4 }}>
            {col === 'todo' ? (
              <button className="mini-btn" onClick={() => app.setWorkStatus(w.id, 'doing')}>
                推进 <ArrowRight size={11} />
              </button>
            ) : null}
            {col === 'doing' ? (
              <>
                <button className="mini-btn ghost" onClick={() => app.setWorkStatus(w.id, 'todo')} title="退回待办">
                  <RotateCcw size={11} />
                </button>
                <button
                  className="mini-btn"
                  onClick={() => app.startFocus(undefined, w.id)}
                  title={`开启 ${app.defaultFocusMinutes} 分钟专注`}
                >
                  <Play size={11} /> 专注
                </button>
              </>
            ) : null}
            {col === 'done' ? (
              <button className="mini-btn ghost" onClick={() => app.setWorkStatus(w.id, 'todo')}>
                <RotateCcw size={11} /> 重开
              </button>
            ) : null}
          </div>
          {col !== 'done' ? (
            <button
              className="mini-btn"
              style={{ background: 'var(--forest-soft)', color: 'var(--forest)' }}
              onClick={() => app.setWorkStatus(w.id, 'done')}
            >
              <Check size={11} /> 完成
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  const toggleSelect = (id: string): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const exitBatchMode = (): void => {
    setBatchMode(false)
    setSelectedIds(new Set())
  }

  const activeSelectedIds = useMemo(
    () => listItems.filter((w) => selectedIds.has(w.id)).map((w) => w.id),
    [listItems, selectedIds]
  )
  const allVisibleSelected = listItems.length > 0 && activeSelectedIds.length === listItems.length

  const workListCommonProps = {
    now: app.now,
    selectable: batchMode,
    selectedIds,
    onToggleSelect: toggleSelect,
    onToggle: (w: WorkItem) => app.toggleWork(w),
    onOpen: setEditing,
    onDelete: (w: WorkItem) => app.deleteWork(w.id),
    onStartFocus: (w: WorkItem) => app.startFocus(undefined, w.id),
    onTogglePin: (id: string) => app.togglePinWork(id),
    onToggleSubtask: (wId: string, sId: string) => app.toggleSubtask(wId, sId),
    onAddSubtask: (wId: string, title: string) => app.addSubtask(wId, title),
    onCycleDoing: (w: WorkItem) => app.setWorkStatus(w.id, w.status === 'doing' ? 'todo' : 'doing'),
    onPostponeOneDay: (w: WorkItem) => app.postponeWorkItem(w.id, 1),
    onTagClick: (t: string) => setActiveTag((cur) => (cur === t ? null : t))
  }

  const hasActiveFilter = Boolean(query.trim() || activeTag || onlyHigh)
  const clearAllFilters = (): void => {
    setQuery('')
    setActiveTag(null)
    setOnlyHigh(false)
    onClearReportFilter?.()
  }

  return (
    <>
      <PageHead
        title="工作事项"
        sub="自然语言快速排期、按时间轴分组扫描，支持列表、可拖拽看板与月历三视图。"
        right={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              className="btn ghost small"
              onClick={() => setExcelOpen(true)}
              title="按标准模板导出本月完成情况与下月计划 Excel (.xlsx)"
            >
              <FileSpreadsheet size={13} color="var(--forest)" /> 导出 Excel
            </button>
            <div className="seg-tabs">
              <button type="button" className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
                <LayoutList size={12} /> 列表
              </button>
              <button type="button" className={view === 'kanban' ? 'on' : ''} onClick={() => setView('kanban')}>
                <Columns3 size={12} /> 看板
              </button>
              <button type="button" className={view === 'calendar' ? 'on' : ''} onClick={() => setView('calendar')}>
                <CalendarDays size={12} /> 月历
              </button>
            </div>
          </div>
        }
      />

      <QuickComposer
        app={app}
        compact
        onOpenDetailed={(draftItem, clearInput) => {
          clearComposerRef.current = clearInput
          setEditing(draftItem)
        }}
      />

      {reportFilter ? (
        <div className="report-drill-banner">
          <div className="report-drill-info">
            <BookOpenText size={16} color="var(--primary)" />
            <span>
              来自「<b>{reportFilter.reportTitle}</b>」·{' '}
              <span className="tag primary">{reportFilter.metricLabel}</span>（共 {listItems.length} 项）
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {onBackToReports ? (
              <button type="button" className="btn ghost small" onClick={onBackToReports}>
                <ArrowLeft size={13} />
                返回周报月报
              </button>
            ) : null}
            <button
              type="button"
              className="btn ghost small"
              onClick={() => {
                onClearReportFilter?.()
                setFilter('open')
              }}
            >
              <X size={13} />
              清除周期筛选
            </button>
          </div>
        </div>
      ) : null}

      <div className="work-toolbar">
        {view === 'list' ? (
          <div className="seg-tabs">
            {(
              [
                ['open', `未完成 (${app.stats.open})`],
                ['doing', `进行中 (${app.stats.doing})`],
                ['today', `今日 (${app.stats.dueToday})`],
                ['overdue', app.stats.overdue > 0 ? `逾期 (${app.stats.overdue})` : '逾期'],
                ['done', `已完成 (${app.stats.done})`],
                ['all', '全部']
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={!reportFilter && filter === id ? 'on' : ''}
                onClick={() => {
                  if (reportFilter) onClearReportFilter?.()
                  setFilter(id)
                }}
              >
                {label}
              </button>
            ))}
          </div>
        ) : view === 'kanban' ? (
          <div className="muted">可直接拖拽卡片跨列流转状态，点击卡片可编辑子步骤与提醒规则。</div>
        ) : (
          <div className="muted">按截止日全景俯瞰整月排期，支持拖拽任务胶囊跨日改期，点击「+」直达当天新建。</div>
        )}

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {view !== 'calendar' ? (
            <select
              className="toolbar-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
            >
              <option value="due">按截止分组</option>
              <option value="priority">按优先级</option>
              <option value="created">按最新创建</option>
            </select>
          ) : null}

          <div className="search-wrap">
            <Search size={14} className="search-icon" />
            <input
              className="search-bar"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索标题、标签、责任人..."
            />
            {query ? (
              <button className="search-clear" onClick={() => setQuery('')} title="清空搜索">
                <X size={13} />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {app.state.workItems.length > 0 ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 14
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`sample-pill ${onlyHigh ? 'active-danger' : ''}`}
              onClick={() => setOnlyHigh((v) => !v)}
              title="只显示标记为「重点」的事项"
            >
              <Flag size={12} />
              只看重点
            </button>
            {allTags.length > 0 ? (
              <>
                <span className="muted" style={{ marginLeft: 4 }}>
                  标签：
                </span>
                <button
                  className={`sample-pill ${activeTag === null ? 'active' : ''}`}
                  onClick={() => setActiveTag(null)}
                >
                  全部
                </button>
                {allTags.map((t) => (
                  <button
                    key={t}
                    className={`sample-pill ${activeTag === t ? 'active' : ''}`}
                    onClick={() => setActiveTag(activeTag === t ? null : t)}
                  >
                    #{t}
                  </button>
                ))}
              </>
            ) : null}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {view === 'list' && listItems.length > 0 ? (
              <button
                type="button"
                className={`btn ghost small ${batchMode ? 'active-outline' : ''}`}
                onClick={() => {
                  if (batchMode) exitBatchMode()
                  else setBatchMode(true)
                }}
              >
                <CheckSquare size={13} />
                {batchMode ? '退出批量' : '批量管理'}
              </button>
            ) : null}
            {hasActiveFilter ? (
              <button className="btn ghost small" onClick={clearAllFilters}>
                <X size={12} />
                清除筛选
              </button>
            ) : null}
            {app.stats.overdue > 0 ? (
              <button className="btn ghost small" onClick={() => app.postponeOverdue(1)}>
                <FastForward size={12} />
                顺延全部逾期至明天
              </button>
            ) : null}
            {app.stats.done > 0 ? (
              <button className="btn ghost small" onClick={app.clearCompletedWork}>
                <Trash2 size={12} />
                清理已完成 ({app.stats.done})
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {batchMode && view === 'list' ? (
        <div className="batch-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn ghost small"
              onClick={() => {
                if (allVisibleSelected) setSelectedIds(new Set())
                else setSelectedIds(new Set(listItems.map((w) => w.id)))
              }}
            >
              {allVisibleSelected ? '取消全选' : `全选当前 (${listItems.length})`}
            </button>
            <span className="muted">
              已选 <b style={{ color: 'var(--primary)' }}>{activeSelectedIds.length}</b> 项
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn forest small"
              disabled={activeSelectedIds.length === 0}
              onClick={() => {
                app.batchCompleteWork(activeSelectedIds)
                exitBatchMode()
              }}
            >
              <Check size={13} />
              批量完成
            </button>
            <button
              type="button"
              className="btn ghost small"
              disabled={activeSelectedIds.length === 0}
              onClick={() => {
                app.batchPostponeWork(activeSelectedIds, 1)
                exitBatchMode()
              }}
            >
              <CalendarPlus size={13} />
              顺延 1 天
            </button>
            <button
              type="button"
              className="btn ghost small"
              disabled={activeSelectedIds.length === 0}
              onClick={() => {
                app.batchSetPriority(activeSelectedIds, 'high')
                exitBatchMode()
              }}
            >
              <Flag size={13} />
              标为重点
            </button>
            <button
              type="button"
              className="btn danger small"
              disabled={activeSelectedIds.length === 0}
              onClick={() => {
                app.batchDeleteWork(activeSelectedIds)
                exitBatchMode()
              }}
            >
              <Trash2 size={13} />
              批量删除
            </button>
          </div>
        </div>
      ) : null}

      {view === 'list' ? (
        <div className="card">
          {groupedSections ? (
            <div className="work-groups">
              {groupedSections.map((sec) => (
                <section key={sec.id} className="work-group">
                  <div className="work-group-head">
                    <span className={`work-group-title ${sec.tone ?? ''}`}>{sec.label}</span>
                    <span className={`tag ${sec.tone ?? ''}`}>{sec.items.length}</span>
                  </div>
                  <WorkList items={sec.items} empty="" {...workListCommonProps} />
                </section>
              ))}
            </div>
          ) : (
            <WorkList
              items={listItems}
              empty={
                reportFilter
                  ? `「${reportFilter.reportTitle}」中暂无「${reportFilter.metricLabel}」对应的事项。`
                  : hasActiveFilter
                    ? '没有匹配当前筛选条件的工作项。'
                    : '当前列表为空，按 N 在上方输入一句话即可快速创建。'
              }
              emptyAction={
                reportFilter && onBackToReports
                  ? {
                      label: '返回周报月报',
                      onClick: onBackToReports
                    }
                  : hasActiveFilter
                    ? {
                        label: '清除筛选条件',
                        onClick: clearAllFilters
                      }
                    : app.state.workItems.length === 0
                      ? { label: '导入 3 条体验示例', onClick: app.loadDemoWork }
                      : undefined
              }
              {...workListCommonProps}
            />
          )}
        </div>
      ) : view === 'calendar' ? (
        <WorkCalendar
          items={baseMatched}
          now={app.now}
          onOpen={setEditing}
          onToggle={(w) => app.toggleWork(w)}
          onReschedule={(wId, date) => app.rescheduleWorkItem(wId, date)}
          onCycleDoing={(w) => app.setWorkStatus(w.id, w.status === 'doing' ? 'todo' : 'doing')}
          onPostponeOneDay={(w) => app.postponeWorkItem(w.id, 1)}
          onStartFocus={(w) => app.startFocus(undefined, w.id)}
          onCreateForDate={(date) => {
            const due = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 18, 0, 0, 0)
            setEditing(newWorkItem({ dueAt: due.toISOString() }))
          }}
        />
      ) : (
        <div className="kanban-grid">
          {(
            [
              {
                id: 'todo' as const,
                label: '待办事项',
                tone: '',
                badgeTone: '',
                items: kanbanCols.todo,
                emptyText: '暂无待办，可将卡片拖入此列'
              },
              {
                id: 'doing' as const,
                label: '推进中',
                tone: 'var(--primary)',
                badgeTone: 'primary',
                items: kanbanCols.doing,
                emptyText: '拖入事项开始推进'
              },
              {
                id: 'done' as const,
                label: '已完成（近 20 条）',
                tone: 'var(--forest)',
                badgeTone: 'accent',
                items: kanbanCols.done,
                emptyText: '拖入事项标记完成'
              }
            ]
          ).map((col) => (
            <div
              key={col.id}
              className={`kanban-col ${dragOverCol === col.id ? 'drag-over' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                if (dragOverCol !== col.id) setDragOverCol(col.id)
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDragOverCol((prev) => (prev === col.id ? null : prev))
                }
              }}
              onDrop={(e) => {
                e.preventDefault()
                handleDropToCol(col.id)
              }}
            >
              <div className="kanban-col-head">
                <span style={col.tone ? { color: col.tone } : undefined}>{col.label}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {col.id !== 'done' ? (
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 24, height: 24 }}
                      title={col.id === 'todo' ? '新建待办事项' : '新建进行中事项'}
                      onClick={() => setEditing(newWorkItem({ status: col.id }))}
                    >
                      <Plus size={14} />
                    </button>
                  ) : null}
                  <span className={`tag ${col.badgeTone}`}>{col.items.length}</span>
                </div>
              </div>
              <div className="kanban-cards">
                {col.items.length ? (
                  col.items.map((w) => renderKanbanCard(w, col.id))
                ) : (
                  <div className="empty">{col.emptyText}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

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
      <ExportExcelModal open={excelOpen} app={app} onClose={() => setExcelOpen(false)} />
    </>
  )
}
