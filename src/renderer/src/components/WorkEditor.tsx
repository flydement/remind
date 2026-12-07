import { useEffect, useMemo, useRef, useState } from 'react'
import { Copy, Pin, Play, Plus, Trash2, X } from 'lucide-react'
import {
  buildDefaultNotifyTimes,
  normalizeNotifyTimes,
  normalizePriority,
  type NotifyFrequency,
  type RepeatRule,
  type SubtaskItem,
  type WorkItem,
  type WorkPriority,
  type WorkStatus
} from '@shared/types'
import { createId } from '@shared/ids'
import { previewNotifyDate } from '@shared/parser'
import { addDays, pad2, startOfWeek } from '@shared/time'
import type { useAppState } from '../state'

function toDateInput(iso: string): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return ''
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

function makeDueAt(date: Date): string {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 18, 0, 0, 0).toISOString()
}

function diffDaysFromToday(dueIso: string, now: Date): number {
  const due = new Date(dueIso)
  const a = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime()
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return Math.max(0, Math.round((a - b) / 86_400_000))
}

export default function WorkEditor({
  item,
  app,
  onClose,
  onSave,
  onDelete
}: {
  item: WorkItem
  app?: ReturnType<typeof useAppState>
  onClose: () => void
  onSave: (item: WorkItem) => void
  onDelete?: (item: WorkItem) => void
}) {
  const titleRef = useRef<HTMLInputElement | null>(null)
  const [draft, setDraft] = useState<WorkItem>({
    ...item,
    priority: normalizePriority(item.priority),
    tags: item.tags ?? [],
    subtasks: item.subtasks ?? []
  })
  const [tagInput, setTagInput] = useState('')
  const [subtaskInput, setSubtaskInput] = useState('')

  useEffect(() => {
    setDraft({
      ...item,
      priority: normalizePriority(item.priority),
      tags: item.tags ?? [],
      subtasks: item.subtasks ?? []
    })
    setTagInput('')
    setSubtaskInput('')
    if (!item.title.trim()) {
      window.setTimeout(() => titleRef.current?.focus(), 20)
    }
  }, [item])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        onClose()
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        onSave({
          ...draft,
          title: draft.title.trim() || '未命名工作项',
          updatedAt: new Date().toISOString()
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onSave, draft])

  const notifySlots = useMemo(
    () => normalizeNotifyTimes(draft.notify.times, draft.notify.time),
    [draft.notify.times, draft.notify.time]
  )

  const preview = useMemo(
    () =>
      previewNotifyDate(
        draft.dueAt,
        draft.notify.advanceDays,
        draft.notify.time,
        draft.notify.frequency,
        draft.notify.times
      ),
    [draft.dueAt, draft.notify.advanceDays, draft.notify.time, draft.notify.frequency, draft.notify.times]
  )

  const setDailyNotifyCount = (count: number): void => {
    const nextTimes = buildDefaultNotifyTimes(notifySlots[0] || draft.notify.time || '09:00', count)
    setDraft({
      ...draft,
      notify: {
        ...draft.notify,
        time: nextTimes[0],
        times: count > 1 ? nextTimes : undefined
      }
    })
  }

  const updateNotifySlot = (index: number, value: string): void => {
    if (!value) return
    const next = [...notifySlots]
    next[index] = value
    const normalized = normalizeNotifyTimes(next, value)
    setDraft({
      ...draft,
      notify: {
        ...draft.notify,
        time: normalized[0],
        times: normalized.length > 1 ? normalized : undefined
      }
    })
  }

  const suggestedTags = useMemo(() => {
    if (!app) return []
    const set = new Set<string>()
    for (const w of app.state.workItems) {
      for (const t of w.tags) {
        if (!draft.tags.includes(t)) set.add(t)
      }
    }
    return Array.from(set).slice(0, 6)
  }, [app, draft.tags])

  const now = app?.now ?? new Date()
  const focusMins = app?.defaultFocusMinutes ?? 25

  const dateShortcuts = useMemo(() => {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const tomorrow = addDays(today, 1)
    const nextMonday = addDays(startOfWeek(today), 7)
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0)
    return [
      { label: '今天', iso: makeDueAt(today) },
      { label: '明天', iso: makeDueAt(tomorrow) },
      { label: '下周一', iso: makeDueAt(nextMonday) },
      { label: '月底', iso: makeDueAt(monthEnd) }
    ]
  }, [now])

  const handleDateChange = (raw: string): void => {
    if (!raw) return
    const parts = raw.split('-').map(Number)
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return
    const [y, m, d] = parts
    const next = new Date(y, m - 1, d, 18, 0, 0, 0)
    if (!Number.isFinite(next.getTime())) return
    setDraft({ ...draft, dueAt: next.toISOString() })
  }

  const addTag = (raw?: string): void => {
    const clean = (raw ?? tagInput).trim().replace(/^#+/, '')
    if (!clean) return
    if (!draft.tags.includes(clean)) {
      setDraft({ ...draft, tags: [...draft.tags, clean] })
    }
    if (raw === undefined) setTagInput('')
  }

  const removeTag = (t: string): void => {
    setDraft({ ...draft, tags: draft.tags.filter((x) => x !== t) })
  }

  const addSubtask = (): void => {
    const clean = subtaskInput.trim()
    if (!clean) return
    const nextSub: SubtaskItem = { id: createId('st'), title: clean, done: false }
    setDraft({ ...draft, subtasks: [...(draft.subtasks ?? []), nextSub] })
    setSubtaskInput('')
  }

  const toggleSub = (id: string): void => {
    setDraft({
      ...draft,
      subtasks: (draft.subtasks ?? []).map((s) => (s.id === id ? { ...s, done: !s.done } : s))
    })
  }

  const removeSub = (id: string): void => {
    setDraft({
      ...draft,
      subtasks: (draft.subtasks ?? []).filter((s) => s.id !== id)
    })
  }

  const subtasks = draft.subtasks ?? []
  const doneSubCount = subtasks.filter((s) => s.done).length
  const subPct = subtasks.length > 0 ? Math.round((doneSubCount / subtasks.length) * 100) : 0
  const daysUntilDue = diffDaysFromToday(draft.dueAt, now)

  const handleDuplicate = (): void => {
    if (!app) return
    const nowIsoStr = new Date().toISOString()
    const cloned: WorkItem = {
      ...draft,
      id: createId('wk'),
      title: `${draft.title.trim() || '未命名工作项'}（副本）`,
      status: 'todo',
      completedAt: undefined,
      focusMinutes: 0,
      createdAt: nowIsoStr,
      updatedAt: nowIsoStr,
      subtasks: (draft.subtasks ?? []).map((s) => ({ ...s, id: createId('st'), done: false })),
      notify: { ...draft.notify, lastFiredAt: undefined, snoozedUntil: undefined }
    }
    app.saveWork(cloned)
    onClose()
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="card sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <h3>工作项配置</h3>
            <button
              type="button"
              className={`icon-btn ${draft.pinned ? 'active' : ''}`}
              title={draft.pinned ? '取消置顶' : '置顶该事项'}
              onClick={() => setDraft({ ...draft, pinned: !draft.pinned })}
            >
              <Pin size={14} />
            </button>
            {app && onDelete ? (
              <button
                type="button"
                className="icon-btn"
                title="复制为新事项（保留标签、子步骤与提醒设置）"
                onClick={handleDuplicate}
              >
                <Copy size={14} />
              </button>
            ) : null}
            {draft.focusMinutes ? (
              <span className="tag accent">累计专注 {draft.focusMinutes}m</span>
            ) : null}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {app && draft.status !== 'done' ? (
              <button
                type="button"
                className="btn ghost small"
                onClick={() => {
                  onSave({
                    ...draft,
                    title: draft.title.trim() || '未命名工作项',
                    updatedAt: new Date().toISOString()
                  })
                  app.startFocus(focusMins, draft.id)
                }}
              >
                <Play size={12} />
                专注 {focusMins}m
              </button>
            ) : null}
            <button className="icon-btn" onClick={onClose} title="关闭 (Esc)">
              <X size={16} />
            </button>
          </div>
        </div>

        {draft.sourceText ? (
          <p className="muted" style={{ margin: '4px 0 0' }}>
            解析自：「{draft.sourceText}」
          </p>
        ) : null}

        <div className="field" style={{ marginTop: 12 }}>
          <label>事项名称</label>
          <input
            ref={titleRef}
            value={draft.title}
            placeholder="请输入工作项名称"
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </div>

        <div className="form-grid">
          <div className="field">
            <label>当前状态</label>
            <div className="seg-tabs seg-tabs-full">
              {(
                [
                  ['todo', '待办'],
                  ['doing', '进行中'],
                  ['done', '已完成']
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  type="button"
                  className={draft.status === st ? 'on' : ''}
                  onClick={() => setDraft({ ...draft, status: st as WorkStatus })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>优先级</label>
            <div className="seg-tabs seg-tabs-full">
              {(
                [
                  ['normal', '一般工作'],
                  ['high', '重点优先']
                ] as const
              ).map(([p, label]) => (
                <button
                  key={p}
                  type="button"
                  className={draft.priority === p ? (p === 'high' ? 'on danger-seg' : 'on') : ''}
                  onClick={() => setDraft({ ...draft, priority: p as WorkPriority })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>截止日期</label>
            <input
              type="date"
              value={toDateInput(draft.dueAt)}
              onChange={(e) => handleDateChange(e.target.value)}
            />
            <div className="preset-pills">
              {dateShortcuts.map((sc) => {
                const active = toDateInput(draft.dueAt) === toDateInput(sc.iso)
                return (
                  <button
                    key={sc.label}
                    type="button"
                    className={`preset-pill ${active ? 'active' : ''}`}
                    onClick={() => setDraft({ ...draft, dueAt: sc.iso })}
                  >
                    {sc.label}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="field">
            <label>循环周期</label>
            <select
              value={draft.repeat}
              onChange={(e) => setDraft({ ...draft, repeat: e.target.value as RepeatRule })}
            >
              <option value="none">不重复</option>
              <option value="daily">每天重复</option>
              <option value="weekdays">每个工作日</option>
              <option value="weekly">每周重复</option>
              <option value="monthly">每月重复</option>
            </select>
          </div>
          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label>责任人（选填，用于导出 Excel 工作台账）</label>
            <input
              value={draft.assignee ?? ''}
              placeholder={app?.state.settings.owner ? `未填则默认使用「${app.state.settings.owner}」` : '例如：张三'}
              onChange={(e) => setDraft({ ...draft, assignee: e.target.value })}
            />
          </div>
        </div>

        <div className="field" style={{ marginTop: 12 }}>
          <label>分类标签</label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {draft.tags.map((t) => (
              <span key={t} className="tag primary">
                #{t}
                <button
                  type="button"
                  style={{
                    border: 0,
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer',
                    padding: '0 0 0 3px'
                  }}
                  onClick={() => removeTag(t)}
                >
                  ×
                </button>
              </span>
            ))}
            <div style={{ display: 'flex', gap: 6, flex: 1, minWidth: 160 }}>
              <input
                value={tagInput}
                placeholder="输入标签后按回车添加（如 研发、汇报）"
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault()
                    addTag()
                  }
                }}
              />
              <button type="button" className="btn ghost small" onClick={() => addTag()}>
                添加
              </button>
            </div>
          </div>
          {suggestedTags.length > 0 ? (
            <div className="preset-pills" style={{ marginTop: 4 }}>
              <span className="muted" style={{ fontSize: 11, alignSelf: 'center' }}>
                常用：
              </span>
              {suggestedTags.map((t) => (
                <button key={t} type="button" className="preset-pill" onClick={() => addTag(t)}>
                  + #{t}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="field" style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label>子任务拆解 {subtasks.length > 0 ? `(${doneSubCount}/${subtasks.length})` : ''}</label>
            {subtasks.length > 0 ? (
              <span className="muted" style={{ fontSize: 11.5 }}>
                完成度 {subPct}%
              </span>
            ) : null}
          </div>
          {subtasks.length > 0 ? (
            <>
              <div className="sidebar-progress" style={{ margin: '0 0 6px' }}>
                <div className="sidebar-progress-bar accent" style={{ width: `${subPct}%` }} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 6 }}>
                {subtasks.map((st) => (
                  <div key={st.id} className={`subtask-row ${st.done ? 'done' : ''}`}>
                    <button
                      type="button"
                      className={`check ${st.done ? 'on' : ''}`}
                      style={{ width: 16, height: 16, marginTop: 0 }}
                      onClick={() => toggleSub(st.id)}
                    />
                    <span style={{ flex: 1, cursor: 'pointer' }} onClick={() => toggleSub(st.id)}>
                      {st.title}
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 22, height: 22 }}
                      onClick={() => removeSub(st.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          ) : null}
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              value={subtaskInput}
              placeholder="拆解可执行小步骤，按回车快速添加..."
              onChange={(e) => setSubtaskInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addSubtask()
                }
              }}
            />
            <button type="button" className="btn ghost small" onClick={addSubtask}>
              <Plus size={13} />
              添加步骤
            </button>
          </div>
        </div>

        <div className="switch" style={{ marginTop: 10 }}>
          <div>
            <b>启用定时提醒</b>
            <div className="muted">预计推送时间：{preview}</div>
          </div>
          <button
            type="button"
            className={`toggle ${draft.notify.enabled ? 'on' : ''}`}
            onClick={() => setDraft({ ...draft, notify: { ...draft.notify, enabled: !draft.notify.enabled } })}
          />
        </div>

        {draft.notify.enabled ? (
          <>
            <div className="preset-pills" style={{ marginTop: 8 }}>
              <button
                type="button"
                className={`preset-pill ${draft.notify.advanceDays === 0 && draft.notify.frequency === 'once' ? 'active' : ''}`}
                onClick={() =>
                  setDraft({ ...draft, notify: { ...draft.notify, advanceDays: 0, frequency: 'once' } })
                }
              >
                当天提醒
              </button>
              <button
                type="button"
                className={`preset-pill ${draft.notify.advanceDays === 1 && draft.notify.frequency === 'once' ? 'active' : ''}`}
                onClick={() =>
                  setDraft({ ...draft, notify: { ...draft.notify, advanceDays: 1, frequency: 'once' } })
                }
              >
                提前 1 天
              </button>
              <button
                type="button"
                className={`preset-pill ${draft.notify.advanceDays === 3 && draft.notify.frequency === 'once' ? 'active' : ''}`}
                onClick={() =>
                  setDraft({ ...draft, notify: { ...draft.notify, advanceDays: 3, frequency: 'once' } })
                }
              >
                提前 3 天
              </button>
              <button
                type="button"
                className={`preset-pill ${draft.notify.advanceDays === daysUntilDue && draft.notify.frequency === 'daily' ? 'active' : ''}`}
                onClick={() =>
                  setDraft({
                    ...draft,
                    notify: { ...draft.notify, advanceDays: daysUntilDue, frequency: 'daily' }
                  })
                }
              >
                从今天起每天
              </button>
            </div>
            <div className="form-grid" style={{ marginTop: 8 }}>
              <div className="field">
                <label>提前天数</label>
                <input
                  type="number"
                  min={0}
                  value={draft.notify.advanceDays}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      notify: { ...draft.notify, advanceDays: Math.max(0, Number(e.target.value) || 0) }
                    })
                  }
                />
              </div>
              <div className="field">
                <label>提醒频次</label>
                <select
                  value={draft.notify.frequency}
                  onChange={(e) => {
                    const nextFreq = e.target.value as NotifyFrequency
                    setDraft({
                      ...draft,
                      notify: {
                        ...draft.notify,
                        frequency: nextFreq,
                        times: nextFreq === 'hourly' ? undefined : draft.notify.times
                      }
                    })
                  }}
                >
                  <option value="once">仅提醒日当天</option>
                  <option value="daily">每天提醒直到截止日</option>
                  <option value="weekdays">每个工作日提醒</option>
                  <option value="hourly">每小时提醒（提醒日当天起）</option>
                </select>
              </div>
              {draft.notify.frequency !== 'hourly' ? (
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>每日提醒次数（支持 1 ~ 4 次多时段提醒）</label>
                  <div className="seg-tabs seg-tabs-full">
                    {([1, 2, 3, 4] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        className={notifySlots.length === cnt ? 'on' : ''}
                        onClick={() => setDailyNotifyCount(cnt)}
                      >
                        每天 {cnt} 次
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label>
                  {draft.notify.frequency === 'hourly'
                    ? '起始提醒时刻'
                    : notifySlots.length > 1
                      ? `提醒时刻（共 ${notifySlots.length} 个时段）`
                      : '提醒时刻'}
                </label>
                {draft.notify.frequency === 'hourly' || notifySlots.length <= 1 ? (
                  <>
                    <input
                      type="time"
                      value={draft.notify.time}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          notify: { ...draft.notify, time: e.target.value || '09:00', times: undefined }
                        })
                      }
                    />
                    <div className="preset-pills">
                      {(['09:00', '10:00', '14:00', '17:30'] as const).map((tm) => (
                        <button
                          key={tm}
                          type="button"
                          className={`preset-pill ${draft.notify.time === tm ? 'active' : ''}`}
                          onClick={() =>
                            setDraft({ ...draft, notify: { ...draft.notify, time: tm, times: undefined } })
                          }
                        >
                          {tm}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="form-grid" style={{ gap: 8 }}>
                    {notifySlots.map((tm, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                          第 {idx + 1} 次
                        </span>
                        <input
                          type="time"
                          value={tm}
                          onChange={(e) => updateNotifySlot(idx, e.target.value)}
                          style={{ flex: 1 }}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : null}

        <div className="field" style={{ marginTop: 12 }}>
          <label>备注说明</label>
          <textarea
            rows={2}
            value={draft.notes}
            placeholder="补充背景信息、文档链接或验收标准..."
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
          />
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            marginTop: 18,
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div>
            {onDelete ? (
              <button
                type="button"
                className="btn ghost small"
                style={{ color: 'var(--danger)' }}
                onClick={() => onDelete(draft)}
              >
                <Trash2 size={13} />
                删除事项
              </button>
            ) : null}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="muted desktop-only-hint" style={{ marginRight: 4 }}>
              Ctrl+Enter 保存
            </span>
            <button type="button" className="btn ghost" onClick={onClose}>
              取消
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                onSave({
                  ...draft,
                  title: draft.title.trim() || '未命名工作项',
                  updatedAt: new Date().toISOString()
                })
              }
            >
              保存更改
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
