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
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload
} from 'lucide-react'
import { THEME_OPTIONS } from '@shared/types'
import {
  ACCENT_PRESETS,
  APPEARANCE_COMBOS,
  BUILTIN_WALLPAPERS,
  hasCustomAppearance,
  isSafeImageSrc
} from '@shared/appearance'
import { toLocalDate } from '@shared/time'
import logoSvg from '../assets/logo.svg'
import pinkCatAvatar from '../assets/pink-cat-avatar.svg'
import guangshengLogo from '../assets/guangsheng-logo.png'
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
  const custom = app.customAppearance
  const activeThemeObj = THEME_OPTIONS.find((t) => t.id === app.theme) ?? THEME_OPTIONS[0]
  const defaultSidebarHex = DEFAULT_SIDEBAR_COLOR[app.theme] ?? '#eef2f7'
  const isCustomized = hasCustomAppearance(custom)
  const previewLogo =
    custom?.logoImage || (app.theme === 'guangsheng' ? guangshengLogo : app.theme === 'pinkcat' ? pinkCatAvatar : logoSvg)
  const previewBrandName = custom?.brandName || (app.theme === 'guangsheng' ? '广晟工作助手' : '小猫工作助手')
  const previewBrandSub =
    custom?.brandSubtitle ||
    (app.theme === 'guangsheng'
      ? 'FAITH 理念 · 广聚英才 晟启未来'
      : app.theme === 'pinkcat'
        ? '粉萌喵喵 · 治愈陪伴中'
        : '日程追踪与效率中枢')

  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [appearMsg, setAppearMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [bgUrlInput, setBgUrlInput] = useState('')
  const [logoUrlInput, setLogoUrlInput] = useState('')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const bgFileRef = useRef<HTMLInputElement | null>(null)
  const logoFileRef = useRef<HTMLInputElement | null>(null)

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
      app.updateAppearance({ bgImage: dataUrl })
      setAppearMsg({ ok: true, text: '自定义背景图已应用并自动压缩保存。' })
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
      app.updateAppearance({ logoImage: dataUrl })
      setAppearMsg({ ok: true, text: '自定义 Logo 已生效，并同步更新浏览器标签图标。' })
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
    app.updateAppearance({ bgImage: url })
    setBgUrlInput('')
    setAppearMsg({ ok: true, text: '已应用外部背景图链接。' })
  }

  const applyLogoUrl = (): void => {
    const url = logoUrlInput.trim()
    if (!url) return
    if (!isSafeImageSrc(url)) {
      setAppearMsg({ ok: false, text: '请输入有效的 http(s):// Logo 图片链接。' })
      return
    }
    app.updateAppearance({ logoImage: url })
    setLogoUrlInput('')
    setAppearMsg({ ok: true, text: '已应用自定义 Logo 链接。' })
  }

  const currentOverlay = Math.round((custom?.bgOverlay ?? (app.theme === 'dark' ? 0.68 : 0.66)) * 100)
  const currentBlur = custom?.bgBlur ?? 0
  const currentCardOpacity = Math.round((custom?.cardOpacity ?? 0.9) * 100)

  return (
    <>
      <PageHead
        title="系统设置"
        sub="自定义视觉主题、色彩、背景图与 Logo，配置工作时段、默认台账署名与本地数据备份。"
      />

      <div className="card" style={{ marginBottom: 18 }}>
        <h3>
          <Palette size={16} color="var(--primary)" /> 界面外观主题（共 {THEME_OPTIONS.length} 套风格）
        </h3>
        <div className="theme-cards">
          {THEME_OPTIONS.map((t) => {
            const active = app.theme === t.id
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
                      {isGuangsheng ? (
                        <img className="theme-mini-brand" src={guangshengLogo} alt="" />
                      ) : isPinkCat ? (
                        <img className="theme-mini-cat" src={pinkCatAvatar} alt="" />
                      ) : (
                        <span className="theme-mini-pill" style={{ background: t.colors[2] }} />
                      )}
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
        </div>
      </div>

      <div className="card" id="custom-appearance-card" style={{ marginBottom: 18 }}>
        <div className="section-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3>
              <Sparkles size={16} color="var(--primary)" /> 个性化定制（色彩 · 背景图 · Logo）
            </h3>
            {isCustomized ? <span className="tag primary">已启用自定义</span> : null}
          </div>
          {isCustomized ? (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => {
                app.resetAppearance()
                setAppearMsg(null)
              }}
            >
              <RotateCcw size={13} />
              恢复主题默认
            </button>
          ) : null}
        </div>

        <div className="combo-presets-row">
          <span className="muted" style={{ fontWeight: 600 }}>
            一键灵感搭配：
          </span>
          {APPEARANCE_COMBOS.map((combo) => {
            const active =
              custom?.accentColor === combo.accentColor && custom?.bgImage === combo.appearance.bgImage
            return (
              <button
                key={combo.id}
                type="button"
                className={`combo-pill ${active ? 'active' : ''}`}
                onClick={() => {
                  if (combo.theme) app.setTheme(combo.theme)
                  app.updateAppearance(combo.appearance)
                  setAppearMsg({ ok: true, text: `已套用灵感方案「${combo.name}」，可继续微调色彩、背景与 Logo。` })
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
              {custom?.accentColor ? (
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() => app.updateAppearance({ accentColor: undefined })}
                >
                  重置
                </button>
              ) : (
                <span className="muted">跟随主题</span>
              )}
            </div>
            <div className="color-picker-line">
              <label className="color-swatch-input" title="自由选择主强调色">
                <input
                  type="color"
                  value={custom?.accentColor ?? activeThemeObj.colors[2]}
                  onChange={(e) => app.updateAppearance({ accentColor: e.target.value })}
                />
                <span style={{ background: custom?.accentColor ?? activeThemeObj.colors[2] }} />
              </label>
              <div className="accent-dots">
                {ACCENT_PRESETS.map((p) => (
                  <button
                    key={p.color}
                    type="button"
                    className={`accent-dot ${custom?.accentColor === p.color ? 'active' : ''}`}
                    style={{ background: p.color }}
                    title={p.name}
                    onClick={() => app.updateAppearance({ accentColor: p.color })}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="custom-box">
            <div className="custom-box-head">
              <b>页面背景色</b>
              {custom?.bgColor ? (
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() => app.updateAppearance({ bgColor: undefined })}
                >
                  重置
                </button>
              ) : (
                <span className="muted">跟随主题</span>
              )}
            </div>
            <div className="color-picker-line">
              <label className="color-swatch-input" title="选择页面主区域背景底色">
                <input
                  type="color"
                  value={custom?.bgColor ?? activeThemeObj.colors[0]}
                  onChange={(e) => app.updateAppearance({ bgColor: e.target.value })}
                />
                <span style={{ background: custom?.bgColor ?? activeThemeObj.colors[0] }} />
              </label>
              <span className="color-hex-code">{(custom?.bgColor ?? activeThemeObj.colors[0]).toUpperCase()}</span>
            </div>
          </div>

          <div className="custom-box">
            <div className="custom-box-head">
              <b>侧栏背景色</b>
              {custom?.sidebarColor ? (
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() => app.updateAppearance({ sidebarColor: undefined })}
                >
                  重置
                </button>
              ) : (
                <span className="muted">跟随主题</span>
              )}
            </div>
            <div className="color-picker-line">
              <label className="color-swatch-input" title="选择左侧菜单栏背景色">
                <input
                  type="color"
                  value={custom?.sidebarColor ?? defaultSidebarHex}
                  onChange={(e) => app.updateAppearance({ sidebarColor: e.target.value })}
                />
                <span style={{ background: custom?.sidebarColor ?? defaultSidebarHex }} />
              </label>
              <span className="color-hex-code">{(custom?.sidebarColor ?? defaultSidebarHex).toUpperCase()}</span>
            </div>
          </div>
        </div>

        <div className="grid-2-equal" style={{ marginTop: 14 }}>
          <div className="custom-box">
            <div className="custom-box-head">
              <b>
                <ImageIcon size={14} color="var(--primary)" /> 自定义背景图
              </b>
              {custom?.bgImage ? (
                <button
                  type="button"
                  className="text-action-btn danger"
                  onClick={() =>
                    app.updateAppearance({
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
                const selected = custom?.bgImage === wp.url
                return (
                  <button
                    key={wp.id}
                    type="button"
                    className={`wallpaper-chip ${selected ? 'active' : ''}`}
                    onClick={() => {
                      app.updateAppearance({ bgImage: wp.url })
                      setAppearMsg({ ok: true, text: `已套用氛围壁纸「${wp.name}」。` })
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

            {custom?.bgImage ? (
              <div className="bg-adjust-panel">
                <div className="bg-thumb-preview">
                  <img src={custom.bgImage} alt="当前背景图预览" />
                </div>
                <div className="bg-sliders">
                  <label className="slider-row">
                    <span>遮罩浓度</span>
                    <input
                      type="range"
                      min={20}
                      max={92}
                      value={currentOverlay}
                      onChange={(e) => app.updateAppearance({ bgOverlay: Number(e.target.value) / 100 })}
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
                      onChange={(e) => app.updateAppearance({ bgBlur: Number(e.target.value) })}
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
                      onChange={(e) => app.updateAppearance({ cardOpacity: Number(e.target.value) / 100 })}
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
              {custom?.logoImage || custom?.brandName || custom?.brandSubtitle ? (
                <button
                  type="button"
                  className="text-action-btn"
                  onClick={() =>
                    app.updateAppearance({
                      logoImage: undefined,
                      brandName: undefined,
                      brandSubtitle: undefined
                    })
                  }
                >
                  恢复默认
                </button>
              ) : (
                <span className="muted">同步侧栏与浏览器标签图标</span>
              )}
            </div>

            <div className="logo-preview-card">
              <img className="brand-mark" src={previewLogo} alt={previewBrandName} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 15.5, color: 'var(--ink)' }}>{previewBrandName}</div>
                <div className="muted" style={{ marginTop: 2 }}>
                  {previewBrandSub}
                </div>
              </div>
              {custom?.logoImage ? (
                <button
                  type="button"
                  className="icon-btn"
                  title="恢复默认 Logo"
                  onClick={() => app.updateAppearance({ logoImage: undefined })}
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
                  value={custom?.brandName ?? ''}
                  maxLength={24}
                  placeholder="默认：小猫工作助手"
                  onChange={(e) => app.updateAppearance({ brandName: e.target.value })}
                />
              </div>
              <div className="field">
                <label>副标题标语</label>
                <input
                  value={custom?.brandSubtitle ?? ''}
                  maxLength={36}
                  placeholder="默认：日程追踪与效率中枢"
                  onChange={(e) => app.updateAppearance({ brandSubtitle: e.target.value })}
                />
              </div>
            </div>
          </div>
        </div>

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
