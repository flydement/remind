import { useMemo, useState } from 'react'
import { Check, Copy, MessageSquarePlus, Plus, RotateCcw, Search, Shuffle, Trash2, X } from 'lucide-react'
import type { QuoteItem, QuoteKind, QuoteSettings } from '@shared/types'
import { mergeBuiltinQuotes, QUOTES_CATALOG_VERSION, SAMPLE_QUOTES } from '@shared/defaults'
import { createId } from '@shared/ids'
import { nowIso } from '@shared/time'
import PageHead from '../components/PageHead'
import { KIND_LABEL } from '../kindLabel'
import type { useAppState } from '../state'

async function copyToClipboard(text: string): Promise<boolean> {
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

export default function QuotesPage({ app }: { app: ReturnType<typeof useAppState> }) {
  const s = app.state.quoteSettings
  const today = app.state.quotes.find((q) => q.id === s.lastQuoteId) ?? app.state.quotes.find((q) => q.enabled)
  const [showAnswer, setShowAnswer] = useState(false)
  const [copiedHero, setCopiedHero] = useState(false)
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null)
  const [tab, setTab] = useState<'schedule' | 'library'>('library')
  const [adding, setAdding] = useState(false)
  const [kindFilter, setKindFilter] = useState<'all' | QuoteKind>('all')
  const [onlyEnabled, setOnlyEnabled] = useState(false)
  const [search, setSearch] = useState('')
  const [visibleLimit, setVisibleLimit] = useState(30)
  const [newKind, setNewKind] = useState<QuoteKind>('motivation')
  const [newContent, setNewContent] = useState('')
  const [newAnswer, setNewAnswer] = useState('')

  const patchSchedule = (next: Partial<QuoteSettings>, resetSchedule = false): void =>
    app.patch((st) => ({
      ...st,
      quoteSettings: {
        ...st.quoteSettings,
        ...next,
        ...(resetSchedule ? { lastPushedDate: undefined } : {})
      }
    }))

  const pushNow = (): void => {
    const pool = app.state.quotes.filter((q) => q.enabled && s.kinds.includes(q.kind))
    if (!pool.length) return
    const unused = pool.filter((q) => q.id !== s.lastQuoteId)
    const pick = unused[Math.floor(Math.random() * unused.length)] ?? pool[0]
    const at = nowIso()
    const title = pick.kind === 'motivation' ? '今日寄语' : pick.kind === 'riddle' ? '思维热身' : '工作间歇'
    const body = pick.answer ? `${pick.content}\n（打开应用可查看答案）` : pick.content
    setShowAnswer(false)
    app.patch((st) => ({
      ...st,
      quoteSettings: { ...st.quoteSettings, lastPushedDate: at, lastQuoteId: pick.id }
    }))
    app.announce({
      id: createId('nt'),
      at,
      title,
      body,
      source: 'quote',
      read: false
    })
  }

  const handleCopyHero = async (): Promise<void> => {
    if (!today) return
    const text = today.answer ? `${today.content}\n答案：${today.answer}` : today.content
    if (await copyToClipboard(text)) {
      setCopiedHero(true)
      window.setTimeout(() => setCopiedHero(false), 1800)
    }
  }

  const handleCopyRow = async (q: QuoteItem): Promise<void> => {
    const text = q.answer ? `${q.content}\n答案：${q.answer}` : q.content
    if (await copyToClipboard(text)) {
      setCopiedRowId(q.id)
      window.setTimeout(() => setCopiedRowId((cur) => (cur === q.id ? null : cur)), 1600)
    }
  }

  const addQuote = (): void => {
    if (!newContent.trim()) return
    const item: QuoteItem = {
      id: createId('qt'),
      kind: newKind,
      content: newContent.trim(),
      answer: newAnswer.trim() || undefined,
      enabled: true
    }
    app.patch((st) => ({ ...st, quotes: [item, ...st.quotes] }))
    setNewContent('')
    setNewAnswer('')
    setAdding(false)
    app.setFlash({
      id: createId('fl'),
      title: '已添加新词条',
      body: `已加入「${KIND_LABEL[item.kind]}」推送池。`,
      source: 'quote'
    })
  }

  const deleteQuote = (q: QuoteItem): void => {
    app.patch((st) => ({
      ...st,
      quotes: st.quotes.filter((x) => x.id !== q.id)
    }))
    app.setFlash({
      id: createId('fl'),
      title: '已删除词条',
      body: q.content.slice(0, 32),
      source: 'info',
      actionLabel: '撤销',
      onAction: () => {
        app.patch((st) => ({ ...st, quotes: [q, ...st.quotes] }))
        app.setFlash(null)
      }
    })
  }

  const kindCounts = useMemo(() => {
    const counts: Record<QuoteKind, number> = { motivation: 0, riddle: 0, joke: 0 }
    for (const item of app.state.quotes) counts[item.kind]++
    return counts
  }, [app.state.quotes])

  const missingBuiltinCount = useMemo(() => {
    const existing = new Set(app.state.quotes.map((q) => q.content.trim()))
    return SAMPLE_QUOTES.filter((q) => !existing.has(q.content.trim())).length
  }, [app.state.quotes])

  const restoreBuiltinQuotes = (): void => {
    const { quotes: merged, added } = mergeBuiltinQuotes(app.state.quotes)
    if (!added) return
    app.patch((st) => ({
      ...st,
      quotes: merged,
      quoteSettings: { ...st.quoteSettings, catalogVersion: QUOTES_CATALOG_VERSION }
    }))
    app.setFlash({
      id: createId('fl'),
      title: `已补全 ${added} 条内置词条`,
      body: `当前文库共 ${merged.length} 条词条。`,
      source: 'quote'
    })
  }

  const filteredQuotes = useMemo(() => {
    const q = search.trim().toLowerCase()
    return app.state.quotes.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false
      if (onlyEnabled && !item.enabled) return false
      if (!q) return true
      return (
        item.content.toLowerCase().includes(q) ||
        (item.answer?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [app.state.quotes, kindFilter, onlyEnabled, search])

  const scheduleSummary = s.enabled
    ? s.frequency === 'once'
      ? `每日 ${s.time}`
      : `每 ${s.intervalMinutes}m`
    : '已暂停'

  return (
    <>
      <PageHead
        title="语言文库"
        sub={`内置 ${app.state.quotes.length} 条工作寄语、思维问答与轻松短句，支持一键换句、复制收藏与定时推送。`}
        right={
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              className="btn ghost small"
              onClick={() => {
                setTab('library')
                setAdding((v) => !v)
              }}
            >
              <Plus size={14} />
              新增词条
            </button>
            <button className="btn small" onClick={pushNow}>
              <Shuffle size={14} />
              随机抽取并推送
            </button>
          </div>
        }
      />

      {today ? (
        <div className="card quote-hero" style={{ marginBottom: 16 }}>
          <div className="section-head" style={{ marginBottom: 6 }}>
            <div className="quote-kind">当前卡片 · {KIND_LABEL[today.kind]}</div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="btn ghost small"
                onClick={() => {
                  setShowAnswer(false)
                  app.shuffleQuote()
                }}
              >
                <Shuffle size={13} />
                换一条
              </button>
              <button
                type="button"
                className="btn ghost small"
                title="复制当前句"
                onClick={() => void handleCopyHero()}
              >
                {copiedHero ? <Check size={13} color="var(--forest)" /> : <Copy size={13} />}
                {copiedHero ? '已复制' : '复制'}
              </button>
            </div>
          </div>
          <p className="quote-body">{today.content}</p>
          {today.answer ? (
            <div style={{ marginTop: 12 }}>
              {showAnswer ? (
                <p className="muted" style={{ margin: 0 }}>
                  答案：{today.answer}{' '}
                  <button className="riddle-btn" onClick={() => setShowAnswer(false)}>
                    隐藏
                  </button>
                </p>
              ) : (
                <button className="riddle-btn" onClick={() => setShowAnswer(true)}>
                  查看答案
                </button>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="work-toolbar" style={{ marginBottom: 14 }}>
        <div className="seg-tabs">
          <button type="button" className={tab === 'library' ? 'on' : ''} onClick={() => setTab('library')}>
            词条库（{app.state.quotes.length}）
          </button>
          <button type="button" className={tab === 'schedule' ? 'on' : ''} onClick={() => setTab('schedule')}>
            推送计划 · {scheduleSummary}
          </button>
        </div>

        {tab === 'library' ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {missingBuiltinCount > 0 ? (
              <button
                type="button"
                className="btn ghost small"
                onClick={restoreBuiltinQuotes}
                title="补充尚未收录或曾被删除的内置词条"
              >
                <RotateCcw size={13} />
                补全内置词条 (+{missingBuiltinCount})
              </button>
            ) : null}
            <div className="search-wrap">
              <Search size={14} className="search-icon" />
              <input
                className="search-bar"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setVisibleLimit(30)
                }}
                placeholder="检索文库内容..."
              />
              {search ? (
                <button
                  className="search-clear"
                  onClick={() => {
                    setSearch('')
                    setVisibleLimit(30)
                  }}
                >
                  <X size={13} />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {tab === 'schedule' ? (
        <div className="card">
          <div className="switch">
            <div>
              <b>启用自动推送</b>
              <div className="muted">按设定频率发送桌面通知并更新今日概览卡片。</div>
            </div>
            <button
              className={`toggle ${s.enabled ? 'on' : ''}`}
              onClick={() => patchSchedule({ enabled: !s.enabled })}
            />
          </div>

          <div className="field" style={{ marginTop: 14 }}>
            <label>推送模式</label>
            <div>
              <div className="seg-tabs">
                <button
                  type="button"
                  className={s.frequency === 'once' ? 'on' : ''}
                  onClick={() => patchSchedule({ frequency: 'once' }, true)}
                >
                  每日固定时间
                </button>
                <button
                  type="button"
                  className={s.frequency === 'interval' ? 'on' : ''}
                  onClick={() => patchSchedule({ frequency: 'interval' }, true)}
                >
                  时段内按间隔循环
                </button>
              </div>
            </div>
          </div>

          {s.frequency === 'once' ? (
            <div className="form-grid">
              <div className="field">
                <label>每日推送时刻</label>
                <input
                  type="time"
                  value={s.time}
                  onChange={(e) => patchSchedule({ time: e.target.value || '09:30' }, true)}
                />
              </div>
              <div className="field">
                <label>启用内容分类</label>
                <div className="filters" style={{ margin: 0 }}>
                  {(Object.keys(KIND_LABEL) as QuoteKind[]).map((k) => (
                    <button
                      key={k}
                      className={`chip ${s.kinds.includes(k) ? 'on' : ''}`}
                      onClick={() => {
                        const kinds = s.kinds.includes(k) ? s.kinds.filter((x) => x !== k) : [...s.kinds, k]
                        patchSchedule({ kinds: kinds.length ? kinds : [k] })
                      }}
                    >
                      {KIND_LABEL[k]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="form-grid">
              <div className="field">
                <label>时段开始</label>
                <input
                  type="time"
                  value={s.windowStart}
                  onChange={(e) => patchSchedule({ windowStart: e.target.value || '08:00' })}
                />
              </div>
              <div className="field">
                <label>时段结束</label>
                <input
                  type="time"
                  value={s.windowEnd}
                  onChange={(e) => patchSchedule({ windowEnd: e.target.value || '21:00' })}
                />
              </div>
              <div className="field">
                <label>推送间隔</label>
                <select
                  value={s.intervalMinutes}
                  onChange={(e) => patchSchedule({ intervalMinutes: Number(e.target.value) })}
                >
                  <option value={15}>15 分钟</option>
                  <option value={30}>30 分钟</option>
                  <option value={60}>60 分钟</option>
                  <option value={120}>120 分钟</option>
                </select>
              </div>
              <div className="field">
                <label>启用内容分类</label>
                <div className="filters" style={{ margin: 0 }}>
                  {(Object.keys(KIND_LABEL) as QuoteKind[]).map((k) => (
                    <button
                      key={k}
                      className={`chip ${s.kinds.includes(k) ? 'on' : ''}`}
                      onClick={() => {
                        const kinds = s.kinds.includes(k) ? s.kinds.filter((x) => x !== k) : [...s.kinds, k]
                        patchSchedule({ kinds: kinds.length ? kinds : [k] })
                      }}
                    >
                      {KIND_LABEL[k]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {adding ? (
            <div className="card" style={{ marginBottom: 14 }}>
              <div className="section-head">
                <h3>
                  <MessageSquarePlus size={16} color="var(--primary)" /> 新增自定义词条
                </h3>
                <button className="icon-btn" onClick={() => setAdding(false)} title="收起">
                  <X size={14} />
                </button>
              </div>
              <div className="form-grid" style={{ marginTop: 4 }}>
                <div className="field">
                  <label>分类</label>
                  <select value={newKind} onChange={(e) => setNewKind(e.target.value as QuoteKind)}>
                    <option value="motivation">激励寄语</option>
                    <option value="riddle">思维问答</option>
                    <option value="joke">轻松幽默</option>
                  </select>
                </div>
                <div className="field">
                  <label>谜底 / 备注答案（可选）</label>
                  <input value={newAnswer} onChange={(e) => setNewAnswer(e.target.value)} placeholder="非问答类可留空" />
                </div>
              </div>
              <div className="field" style={{ marginTop: 10 }}>
                <label>正文内容</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                    placeholder="输入一句格言、工作准则或趣味问答，按回车保存..."
                    onKeyDown={(e) => e.key === 'Enter' && addQuote()}
                  />
                  <button className="btn" onClick={addQuote}>
                    添加入库
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          <div className="filters" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={`sample-pill ${kindFilter === 'all' ? 'active' : ''}`}
              onClick={() => {
                setKindFilter('all')
                setVisibleLimit(30)
              }}
            >
              全部 ({app.state.quotes.length})
            </button>
            {(Object.keys(KIND_LABEL) as QuoteKind[]).map((k) => (
              <button
                key={k}
                type="button"
                className={`sample-pill ${kindFilter === k ? 'active' : ''}`}
                onClick={() => {
                  setKindFilter(k)
                  setVisibleLimit(30)
                }}
              >
                {KIND_LABEL[k]} ({kindCounts[k]})
              </button>
            ))}
            <button
              type="button"
              className={`sample-pill ${onlyEnabled ? 'active' : ''}`}
              onClick={() => {
                setOnlyEnabled((v) => !v)
                setVisibleLimit(30)
              }}
            >
              仅看已启用
            </button>
          </div>

          {filteredQuotes.length ? (
            <>
              <div className="quote-grid">
                {filteredQuotes.slice(0, visibleLimit).map((q) => {
                  const tagTone = q.kind === 'motivation' ? 'primary' : q.kind === 'riddle' ? 'warn' : 'accent'
                  return (
                    <div className={`card quote-card ${q.enabled ? '' : 'disabled'}`} key={q.id}>
                      <div className="quote-card-top">
                        <span className={`tag ${tagTone}`}>{KIND_LABEL[q.kind]}</span>
                        <div className="quote-card-actions">
                          <button
                            type="button"
                            className={`icon-btn ${copiedRowId === q.id ? 'active' : ''}`}
                            title={copiedRowId === q.id ? '已复制' : '复制词条'}
                            onClick={() => void handleCopyRow(q)}
                          >
                            {copiedRowId === q.id ? <Check size={14} color="var(--forest)" /> : <Copy size={14} />}
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            title="删除词条（支持撤销）"
                            onClick={() => deleteQuote(q)}
                          >
                            <Trash2 size={14} />
                          </button>
                          <button
                            type="button"
                            className={`toggle ${q.enabled ? 'on' : ''}`}
                            title={q.enabled ? '点击停用推送' : '点击启用推送'}
                            onClick={() =>
                              app.patch((st) => ({
                                ...st,
                                quotes: st.quotes.map((x) => (x.id === q.id ? { ...x, enabled: !x.enabled } : x))
                              }))
                            }
                          />
                        </div>
                      </div>
                      <p className="quote-card-text">{q.content}</p>
                      {q.answer ? <div className="quote-card-answer">答案：{q.answer}</div> : null}
                    </div>
                  )
                })}
              </div>
              {filteredQuotes.length > visibleLimit ? (
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => setVisibleLimit((n) => n + 30)}
                  >
                    展开更多（已显示 {visibleLimit} / {filteredQuotes.length} 条）
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div className="card">
              <div className="empty">没有匹配的文库词条。</div>
            </div>
          )}
        </>
      )}
    </>
  )
}
