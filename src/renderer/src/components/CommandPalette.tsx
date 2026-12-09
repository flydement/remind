import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Award,
  BellOff,
  BookOpenText,
  Cat,
  CheckCircle2,
  ClipboardList,
  CornerDownLeft,
  FileSpreadsheet,
  HeartPulse,
  Keyboard,
  LayoutDashboard,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Timer
} from 'lucide-react'
import { THEME_OPTIONS, type PageId, type WorkItem } from '@shared/types'
import { parseWorkText, previewNotifyDate } from '@shared/parser'
import { upsertReport } from '@shared/reports'
import { formatDateCn, toLocalDate } from '@shared/time'
import { newWorkItem, type useAppState } from '../state'

interface CommandEntry {
  id: string
  group: string
  title: string
  hint?: string
  searchExtra?: string
  icon: typeof Search
  run: () => void
}

export default function CommandPalette({
  open,
  onClose,
  app,
  go,
  onEditWork,
  onOpenExcel,
  onOpenShortcuts,
  sidebarCollapsed,
  onToggleSidebar
}: {
  open: boolean
  onClose: () => void
  app: ReturnType<typeof useAppState>
  go: (p: PageId) => void
  onEditWork: (w: WorkItem) => void
  onOpenExcel: () => void
  onOpenShortcuts?: () => void
  sidebarCollapsed?: boolean
  onToggleSidebar?: () => void
}) {
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIdx(0)
    window.setTimeout(() => inputRef.current?.focus(), 10)
  }, [open])

  const entries = useMemo<CommandEntry[]>(() => {
    const focusMins = app.defaultFocusMinutes
    const base: CommandEntry[] = [
      {
        id: 'act-new-work',
        group: '快捷操作',
        title: '新建工作事项',
        hint: '前往快速录入框',
        icon: Plus,
        run: () => {
          go('work')
          window.setTimeout(() => {
            const el = document.querySelector<HTMLInputElement>('[data-quick-composer="true"]')
            el?.focus()
          }, 40)
        }
      },
      {
        id: 'act-focus',
        group: '快捷操作',
        title: app.focusTimer.active ? '结束当前专注计时' : `开启 ${focusMins} 分钟番茄专注`,
        hint: app.focusTimer.active ? '停止计时' : '沉浸专注模式',
        icon: Timer,
        run: () => {
          if (app.focusTimer.active) app.stopFocus()
          else app.startFocus(focusMins)
        }
      },
      ...(app.focusTimer.active
        ? [
            {
              id: 'act-focus-extend',
              group: '快捷操作',
              title: '延长当前番茄专注 5 分钟',
              hint: '+5m 不中断心流',
              icon: Timer,
              run: () => app.extendFocus(5)
            }
          ]
        : []),
      {
        id: 'act-shuffle-quote',
        group: '快捷操作',
        title: '换一条今日寄语 / 喵语',
        hint: '随机刷新文库卡片',
        icon: RefreshCw,
        run: () => app.shuffleQuote()
      },
      ...(onToggleSidebar
        ? [
            {
              id: 'act-toggle-sidebar',
              group: '快捷操作',
              title: sidebarCollapsed ? '展开左侧菜单栏' : '收起左侧菜单栏（极简图标模式）',
              hint: '适配小屏 PC 空间',
              icon: sidebarCollapsed ? PanelLeftOpen : PanelLeftClose,
              run: () => onToggleSidebar()
            }
          ]
        : []),
      {
        id: 'act-export-excel',
        group: '快捷操作',
        title: '导出月度工作台账 Excel (.xlsx)',
        hint: '按重点 / 一般工作分组导出',
        icon: FileSpreadsheet,
        run: () => onOpenExcel()
      },
      {
        id: 'act-weekly-report',
        group: '快捷操作',
        title: '生成 / 刷新本周周报',
        hint: '自动汇总并跳转',
        icon: BookOpenText,
        run: () => {
          app.patch((s) => upsertReport(s, 'weekly', new Date(), 'executive'))
          go('reports')
        }
      },
      {
        id: 'act-monthly-report',
        group: '快捷操作',
        title: '生成 / 刷新本月月报',
        hint: '自动汇总并跳转',
        icon: BookOpenText,
        run: () => {
          app.patch((s) => upsertReport(s, 'monthly', new Date(), 'executive'))
          go('reports')
        }
      },
      {
        id: 'act-dnd',
        group: '快捷操作',
        title: app.stats.dndActive ? '关闭勿扰模式（恢复通知）' : '开启 60 分钟会议勿扰',
        hint: app.stats.dndActive ? '当前勿扰中' : '暂停弹窗与提示音',
        icon: BellOff,
        run: () => app.setDndMinutes(app.stats.dndActive ? 0 : 60)
      },
      ...(app.stats.overdue > 0
        ? [
            {
              id: 'act-postpone',
              group: '快捷操作',
              title: `将 ${app.stats.overdue} 项逾期任务顺延至明天`,
              hint: '批量重排期',
              icon: ClipboardList,
              run: () => app.postponeOverdue(1)
            }
          ]
        : []),
      ...(onOpenShortcuts
        ? [
            {
              id: 'act-shortcuts',
              group: '快捷操作',
              title: '查看键盘快捷键与效率技巧',
              hint: '按 ? 随时呼出',
              searchExtra: '快捷键 键盘 帮助 技巧 拖拽 shortcuts',
              icon: Keyboard,
              run: () => onOpenShortcuts()
            }
          ]
        : []),
      {
        id: 'act-custom-appearance',
        group: '外观主题',
        title: '新建 / 管理自定义命名主题',
        hint: '前往界面外观主题定制',
        searchExtra: '颜色 壁纸 头像 图标 品牌名称 背景 自定义主题',
        icon: Sparkles,
        run: () => {
          go('settings')
          window.setTimeout(() => {
            document.getElementById('custom-appearance-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }, 60)
        }
      },
      ...app.customThemes.map((ct) => ({
        id: `custom-theme-${ct.id}`,
        group: '外观主题',
        title: `切换自定义主题：${ct.name}`,
        hint: app.activeCustomThemeId === ct.id ? '当前使用' : '自定义主题',
        icon: Sparkles,
        run: () => app.selectCustomTheme(ct.id)
      })),
      ...THEME_OPTIONS.map((t) => ({
        id: `theme-${t.id}`,
        group: '外观主题',
        title: `切换主题：${t.name}（${t.badge}）`,
        hint: !app.activeCustomThemeId && app.theme === t.id ? '当前使用' : t.hint,
        icon:
          t.id === 'dark'
            ? Moon
            : t.id === 'slate'
              ? Sun
              : t.id === 'guangsheng'
                ? Award
                : t.id === 'pinkcat'
                  ? Cat
                  : Palette,
        run: () => app.setTheme(t.id)
      })),
      {
        id: 'nav-today',
        group: '页面跳转',
        title: '前往：今日概览',
        hint: 'Alt+1',
        icon: LayoutDashboard,
        run: () => go('today')
      },
      {
        id: 'nav-work',
        group: '页面跳转',
        title: '前往：工作事项（列表 / 看板）',
        hint: 'Alt+2',
        icon: ClipboardList,
        run: () => go('work')
      },
      {
        id: 'nav-reports',
        group: '页面跳转',
        title: '前往：周报与月报',
        hint: 'Alt+3',
        icon: BookOpenText,
        run: () => go('reports')
      },
      {
        id: 'nav-quotes',
        group: '页面跳转',
        title: '前往：语言文库',
        hint: 'Alt+4',
        icon: Play,
        run: () => go('quotes')
      },
      {
        id: 'nav-health',
        group: '页面跳转',
        title: '前往：健康节律',
        hint: 'Alt+5',
        icon: HeartPulse,
        run: () => go('health')
      },
      {
        id: 'nav-settings',
        group: '页面跳转',
        title: '前往：系统设置与备份',
        hint: 'Alt+6',
        icon: Settings,
        run: () => go('settings')
      }
    ]

    const workEntries: CommandEntry[] = app.state.workItems.slice(0, 60).map((w) => ({
      id: `wk-${w.id}`,
      group: w.status === 'done' ? '已完成工作项' : '待办与进行中工作项',
      title: `${w.title}${w.tags.length ? ` (${w.tags.map((t) => `#${t}`).join(' ')})` : ''}`,
      hint: `${w.status === 'done' ? '已完成' : `截止 ${formatDateCn(w.dueAt)}`} · 打开详情`,
      searchExtra: `${w.notes} ${w.assignee ?? ''}`,
      icon: w.status === 'done' ? CheckCircle2 : ClipboardList,
      run: () => onEditWork(w)
    }))

    const all = [...base, ...workEntries]
    const rawQ = query.trim()
    const q = rawQ.toLowerCase()
    if (!q) return all.slice(0, 18)

    const matched = all.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.group.toLowerCase().includes(q) ||
        (e.hint?.toLowerCase().includes(q) ?? false) ||
        (e.searchExtra?.toLowerCase().includes(q) ?? false)
    )

    if (rawQ.length >= 2) {
      const draft = parseWorkText(rawQ, app.now)
      const dueStr = toLocalDate(new Date(draft.dueAt))
      const notifyHint = draft.notify.enabled
        ? previewNotifyDate(draft.dueAt, draft.notify.advanceDays, draft.notify.time, draft.notify.frequency, draft.notify.times)
        : '不提醒'
      const quickCreateEntry: CommandEntry = {
        id: 'act-quick-parse-create',
        group: '一句话极速新建',
        title: `创建「${draft.title}」`,
        hint: `截止 ${dueStr} · ${notifyHint}${draft.priority === 'high' ? ' · 重点' : ''}`,
        icon: Sparkles,
        run: () => {
          app.saveWork(
            newWorkItem({
              title: draft.title,
              dueAt: draft.dueAt,
              priority: draft.priority,
              assignee: draft.assignee,
              tags: draft.tags,
              notify: draft.notify,
              repeat: draft.repeat,
              notes: draft.notes,
              sourceText: draft.sourceText
            })
          )
        }
      }
      return matched.length === 0 ? [quickCreateEntry] : [...matched, quickCreateEntry]
    }

    return matched
  }, [app, go, onEditWork, onOpenExcel, query, sidebarCollapsed, onToggleSidebar])

  useEffect(() => {
    setActiveIdx(0)
  }, [query])

  useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${activeIdx}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeIdx, open])

  if (!open) return null

  const execute = (entry: CommandEntry | undefined): void => {
    if (!entry) return
    onClose()
    entry.run()
  }

  return (
    <div className="overlay cmd-overlay" onClick={onClose}>
      <div className="cmd-palette" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-row">
          <Search size={17} className="cmd-search-icon" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索命令/事项/主题，或直接输入一句话新建工作项..."
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                onClose()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIdx((i) => (entries.length ? (i + 1) % entries.length : 0))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIdx((i) => (entries.length ? (i - 1 + entries.length) % entries.length : 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                execute(entries[activeIdx])
              }
            }}
          />
          <kbd className="kbd">ESC</kbd>
        </div>
        <div className="cmd-list" ref={listRef}>
          {entries.length === 0 ? (
            <div className="empty">未找到匹配的命令或工作项</div>
          ) : (
            entries.map((entry, idx) => {
              const Icon = entry.icon
              const prevGroup = idx > 0 ? entries[idx - 1].group : null
              return (
                <div key={entry.id}>
                  {entry.group !== prevGroup ? <div className="cmd-group">{entry.group}</div> : null}
                  <button
                    type="button"
                    data-cmd-idx={idx}
                    className={`cmd-item ${idx === activeIdx ? 'active' : ''}`}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => execute(entry)}
                  >
                    <Icon size={15} className="cmd-item-icon" />
                    <span className="cmd-item-title">{entry.title}</span>
                    {entry.hint ? <span className="cmd-item-hint">{entry.hint}</span> : null}
                    {idx === activeIdx ? <CornerDownLeft size={13} className="cmd-enter-icon" /> : null}
                  </button>
                </div>
              )
            })
          )}
        </div>
        <div className="cmd-foot">
          <span>
            <kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> 选择
          </span>
          <span>
            <kbd className="kbd">Enter</kbd> 执行 / 极速建任务
          </span>
          <span>
            <kbd className="kbd">Alt+1~6</kbd> 快速切页
          </span>
        </div>
      </div>
    </div>
  )
}
