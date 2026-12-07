import { useRef, useState } from 'react'
import {
  BellRing,
  Check,
  Database,
  Download,
  Image as ImageIcon,
  Keyboard,
  Link2,
  Palette,
  Pencil,
  Plus,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import { THEME_OPTIONS, type CustomAppearance, type SavedCustomTheme, type ThemeMode } from '@shared/types'
import {
  ACCENT_PRESETS,
  APPEARANCE_COMBOS,
  BUILTIN_WALLPAPERS,
  isSafeImageSrc
} from '@shared/appearance'
import { toLocalDate } from '@shared/time'
import { getThemeLogo } from '../themeAssets'
import PageHead from '../components/PageHead'
import type { useAppState } from '../state'
import { processUploadedLogo, processUploadedWallpaper } from '../utils/imageUpload'

const DEFAULT_SIDEBAR_COLOR: Record<string, string> = {
  slate: '#eef2f7',
  guangsheng: '#ffffff',
  eyecare: '#dae8dc',
  minimal: '#eceef0',
  cute: '#ffecf3',
  pinkcat: '#ffe5f0',
  cartoon: '#fef3c7',
  paper: '#efe6d8',
  dark: '#0f1729'
}

export default function SettingsPage({ app }: { app: ReturnType<typeof useAppState> }) {
  const s = app.state.settings
  const customThemes = app.customThemes
  const activeCustomId = app.activeCustomThemeId

  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [appearMsg, setAppearMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [studioOpen, setStudioOpen] = useState(false)
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [draftBaseTheme, setDraftBaseTheme] = useState<ThemeMode>(app.theme)
  const [draftAppearance, setDraftAppearance] = useState<CustomAppearance>({})
  const [bgUrlInput, setBgUrlInput] = useState('')
  const [logoUrlInput, setLogoUrlInput] = useState('')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const bgFileRef = useRef<HTMLInputElement | null>(null)
  const logoFileRef = useRef<HTMLInputElement | null>(null)

  const draftBaseObj = THEME_OPTIONS.find((t) => t.id === draftBaseTheme) ?? THEME_OPTIONS[0]
  const draftDefaultSidebarHex = DEFAULT_SIDEBAR_COLOR[draftBaseTheme] ?? '#eef2f7'
  const draftPreviewLogo = draftAppearance.logoImage || getThemeLogo(draftBaseTheme)
  const draftPreviewBrandName =
    draftAppearance.brandName || (draftBaseTheme === 'guangsheng' ? '广晟工作助手' : '小猫工作助手')
  const draftPreviewBrandSub =
    draftAppearance.brandSubtitle ||
    (draftBaseTheme === 'guangsheng'
      ? 'FAITH 理念 · 广聚英才 晟启未来'
      : draftBaseTheme === 'pinkcat'
        ? '粉萌喵喵 · 治愈陪伴中'
        : '日程追踪与效率中枢')

  const openNewThemeStudio = (): void => {
    setEditingCustomId(null)
    setDraftName(`我的主题 ${customThemes.length + 1}`)
    setDraftBaseTheme(app.theme)
    setDraftAppearance({
      accentColor: (THEME_OPTIONS.find((t) => t.id === app.theme) ?? THEME_OPTIONS[0]).colors[2]
    })
    setBgUrlInput('')
    setLogoUrlInput('')
    setAppearMsg(null)
    setStudioOpen(true)
  }

  const openEditThemeStudio = (ct: SavedCustomTheme): void => {
    setEditingCustomId(ct.id)
    setDraftName(ct.name)
    setDraftBaseTheme(ct.baseTheme)
    setDraftAppearance({ ...ct.appearance })
    setBgUrlInput('')
    setLogoUrlInput('')
    setAppearMsg(null)
    setStudioOpen(true)
  }

  const patchDraft = (partial: Partial<CustomAppearance>): void => {
    setDraftAppearance((prev) => {
      const next: CustomAppearance = { ...prev, ...partial }
      for (const [k, v] of Object.entries(partial)) {
        if (v === undefined || v === '') {
          delete next[k as keyof CustomAppearance]
        }
      }
      return next
    })
  }

  const handleSaveDraftTheme = (asNew = false): void => {
    const cleanName = draftName.trim()
    if (!cleanName) {
      setAppearMsg({ ok: false, text: '请先为自定义主题起一个名称。' })
      return
    }
    const saved = app.saveCustomTheme({
      id: asNew ? undefined : (editingCustomId ?? undefined),
      name: cleanName,
      baseTheme: draftBaseTheme,
      appearance: draftAppearance
    })
    if (saved) {
      setEditingCustomId(saved.id)
      setDraftName(saved.name)
      setStudioOpen(false)
      setAppearMsg({
        ok: true,
        text: asNew || !editingCustomId
          ? `已保存并启用新主题「${saved.name}」，原有内置主题不受影响。`
          : `已更新自定义主题「${saved.name}」。`
      })
    }
  }

  const handleExport = (): void => {
    const json = app.exportState()
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `小猫工作助手-备份-${toLocalDate(new Date())}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    setBackupMsg({ ok: true, text: '已成功导出完整数据备份文件（JSON）。' })
  }

  const handleImportFile = async (file: File | undefined): Promise<void> => {
    if (!file) return
    const text = await file.text()
    const res = await app.importState(text)
    setBackupMsg({ ok: res.ok, text: res.message })
    if (fileRef.current) fileRef.current.value = ''
  }

  const handleBgUpload = async (file: File | undefined): Promise<void> => {
    if (!file) return
    try {
      const dataUrl = await processUploadedWallpaper(file)
      patchDraft({ bgImage: dataUrl })
      setAppearMsg({ ok: true, text: '背景图已载入草稿，点击「保存自定义主题」即可生效。' })
    } catch (err) {
      setAppearMsg({ ok: false, text: err instanceof Error ? err.message : '背景图上传失败' })
    } finally {
      if (bgFileRef.current) bgFileRef.current.value = ''
    }
  }

  const handleLogoUpload = async (file: File | undefined): Promise<void> => {
    if (!file) return
    try {
      const dataUrl = await processUploadedLogo(file)
      patchDraft({ logoImage: dataUrl })
      setAppearMsg({ ok: true, text: 'Logo 已载入草稿，保存后将同步更新侧栏与浏览器标签图标。' })
    } catch (err) {
      setAppearMsg({ ok: false, text: err instanceof Error ? err.message : 'Logo 上传失败' })
    } finally {
      if (logoFileRef.current) logoFileRef.current.value = ''
    }
  }

  const applyBgUrl = (): void => {
    const url = bgUrlInput.trim()
    if (!url) return
    if (!isSafeImageSrc(url)) {
      setAppearMsg({ ok: false, text: '请输入有效的 http(s):// 图片链接或 data:image/ 地址。' })
      return
    }
    patchDraft({ bgImage: url })
    setBgUrlInput('')
    setAppearMsg({ ok: true, text: '外部背景图链接已载入草稿，点击保存后生效。' })
  }

  const applyLogoUrl = (): void => {
    const url = logoUrlInput.trim()
    if (!url) return
    if (!isSafeImageSrc(url)) {
      setAppearMsg({ ok: false, text: '请输入有效的 http(s):// Logo 图片链接。' })
      return
    }
    patchDraft({ logoImage: url })
    setLogoUrlInput('')
    setAppearMsg({ ok: true, text: '自定义 Logo 链接已载入草稿，点击保存后生效。' })
  }

  const currentOverlay = Math.round(
    (draftAppearance.bgOverlay ?? (draftBaseTheme === 'dark' ? 0.56 : 0.42)) * 100
  )
  const currentBlur = draftAppearance.bgBlur ?? 0
  const currentCardOpacity = Math.round((draftAppearance.cardOpacity ?? 0.88) * 100)

  return (
    <>
      <PageHead
        title="系统设置"
        sub="切换内置外观主题或创建并保存专属命名主题，配置工作时段、默认台账署名与本地数据备份。"
      />

      <div className="card" id="custom-appearance-card" style={{ marginBottom: 18 }}>
        <div className="section-head" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>
              <Palette size={16} color="var(--primary)" /> 界面外观主题（{THEME_OPTIONS.length} 套内置
              {customThemes.length > 0 ? ` + ${customThemes.length} 套自定义` : ''}）
            </h3>
            {app.activeCustomTheme ? (
              <span className="tag primary">当前：{app.activeCustomTheme.name}</span>
            ) : null}
          </div>
          <button
            type="button"
            className="btn small"
            onClick={() => (studioOpen ? setStudioOpen(false) : openNewThemeStudio())}
          >
            {studioOpen ? <X size={13} /> : <Plus size={13} />}
            {studioOpen ? '收起编辑器' : '新建自定义主题'}
          </button>
        </div>

        <div className="theme-cards">
          {THEME_OPTIONS.map((t) => {
            const active = !activeCustomId && app.theme === t.id
            const isDark = t.id === 'dark'
            const isPinkCat = t.id === 'pinkcat'
            const isGuangsheng = t.id === 'guangsheng'
            const cardSurface = isDark ? '#131c2e' : t.id === 'eyecare' ? '#f2f7f1' : '#ffffff'
            const stroke =
              t.id === 'cartoon'
                ? '1.5px solid #1e293b'
                : isGuangsheng
                  ? '1.5px solid rgba(230,0,18,0.34)'
                  : isPinkCat
                    ? '1.5px solid #f08cb6'
                    : isDark
                      ? '1px solid rgba(148,163,184,0.22)'
                      : '1px solid rgba(15,23,42,0.1)'
            return (
              <button
                key={t.id}
                type="button"
                className={`theme-card ${active ? 'active' : ''}`}
                onClick={() => app.setTheme(t.id)}
              >
                <div
                  className="theme-mini-preview"
                  style={{ background: t.colors[0], border: stroke }}
                  aria-hidden="true"
                >
                  <div
                    className="theme-mini-side"
                    style={{
                      background: isGuangsheng
                        ? 'linear-gradient(180deg, #e60012 0%, #f5b82e 55%, #00a651 100%)'
                        : t.colors[1],
                      opacity: isDark || isPinkCat || isGuangsheng ? 0.95 : 0.35
                    }}
                  />
                  <div className="theme-mini-body">
                    <div
                      className="theme-mini-card"
                      style={{
                        background: cardSurface,
                        border:
                          t.id === 'cartoon'
                            ? '1.5px solid #1e293b'
                            : isGuangsheng
                              ? '1.2px solid rgba(230,0,18,0.25)'
                              : isPinkCat
                                ? '1.5px solid #f5a9c9'
                                : undefined
                      }}
                    >
                      <img
                        className={isGuangsheng ? 'theme-mini-brand' : 'theme-mini-cat'}
                        src={getThemeLogo(t.id)}
                        alt=""
                      />
                      <span
                        className="theme-mini-line"
                        style={{
                          background: isDark
                            ? 'rgba(226,232,240,0.45)'
                            : isGuangsheng
                              ? 'linear-gradient(90deg, rgba(230,0,18,0.45), rgba(0,166,81,0.45))'
                              : isPinkCat
                                ? 'rgba(240,78,136,0.32)'
                                : 'rgba(15,23,42,0.22)'
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="theme-card-head" style={{ marginBottom: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>{t.name}</span>
                    {active ? <Check size={13} color="var(--primary)" /> : null}
                  </div>
                  <span className={`tag ${active ? 'primary' : ''}`}>{t.badge}</span>
                </div>
                <div className="muted" style={{ lineHeight: 1.45 }}>
                  {t.desc}
                </div>
              </button>
            )
          })}

          {customThemes.map((ct) => {
            const active = activeCustomId === ct.id
            const baseObj = THEME_OPTIONS.find((t) => t.id === ct.baseTheme) ?? THEME_OPTIONS[0]
            const accent = ct.appearance.accentColor ?? baseObj.colors[2]
            const bgColor = ct.appearance.bgColor ?? baseObj.colors[0]
            const sideColor = ct.appearance.sidebarColor ?? (DEFAULT_SIDEBAR_COLOR[ct.baseTheme] ?? baseObj.colors[1])
            const logo = ct.appearance.logoImage || getThemeLogo(ct.baseTheme)
            const isDark = ct.baseTheme === 'dark'
            return (
              <div
                key={ct.id}
                role="button"
                tabIndex={0}
                className={`theme-card custom-saved-card ${active ? 'active' : ''}`}
                onClick={() => app.selectCustomTheme(ct.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    app.selectCustomTheme(ct.id)
                  }
                }}
              >
                <div
                  className="theme-mini-preview"
                  style={{
                    background: ct.appearance.bgImage
                      ? `url("${ct.appearance.bgImage}") center/cover no-repeat`
                      : bgColor,
                    border: `1.5px solid ${accent}`
                  }}
                  aria-hidden="true"
                >
                  <div className="theme-mini-side" style={{ background: sideColor, opacity: 0.9 }} />
                  <div className="theme-mini-body">
                    <div
                      className="theme-mini-card"
                      style={{
                        background: isDark ? 'rgba(19,28,46,0.9)' : 'rgba(255,255,255,0.92)',
                        border: `1px solid ${accent}44`
                      }}
                    >
                      <img className="theme-mini-cat" src={logo} alt="" />
                      <span className="theme-mini-line" style={{ background: `${accent}66` }} />
                    </div>
                  </div>
                </div>

                <div className="theme-card-head" style={{ marginBottom: 4 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span
                      style={{
                        fontWeight: 600,
                        fontSize: 13.5,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {ct.name}
                    </span>
                    {active ? <Check size={13} color="var(--primary)" style={{ flexShrink: 0 }} /> : null}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span className={`tag ${active ? 'primary' : ''}`}>自定义</span>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 22, height: 22 }}
                      title="编辑此自定义主题"
                      onClick={(e) => {
                        e.stopPropagation()
                        openEditThemeStudio(ct)
                      }}
                    >
                      <Pencil size={11} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 22, height: 22 }}
                      title="删除此自定义主题"
                      onClick={(e) => {
                        e.stopPropagation()
                        if (editingCustomId === ct.id) setStudioOpen(false)
                        app.deleteCustomTheme(ct.id)
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
                <div className="muted" style={{ lineHeight: 1.45 }}>
                  基于「{baseObj.name}」· {ct.appearance.bgImage ? '含自定义壁纸' : '纯色定制'}
                  {ct.appearance.brandName ? ` · ${ct.appearance.brandName}` : ''}
                </div>
              </div>
            )
          })}

          <button type="button" className="theme-card theme-card-create" onClick={openNewThemeStudio}>
            <div className="theme-create-icon">
              <Plus size={20} />
            </div>
            <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--ink)' }}>新建自定义主题</div>
            <div className="muted" style={{ lineHeight: 1.45, textAlign: 'center' }}>
              自由搭配色彩、背景图与 Logo，独立命名保存不覆盖原有主题
            </div>
          </button>
        </div>

        {studioOpen ? (
          <div className="custom-theme-studio">
            <div className="section-head" style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Sparkles size={15} color="var(--primary)" />
                <b style={{ fontSize: 14.5 }}>
                  {editingCustomId ? `编辑自定义主题「${draftName || '未命名'}」` : '新建自定义主题'}
                </b>
                <span className="muted" style={{ fontSize: 12 }}>
                  所有调整仅保存为独立自定义主题，不会修改原有内置主题
                </span>
              </div>
              <button type="button" className="icon-btn" onClick={() => setStudioOpen(false)} title="关闭编辑器">
                <X size={15} />
              </button>
            </div>

            <div className="form-grid" style={{ marginBottom: 12 }}>
              <div className="field">
                <label>自定义主题名称</label>
                <input
                  value={draftName}
                  maxLength={24}
                  placeholder="例如：我的广晟金红 / 极光护眼"
                  onChange={(e) => setDraftName(e.target.value)}
                />
              </div>
              <div className="field">
                <label>基础风格基底（决定排版与明暗）</label>
                <select
                  value={draftBaseTheme}
                  onChange={(e) => setDraftBaseTheme(e.target.value as ThemeMode)}
                >
                  {THEME_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}（{t.badge}）
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="combo-presets-row">
              <span className="muted" style={{ fontWeight: 600 }}>
                一键灵感填充：
              </span>
              {APPEARANCE_COMBOS.map((combo) => {
                const active =
                  draftAppearance.accentColor === combo.accentColor &&
                  draftAppearance.bgImage === combo.appearance.bgImage
                return (
                  <button
                    key={combo.id}
                    type="button"
                    className={`combo-pill ${active ? 'active' : ''}`}
                    onClick={() => {
                      if (combo.theme) setDraftBaseTheme(combo.theme)
                      setDraftAppearance({ ...combo.appearance })
                      if (!editingCustomId) setDraftName(`${combo.name}·定制`)
                      setAppearMsg({ ok: true, text: `已填充灵感方案「${combo.name}」，可继续微调后保存。` })
                    }}
                  >
                    <i style={{ background: combo.preview }} />
                    <span>{combo.name}</span>
                  </button>
                )
              })}
            </div>

            <div className="custom-color-grid">
              <div className="custom-box">
                <div className="custom-box-head">
                  <b>主强调色</b>
                  {draftAppearance.accentColor ? (
                    <button
                      type="button"
                      className="text-action-btn"
                      onClick={() => patchDraft({ accentColor: undefined })}
                    >
                      重置
                    </button>
                  ) : (
                    <span className="muted">跟随基底</span>
                  )}
                </div>
                <div className="color-picker-line">
                  <label className="color-swatch-input" title="自由选择主强调色">
                    <input
                      type="color"
                      value={draftAppearance.accentColor ?? draftBaseObj.colors[2]}
                      onChange={(e) => patchDraft({ accentColor: e.target.value })}
                    />
                    <span style={{ background: draftAppearance.accentColor ?? draftBaseObj.colors[2] }} />
                  </label>
                  <div className="accent-dots">
                    {ACCENT_PRESETS.map((p) => (
                      <button
                        key={p.color}
                        type="button"
                        className={`accent-dot ${draftAppearance.accentColor === p.color ? 'active' : ''}`}
                        style={{ background: p.color }}
                        title={p.name}
                        onClick={() => patchDraft({ accentColor: p.color })}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="custom-box">
                <div className="custom-box-head">
                  <b>页面背景色</b>
                  {draftAppearance.bgColor ? (
                    <button
                      type="button"
                      className="text-action-btn"
                      onClick={() => patchDraft({ bgColor: undefined })}
                    >
                      重置
                    </button>
                  ) : (
                    <span className="muted">跟随基底</span>
                  )}
                </div>
                <div className="color-picker-line">
                  <label className="color-swatch-input" title="选择页面主区域背景底色">
                    <input
                      type="color"
                      value={draftAppearance.bgColor ?? draftBaseObj.colors[0]}
                      onChange={(e) => patchDraft({ bgColor: e.target.value })}
                    />
                    <span style={{ background: draftAppearance.bgColor ?? draftBaseObj.colors[0] }} />
                  </label>
                  <span className="color-hex-code">
                    {(draftAppearance.bgColor ?? draftBaseObj.colors[0]).toUpperCase()}
                  </span>
                </div>
              </div>

              <div className="custom-box">
                <div className="custom-box-head">
                  <b>侧栏背景色</b>
                  {draftAppearance.sidebarColor ? (
                    <button
                      type="button"
                      className="text-action-btn"
                      onClick={() => patchDraft({ sidebarColor: undefined })}
                    >
                      重置
                    </button>
                  ) : (
                    <span className="muted">跟随基底</span>
                  )}
                </div>
                <div className="color-picker-line">
                  <label className="color-swatch-input" title="选择左侧菜单栏背景色">
                    <input
                      type="color"
                      value={draftAppearance.sidebarColor ?? draftDefaultSidebarHex}
                      onChange={(e) => patchDraft({ sidebarColor: e.target.value })}
                    />
                    <span style={{ background: draftAppearance.sidebarColor ?? draftDefaultSidebarHex }} />
                  </label>
                  <span className="color-hex-code">
                    {(draftAppearance.sidebarColor ?? draftDefaultSidebarHex).toUpperCase()}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid-2-equal" style={{ marginTop: 14 }}>
              <div className="custom-box">
                <div className="custom-box-head">
                  <b>
                    <ImageIcon size={14} color="var(--primary)" /> 自定义背景图
                  </b>
                  {draftAppearance.bgImage ? (
                    <button
                      type="button"
                      className="text-action-btn danger"
                      onClick={() =>
                        patchDraft({
                          bgImage: undefined,
                          bgOverlay: undefined,
                          bgBlur: undefined,
                          cardOpacity: undefined
                        })
                      }
                    >
                      <Trash2 size={12} /> 移除背景
                    </button>
                  ) : (
                    <span className="muted">支持本地上传 / 链接 / 氛围壁纸</span>
                  )}
                </div>

                <div className="wallpaper-presets">
                  {BUILTIN_WALLPAPERS.map((wp) => {
                    const selected = draftAppearance.bgImage === wp.url
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        className={`wallpaper-chip ${selected ? 'active' : ''}`}
                        onClick={() => {
                          patchDraft({ bgImage: wp.url })
                          setAppearMsg({ ok: true, text: `已选择氛围壁纸「${wp.name}」，点击保存后生效。` })
                        }}
                      >
                        <i style={{ background: wp.preview }} />
                        <span>{wp.name}</span>
                      </button>
                    )
                  })}
                </div>

                <div className="custom-upload-row">
                  <button type="button" className="btn ghost small" onClick={() => bgFileRef.current?.click()}>
                    <Upload size={13} />
                    上传本地背景图
                  </button>
                  <input
                    ref={bgFileRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleBgUpload(e.target.files?.[0])}
                  />
                  <div className="url-apply-wrap">
                    <Link2 size={13} className="url-apply-icon" />
                    <input
                      value={bgUrlInput}
                      onChange={(e) => setBgUrlInput(e.target.value)}
                      placeholder="粘贴图片链接 https://..."
                      onKeyDown={(e) => e.key === 'Enter' && applyBgUrl()}
                    />
                    <button type="button" className="mini-btn" onClick={applyBgUrl}>
                      应用
                    </button>
                  </div>
                </div>

                {draftAppearance.bgImage ? (
                  <div className="bg-adjust-panel">
                    <div className="bg-thumb-preview">
                      <img src={draftAppearance.bgImage} alt="当前背景图预览" />
                    </div>
                    <div className="bg-sliders">
                      <label className="slider-row">
                        <span>遮罩浓度</span>
                        <input
                          type="range"
                          min={0}
                          max={92}
                          value={currentOverlay}
                          onChange={(e) => patchDraft({ bgOverlay: Number(e.target.value) / 100 })}
                        />
                        <em>{currentOverlay}%</em>
                      </label>
                      <label className="slider-row">
                        <span>背景虚化</span>
                        <input
                          type="range"
                          min={0}
                          max={16}
                          value={currentBlur}
                          onChange={(e) => patchDraft({ bgBlur: Number(e.target.value) })}
                        />
                        <em>{currentBlur}px</em>
                      </label>
                      <label className="slider-row">
                        <span>卡片通透</span>
                        <input
                          type="range"
                          min={68}
                          max={100}
                          value={currentCardOpacity}
                          onChange={(e) => patchDraft({ cardOpacity: Number(e.target.value) / 100 })}
                        />
                        <em>{currentCardOpacity}%</em>
                      </label>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="custom-box">
                <div className="custom-box-head">
                  <b>自定义 Logo 与品牌名称</b>
                  {draftAppearance.logoImage || draftAppearance.brandName || draftAppearance.brandSubtitle ? (
                    <button
                      type="button"
                      className="text-action-btn"
                      onClick={() =>
                        patchDraft({
                          logoImage: undefined,
                          brandName: undefined,
                          brandSubtitle: undefined
                        })
                      }
                    >
                      清空定制
                    </button>
                  ) : (
                    <span className="muted">同步侧栏与浏览器标签图标</span>
                  )}
                </div>

                <div className="logo-preview-card">
                  <img className="brand-mark" src={draftPreviewLogo} alt={draftPreviewBrandName} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 15.5, color: 'var(--ink)' }}>{draftPreviewBrandName}</div>
                    <div className="muted" style={{ marginTop: 2 }}>
                      {draftPreviewBrandSub}
                    </div>
                  </div>
                  {draftAppearance.logoImage ? (
                    <button
                      type="button"
                      className="icon-btn"
                      title="恢复基底 Logo"
                      onClick={() => patchDraft({ logoImage: undefined })}
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : null}
                </div>

                <div className="custom-upload-row">
                  <button type="button" className="btn ghost small" onClick={() => logoFileRef.current?.click()}>
                    <Upload size={13} />
                    上传自定义 Logo
                  </button>
                  <input
                    ref={logoFileRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
                  />
                  <div className="url-apply-wrap">
                    <Link2 size={13} className="url-apply-icon" />
                    <input
                      value={logoUrlInput}
                      onChange={(e) => setLogoUrlInput(e.target.value)}
                      placeholder="粘贴 Logo 链接 https://..."
                      onKeyDown={(e) => e.key === 'Enter' && applyLogoUrl()}
                    />
                    <button type="button" className="mini-btn" onClick={applyLogoUrl}>
                      应用
                    </button>
                  </div>
                </div>

                <div className="form-grid" style={{ marginTop: 10 }}>
                  <div className="field">
                    <label>工作台名称</label>
                    <input
                      value={draftAppearance.brandName ?? ''}
                      maxLength={24}
                      placeholder="默认跟随基底主题"
                      onChange={(e) => patchDraft({ brandName: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>副标题标语</label>
                    <input
                      value={draftAppearance.brandSubtitle ?? ''}
                      maxLength={36}
                      placeholder="默认跟随基底主题"
                      onChange={(e) => patchDraft({ brandSubtitle: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="custom-studio-actions">
              <button type="button" className="btn small" onClick={() => handleSaveDraftTheme(false)}>
                <Save size={13} />
                {editingCustomId ? '保存修改并应用' : '保存为自定义主题'}
              </button>
              {editingCustomId ? (
                <button type="button" className="btn ghost small" onClick={() => handleSaveDraftTheme(true)}>
                  <Plus size={13} />
                  另存为新主题
                </button>
              ) : null}
              <button type="button" className="btn ghost small" onClick={() => setStudioOpen(false)}>
                取消
              </button>
            </div>
          </div>
        ) : null}

        {appearMsg ? <div className={`status-msg ${appearMsg.ok ? 'ok' : 'err'}`}>{appearMsg.text}</div> : null}
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <h3>
          <SlidersHorizontal size={15} color="var(--primary)" /> 常规与提醒参数
        </h3>
        {window.rian ? (
          <div className="switch">
            <div>
              <b>开机自动启动</b>
              <div className="muted">登录系统后自动驻留系统托盘守护提醒计划。</div>
            </div>
            <button
              className={`toggle ${s.startWithSystem ? 'on' : ''}`}
              onClick={() =>
                app.patch((st) => ({
                  ...st,
                  settings: { ...st.settings, startWithSystem: !st.settings.startWithSystem }
                }))
              }
            />
          </div>
        ) : null}
        <div className="switch">
          <div>
            <b>通知提示音</b>
            <div className="muted">控制事项提醒与专注计时结束时的声音提示。</div>
          </div>
          <button
            className={`toggle ${s.sound ? 'on' : ''}`}
            onClick={() =>
              app.patch((st) => ({
                ...st,
                settings: { ...st.settings, sound: !st.settings.sound }
              }))
            }
          />
        </div>
        <div className="switch">
          <div>
            <b>通知通道自检</b>
            <div className="muted">立即发送一条测试通知，验证系统弹窗与提示音状态。</div>
          </div>
          <button className="btn ghost small" onClick={() => app.testNotify()}>
            <BellRing size={13} />
            发送测试通知
          </button>
        </div>

        <div className="form-grid form-grid-3" style={{ marginTop: 14 }}>
          <div className="field">
            <label>默认工作开始时间</label>
            <input
              type="time"
              value={s.workStart}
              onChange={(e) =>
                app.patch((st) => ({
                  ...st,
                  settings: { ...st.settings, workStart: e.target.value || '09:00' }
                }))
              }
            />
          </div>
          <div className="field">
            <label>默认工作结束时间</label>
            <input
              type="time"
              value={s.workEnd}
              onChange={(e) =>
                app.patch((st) => ({
                  ...st,
                  settings: { ...st.settings, workEnd: e.target.value || '18:30' }
                }))
              }
            />
          </div>
          <div className="field">
            <label>默认番茄专注时长</label>
            <select
              value={s.focusMinutesDefault ?? 25}
              onChange={(e) =>
                app.patch((st) => ({
                  ...st,
                  settings: { ...st.settings, focusMinutesDefault: Number(e.target.value) || 25 }
                }))
              }
            >
              <option value={15}>15 分钟（短冲刺）</option>
              <option value={25}>25 分钟（标准番茄钟）</option>
              <option value={35}>35 分钟（进阶专注）</option>
              <option value={45}>45 分钟（深度工作）</option>
              <option value={60}>60 分钟（长时段沉浸）</option>
            </select>
          </div>
        </div>
        <div className="form-grid" style={{ marginTop: 12 }}>
          <div className="field">
            <label>默认部门（Excel 台账署名）</label>
            <input
              value={s.department ?? ''}
              placeholder="例如：研发部 / 财务部"
              onChange={(e) =>
                app.patch((st) => ({
                  ...st,
                  settings: { ...st.settings, department: e.target.value }
                }))
              }
            />
          </div>
          <div className="field">
            <label>默认责任人（Excel 台账署名）</label>
            <input
              value={s.owner ?? ''}
              placeholder="例如：张三"
              onChange={(e) =>
                app.patch((st) => ({
                  ...st,
                  settings: { ...st.settings, owner: e.target.value }
                }))
              }
            />
          </div>
        </div>
      </div>

      <div className="grid-2-equal">
        <div className="card">
          <h3>
            <Keyboard size={15} color="var(--primary)" /> 全局键盘快捷键
          </h3>
          <div className="switch">
            <span className="muted">呼出全局搜索、命令与一句话建任务</span>
            <span>
              <kbd className="kbd">Ctrl</kbd> + <kbd className="kbd">K</kbd>
            </span>
          </div>
          <div className="switch">
            <span className="muted">聚焦一句话快速新建框</span>
            <kbd className="kbd">N</kbd>
          </div>
          <div className="switch">
            <span className="muted">输入框内直接创建 / 展开详细配置</span>
            <span>
              <kbd className="kbd">Enter</kbd> / <kbd className="kbd">Ctrl+Enter</kbd>
            </span>
          </div>
          <div className="switch">
            <span className="muted">快速切换六大功能页</span>
            <span>
              <kbd className="kbd">Alt</kbd> + <kbd className="kbd">1 ~ 6</kbd>
            </span>
          </div>
          <div className="switch">
            <span className="muted">关闭弹窗或忽略当前强提醒</span>
            <kbd className="kbd">Esc</kbd>
          </div>
        </div>

        <div className="card">
          <h3>
            <Database size={16} color="var(--forest)" /> 本地数据备份与迁移
          </h3>
          <div className="settings-metrics">
            <div className="settings-metric-pill">
              <b>{app.state.workItems.length}</b>
              <span>工作事项</span>
            </div>
            <div className="settings-metric-pill">
              <b>{app.state.reports.length}</b>
              <span>归档周月报</span>
            </div>
            <div className="settings-metric-pill">
              <b>{app.stats.totalFocusMinutes}m</b>
              <span>累计专注</span>
            </div>
          </div>
          <p className="muted" style={{ margin: '10px 0 0', lineHeight: 1.6 }}>
            所有数据均安全保存在本地，跨设备迁移或清理浏览器前可一键导出 JSON 备份随时恢复。
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
            <button className="btn small" onClick={handleExport}>
              <Download size={14} />
              导出 JSON 备份
            </button>
            <button className="btn ghost small" onClick={() => fileRef.current?.click()}>
              <Upload size={14} />
              导入 JSON 恢复
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => void handleImportFile(e.target.files?.[0])}
            />
          </div>
          {backupMsg ? <div className={`status-msg ${backupMsg.ok ? 'ok' : 'err'}`}>{backupMsg.text}</div> : null}
        </div>
      </div>
    </>
  )
}
