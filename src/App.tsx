import { useCallback, useEffect, useState } from 'react'
import {
  ApiError,
  getHealth,
  getTargets,
  listSyncs,
  type HubHealth,
  type RunSummary,
  type TargetsResponse,
} from './api'
import { UNAUTHORIZED_EVENT, clearToken, getToken } from './auth'
import { Shell, type Tab } from './components/Shell'
import { TokenGate } from './components/TokenGate'
import { OverviewPage } from './pages/OverviewPage'
import { ApiPage } from './pages/ApiPage'
import { SourceDetailPage } from './pages/SourceDetailPage'
import { SyncDetailPage } from './pages/SyncDetailPage'
import { SyncsPage } from './pages/SyncsPage'
import { SourcesPage } from './pages/SourcesPage'
import { TargetsPage } from './pages/TargetsPage'

const TABS: Tab[] = ['overview', 'syncs', 'targets', 'sources', 'api']

interface Route {
  tab: Tab
  id: number | null
  /** `#/sources/<component>` 的源详情。 */
  source: string | null
}

/** hash 路由：`#/overview`、`#/syncs`、`#/syncs/123`、`#/sources/my-component`；刷新 / 分享都能回到同一页。 */
function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '')
  const [pathPart, queryPart = ''] = raw.split('?')
  const segments = pathPart.split('/').filter(Boolean)
  const head = segments[0] as Tab | undefined
  let tab: Tab = head && TABS.includes(head) ? head : 'overview'
  let source: string | null = null
  // 兼容旧链接：`#/targets/<component>` 是源详情，`#/targets?add=1` 是添加源。
  if (head === 'targets' && segments[1]) {
    tab = 'sources'
    source = decodeURIComponent(segments[1])
  } else if (head === 'targets' && queryPart.split('&').includes('add=1')) {
    tab = 'sources'
  } else if (tab === 'sources' && segments[1]) {
    source = decodeURIComponent(segments[1])
  }
  const id = tab === 'syncs' && segments[1] ? Number.parseInt(segments[1], 10) : null
  return {
    tab,
    id: id !== null && Number.isFinite(id) ? id : null,
    source,
  }
}

function navigate(path: string): void {
  const normalized = path.replace(/^#?\/?/, '')
  window.location.hash = `#/${normalized}`
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash))
  const [needToken, setNeedToken] = useState(() => !getToken())

  const [health, setHealth] = useState<HubHealth | null>(null)
  const [connected, setConnected] = useState(false)
  const [dataError, setDataError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)

  const [runs, setRuns] = useState<RunSummary[]>([])
  const [topology, setTopology] = useState<TargetsResponse | null>(null)

  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    const onUnauthorized = () => setNeedToken(true)
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized)
  }, [])

  const refresh = useCallback(async () => {
    setSyncing(true)
    try {
      const value = await getHealth()
      setHealth(value)
      setConnected(true)

      const [syncs, targets] = await Promise.all([listSyncs(), getTargets()])
      setRuns(syncs.runs)
      setTopology(targets)
      setDataError(null)
      setLastSyncedAt(Date.now())
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.code === 'invalid_token')) {
        // 401 已由 api.ts 广播；令牌入口会接管。
        return
      }
      setConnected(false)
      setDataError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      setSyncing(false)
    }
  }, [])

  // 没有令牌就不进界面；任何 401 都会把这里重置成 true（见 auth.ts 的广播）。
  useEffect(() => {
    if (needToken) return
    void refresh()
    const timer = window.setInterval(() => void refresh(), 30_000)
    return () => window.clearInterval(timer)
  }, [needToken, refresh])

  if (needToken) {
    return <TokenGate onAuthenticated={() => setNeedToken(false)} />
  }

  const onSignOut = () => {
    clearToken()
    setRuns([])
    setTopology(null)
    setHealth(null)
    setConnected(false)
    setNeedToken(true)
  }

  const detail =
    route.tab === 'syncs' && route.id !== null
      ? `#${route.id}`
      : route.tab === 'sources' && route.source
        ? route.source
        : null
  const page =
    route.tab === 'overview' ? (
      <OverviewPage
        health={health}
        runs={runs}
        topology={topology}
        onOpenSync={(id) => navigate(`syncs/${id}`)}
      />
    ) : route.tab === 'targets' ? (
      <TargetsPage topology={topology} />
    ) : route.tab === 'sources' ? (
      route.source ? (
        <SourceDetailPage
          component={route.source}
          topology={topology}
          runs={runs}
          onOpenSync={(id) => navigate(`syncs/${id}`)}
          onBack={() => navigate('sources')}
          onRenamed={(component) => {
            navigate(`sources/${encodeURIComponent(component)}`)
            void refresh()
          }}
          onChanged={() => void refresh()}
        />
      ) : (
        <SourcesPage
          topology={topology}
          onChanged={() => void refresh()}
          onOpenSource={(component) => navigate(`sources/${encodeURIComponent(component)}`)}
        />
      )
    ) : route.tab === 'api' ? (
      <ApiPage />
    ) : route.id !== null ? (
      <SyncDetailPage id={route.id} onBack={() => navigate('syncs')} />
    ) : (
      <SyncsPage
        runs={runs}
        topology={topology}
        onOpenSync={(id) => navigate(`syncs/${id}`)}
      />
    )

  return (
    <Shell
      tab={route.tab}
      detail={detail}
      onTab={(tab) => navigate(tab)}
      connected={connected}
      syncing={syncing}
      lastSyncedAt={lastSyncedAt}
      onRefresh={() => void refresh()}
      onSignOut={onSignOut}
      health={health}
    >
      {dataError ? (
        <div className="block">
          <p className="inline-error">读取管理面失败：{dataError}</p>
        </div>
      ) : null}
      {page}
    </Shell>
  )
}
