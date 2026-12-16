import { useEffect, useState, type ReactNode } from 'react'
import type { HubHealth } from '../api'
import { formatRelativeTime } from '../format'
import { toggleAppTheme, useAppTheme } from '../theme'

export type Tab = 'overview' | 'syncs' | 'targets' | 'sources' | 'api'

const TAB_LABELS: Record<Tab, string> = {
  overview: '总览',
  syncs: '同步',
  targets: '目标',
  sources: '订阅',
  api: '接口',
}

const NAV: { tab: Tab; icon: ReactNode }[] = [
  { tab: 'overview', icon: <IconOverview /> },
  { tab: 'syncs', icon: <IconSync /> },
  { tab: 'targets', icon: <IconCloud /> },
  { tab: 'sources', icon: <IconSource /> },
  { tab: 'api', icon: <IconApi /> },
]

function versionLabel(): string {
  const version = __APP_VERSION__.replace(/^v/, '')
  return version === '' || version === 'dev' ? 'dev' : `v${version}`
}

function backendVersion(value?: string | null): string {
  const version = (value ?? '').trim().replace(/^v/, '')
  return version === '' || version === 'dev' ? '—' : `v${version}`
}

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      {/* 一个包裹在源与目标之间分发：与 public/favicon.svg 同一套几何。 */}
      <svg viewBox="0 0 20 20" width="32" height="32">
        <g fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 6.2h9.4M9.8 3.6l2.6 2.6-2.6 2.6" />
          <path d="M17 13.8H7.6M10.2 11.2 7.6 13.8l2.6 2.6" />
        </g>
      </svg>
    </span>
  )
}

function IconOverview() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <rect x="1.6" y="1.6" width="5.2" height="5.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <rect x="9.2" y="1.6" width="5.2" height="5.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <rect x="1.6" y="9.2" width="5.2" height="5.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <rect x="9.2" y="9.2" width="5.2" height="5.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

function IconSync() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <path d="M2 5.4h9.2M9 3.2l2.2 2.2L9 7.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14 10.6H4.8M7 8.4l-2.2 2.2L7 12.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function IconCloud() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <path d="M4.6 12.4h7.2a2.6 2.6 0 0 0 .4-5.2 3.8 3.8 0 0 0-7.2-1 2.8 2.8 0 0 0-.4 6.2Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  )
}

/** 源：一个包裹 / 立方体。 */
function IconSource() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <path d="M8 1.8 13.4 4.6v6.8L8 14.2 2.6 11.4V4.6L8 1.8Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M2.8 4.8 8 7.5l5.2-2.7M8 7.5v6.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  )
}

/** 接口自检：一条脉冲线 + 几个检查点。 */
function IconApi() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <path d="M1.6 8h2.6l1.4-4 2.2 8 1.4-4h5.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function NavLink({
  tab,
  icon,
  active,
  onTab,
}: {
  tab: Tab
  icon: ReactNode
  active: boolean
  onTab: (tab: Tab) => void
}) {
  return (
    <button
      type="button"
      className={`nav-link${active ? ' nav-link--active' : ''}`}
      onClick={() => onTab(tab)}
      aria-current={active ? 'page' : undefined}
    >
      <span className="nav-icon">{icon}</span>
      {TAB_LABELS[tab]}
    </button>
  )
}

interface ShellProps {
  tab: Tab
  /** 详情页的二级面包屑（例如 `#123`）。 */
  detail?: string | null
  onTab: (tab: Tab) => void
  connected: boolean
  syncing: boolean
  lastSyncedAt: number | null
  onRefresh: () => void
  onSignOut: () => void
  health?: HubHealth | null
  children: ReactNode
}

/** 应用外壳：左侧导航 + 顶部常驻状态条 + 内容区。 */
export function Shell({
  tab,
  detail,
  onTab,
  connected,
  syncing,
  lastSyncedAt,
  onRefresh,
  onSignOut,
  health,
  children,
}: ShellProps) {
  const theme = useAppTheme()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000)
    return () => window.clearInterval(timer)
  }, [])

  const statusText = syncing ? '同步中' : connected ? '自动刷新 30s' : '管理面不可用'

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <BrandMark />
          <span className="brand-copy">
            <span className="brand-text">Wist Hub</span>
            <span className="brand-sub">制品分发控制台</span>
          </span>
        </div>

        <nav className="nav" aria-label="主导航">
          {NAV.map((item) => (
            <NavLink
              key={item.tab}
              tab={item.tab}
              icon={item.icon}
              active={tab === item.tab}
              onTab={onTab}
            />
          ))}
        </nav>

        <footer className="sidebar-footer">
          <span className="sidebar-version">wist-hub-web {versionLabel()}</span>
          <span className="sidebar-note">wist-hub-ctrl {backendVersion(health?.version)}</span>
          <span className="sidebar-note">
            账本 {health?.ledger ?? '—'} · 轮询{' '}
            {health ? (health.poller.enabled ? `${health.poller.interval_secs}s` : '关闭') : '—'}
          </span>
        </footer>
      </aside>

      <div className="body">
        <div className="statusbar">
          <nav className="crumbs" aria-label="面包屑">
            <span className="crumb-root">Wist Hub</span>
            <span className="crumb-sep" aria-hidden="true">
              /
            </span>
            {detail ? (
              <>
                <button
                  type="button"
                  className="crumb-link"
                  onClick={() => onTab(tab)}
                >
                  {TAB_LABELS[tab]}
                </button>
                <span className="crumb-sep" aria-hidden="true">
                  /
                </span>
                <span className="crumb-current">{detail}</span>
              </>
            ) : (
              <span className="crumb-current">{TAB_LABELS[tab]}</span>
            )}
          </nav>

          <div className="statusbar-right">
            <span
              className={`pill ${connected ? 'pill--live' : 'pill--idle'}`}
              title={
                connected
                  ? `数据来自 wist-hub-ctrl：每 30 秒自动拉取；最近同步 ${
                      lastSyncedAt
                        ? new Date(lastSyncedAt).toLocaleTimeString('zh-CN', { hour12: false })
                        : '—'
                    }`
                  : 'wist-hub-ctrl 不可达：页面上的数据可能为空或过期'
              }
            >
              <span className={syncing ? 'dot dot--syncing' : 'dot'} aria-hidden="true" />
              {statusText}
              {connected && lastSyncedAt ? (
                <>
                  <span className="pill-divider" aria-hidden="true" />
                  <span className="pill-fresh">{formatRelativeTime(lastSyncedAt, now)}</span>
                </>
              ) : null}
            </span>

            <button
              type="button"
              className="icon-button"
              onClick={() => toggleAppTheme()}
              title={theme === 'light' ? '切换到深色主题' : '切换到浅色主题'}
              aria-label={theme === 'light' ? '当前浅色主题，点击切换到深色' : '当前深色主题，点击切换到浅色'}
            >
              {theme === 'light' ? (
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8a5.6 5.6 0 1 0 6.8 6.8Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <circle cx="8" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                  <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                    <path d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6" />
                    <path d="M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M12.8 3.2l-1.1 1.1M4.3 11.7l-1.1 1.1" />
                  </g>
                </svg>
              )}
            </button>

            <button type="button" className="icon-button" onClick={onRefresh} title="刷新" aria-label="刷新">
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 1.5V5H10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <button
              type="button"
              className="icon-button"
              onClick={onSignOut}
              title="退出（清除本标签页的访问令牌）"
              aria-label="退出登录"
            >
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <path d="M8 2.2v5.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M4.6 4.4a5 5 0 1 0 6.8 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        </div>

        <main className="main">{children}</main>
      </div>
    </div>
  )
}
