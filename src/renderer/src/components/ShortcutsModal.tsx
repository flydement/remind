import { Keyboard, X } from 'lucide-react'

const SHORTCUT_GROUPS = [
  {
    title: '全局导航与搜索',
    items: [
      { keys: ['Ctrl', 'K'], desc: '打开全局命令面板（搜索任务、切主题、执行快捷命令）' },
      { keys: ['N'], desc: '快速聚焦到极速录入框，随时记录新事项' },
      { keys: ['Alt', '1 ~ 6'], desc: '一键切换今日概览 / 工作事项 / 周报月报 / 文库 / 健康 / 设置' },
      { keys: ['?'], desc: '打开或关闭当前快捷键一览面板' },
      { keys: ['Esc'], desc: '关闭弹窗、主题浮层或清空当前输入' }
    ]
  },
  {
    title: '极速录入与编辑',
    items: [
      { keys: ['Enter'], desc: '在极速录入框中按回车直接创建事项' },
      { keys: ['Ctrl', 'Enter'], desc: '极速录入时展开详细配置，或在编辑弹窗中直接保存' }
    ]
  },
  {
    title: '拖拽与批量效率技巧',
    items: [
      { keys: ['月历拖拽'], desc: '在月历视图中拖动任意任务胶囊到其他日期格即可跨日改期（支持撤销）' },
      { keys: ['看板拖拽'], desc: '在看板视图中跨列拖拽卡片，即时切换待办 / 推进中 / 已完成' },
      { keys: ['批量管理'], desc: '列表视图点击「批量管理」，可多选一键完成、顺延、标重点或删除' }
    ]
  }
] as const

export default function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null

  return (
    <div className="overlay" onClick={onClose}>
      <div className="card sheet shortcuts-modal" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Keyboard size={18} color="var(--primary)" />
            <h3 style={{ margin: 0 }}>快捷键与效率技巧</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} title="关闭 (Esc)">
            <X size={16} />
          </button>
        </div>

        <div className="shortcuts-groups">
          {SHORTCUT_GROUPS.map((group) => (
            <section key={group.title} className="shortcuts-group">
              <h4>{group.title}</h4>
              <div className="shortcuts-list">
                {group.items.map((item) => (
                  <div key={item.desc} className="shortcut-row">
                    <span className="shortcut-desc">{item.desc}</span>
                    <span className="shortcut-keys">
                      {item.keys.map((k, idx) => (
                        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {idx > 0 ? <span className="muted">+</span> : null}
                          <kbd className="shortcut-kbd">{k}</kbd>
                        </span>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" className="btn small" onClick={onClose}>
            知道了
          </button>
        </div>
      </div>
    </div>
  )
}
