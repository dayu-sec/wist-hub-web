import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ApiError,
  getApiMeta,
  type ApiEndpointMeta,
  type ApiMeta,
  type RunSummary,
  type TargetsResponse,
} from '../api'
import { getToken } from '../auth'
import { formatRelativeTime } from '../format'
import { Badge, StatCard } from '../components/ui'

interface Props {
  runs: RunSummary[]
  topology: TargetsResponse | null
}

type ProbeState = 'pending' | 'ok' | 'error' | 'skipped'

interface ProbeResult {
  state: ProbeState
  status?: number
  latencyMs?: number
  at?: number
  detail?: string
}

const INTERNAL_INTERVAL_MS = 30_000
const EXTERNAL_INTERVAL_MS = 300_000

function probeKey(endpoint: ApiEndpointMeta): string {
  return `${endpoint.method} ${endpoint.path}`
}

function isProbeable(endpoint: ApiEndpointMeta): boolean {
  return endpoint.probe !== 'none' && endpoint.probe !== 'manual'
}

export function ApiPage({ runs, topology }: Props) {
  const [meta, setMeta] = useState<ApiMeta | null>(null)
  const [metaError, setMetaError] = useState<string | null>(null)
  const [results, setResults] = useState<Record<string, ProbeResult>>({})
  const [checking, setChecking] = useState(false)
  const [lastInternal, setLastInternal] = useState<number | null>(null)
  const [lastExternal, setLastExternal] = useState<number | null>(null)

  // probe 只读 ref：App 每 30s 刷新 runs/topology 时，不应该重置外部探测的 5 分钟节奏。
  const runsRef = useRef(runs)
  runsRef.current = runs
  const topologyRef = useRef(topology)
  topologyRef.current = topology

  useEffect(() => {
    let alive = true
    void getApiMeta()
      .then((value) => {
        if (!alive) return
        setMeta(value)
        setMetaError(null)
      })
      .catch((err: unknown) => {
        if (!alive) return
        setMetaError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
      })
    return () => {
      alive = false
    }
  }, [])

  const probe = useCallback(async (endpoint: ApiEndpointMeta): Promise<ProbeResult> => {
    if (!isProbeable(endpoint)) {
      return {
        state: 'skipped',
        detail:
          endpoint.probe === 'none' ? '写接口，不自动探测' : '需要具体文件，手动验证',
      }
    }

    let path = endpoint.path
    if (endpoint.probe === 'sync_detail') {
      const run = runsRef.current[0]
      if (!run) return { state: 'skipped', detail: '还没有分发记录' }
      path = `/api/syncs/${run.id}`
    } else if (endpoint.probe === 'downloads' || endpoint.probe === 'source_artifacts') {
      const component = topologyRef.current?.sources[0]?.component
      if (!component) return { state: 'skipped', detail: '还没有订阅源' }
      const encoded = encodeURIComponent(component)
      path =
        endpoint.probe === 'downloads'
          ? `/api/components/${encoded}/downloads?expires=60`
          : `/api/sources/${encoded}/artifacts`
    }

    const token = getToken()
    const started = performance.now()
    try {
      const response = await fetch(path, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'same-origin',
      })
      const latencyMs = Math.round(performance.now() - started)
      const at = Date.now()
      if (response.status === 401) {
        return { state: 'error', status: 401, latencyMs, at, detail: '令牌无效 / 过期' }
      }
      if (response.status >= 500) {
        return {
          state: 'error',
          status: response.status,
          latencyMs,
          at,
          detail: `HTTP ${response.status}`,
        }
      }
      if (response.status >= 400) {
        let code = ''
        try {
          const body = (await response.json()) as { error?: { code?: string } }
          code = body.error?.code ?? ''
        } catch {
          // 非 JSON 就只报状态码。
        }
        // 这几项是「路由可达且鉴权通过，只是当前没有数据」，不算接口故障。
        const acceptable = [
          'version_required',
          'run_not_found',
          'artifact_not_found',
          'source_not_found',
        ].includes(code)
        return {
          state: acceptable ? 'ok' : 'error',
          status: response.status,
          latencyMs,
          at,
          detail: `HTTP ${response.status}${code ? ` ${code}` : ''}`,
        }
      }
      return { state: 'ok', status: response.status, latencyMs, at }
    } catch (err) {
      return {
        state: 'error',
        latencyMs: Math.round(performance.now() - started),
        at: Date.now(),
        detail: String(err),
      }
    }
  }, [])

  const probeMany = useCallback(
    async (endpoints: ApiEndpointMeta[]) => {
      const selected = endpoints.filter(isProbeable)
      if (selected.length === 0) return
      const entries = await Promise.all(
        selected.map(async (endpoint) => [probeKey(endpoint), await probe(endpoint)] as const),
      )
      setResults((current) => {
        const next = { ...current }
        for (const [key, value] of entries) next[key] = value
        return next
      })
    },
    [probe],
  )

  useEffect(() => {
    if (!meta) return
    const internal = meta.endpoints.filter((endpoint) => !endpoint.external)
    let alive = true
    const tick = async () => {
      setChecking(true)
      await probeMany(internal)
      if (alive) {
        setLastInternal(Date.now())
        setChecking(false)
      }
    }
    void tick()
    const timer = window.setInterval(() => void tick(), INTERNAL_INTERVAL_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [meta, probeMany])

  useEffect(() => {
    if (!meta) return
    const external = meta.endpoints.filter((endpoint) => endpoint.external && isProbeable(endpoint))
    if (external.length === 0) return
    let alive = true
    const tick = async () => {
      await probeMany(external)
      if (alive) setLastExternal(Date.now())
    }
    void tick()
    const timer = window.setInterval(() => void tick(), EXTERNAL_INTERVAL_MS)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [meta, probeMany])

  // 首屏时 runs/topology 还没拉回来，带参数的探测会先「跳过」。
  // 数据到位后补一轮（只在这一步从无到有时触发，不打乱 30s / 5min 节奏）。
  const dataReady = runs.length > 0 && (topology?.sources.length ?? 0) > 0
  useEffect(() => {
    if (!meta || !dataReady) return
    void probeMany(meta.endpoints).then(() => {
      const now = Date.now()
      setLastInternal(now)
      setLastExternal(now)
    })
  }, [meta, dataReady, probeMany])

  async function checkAll() {
    if (!meta) return
    setChecking(true)
    try {
      await probeMany(meta.endpoints)
      const now = Date.now()
      setLastInternal(now)
      setLastExternal(now)
    } finally {
      setChecking(false)
    }
  }

  const summary = useMemo(() => {
    const endpoints = meta?.endpoints ?? []
    const probeable = endpoints.filter(isProbeable)
    const ok = probeable.filter((endpoint) => results[probeKey(endpoint)]?.state === 'ok').length
    const failed = probeable.filter(
      (endpoint) => results[probeKey(endpoint)]?.state === 'error',
    ).length
    return { total: probeable.length, ok, failed }
  }, [meta, results])

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">接口自检</h1>
            <p className="page-summary">
              接口清单来自 ctrl 的 <code>GET /api/meta</code>，WEB 不维护第二份。
              内部接口每 30s 探测；GitHub / registry 外部接口每 5 分钟；写接口不自动探测。
            </p>
          </div>
          <div className="page-actions">
            <button
              type="button"
              className="button button--primary"
              onClick={() => void checkAll()}
              disabled={checking || !meta}
            >
              {checking ? '检测中…' : '立即检测全部'}
            </button>
          </div>
        </div>
      </header>

      <main className="page-main">
        {metaError ? (
          <section className="block">
            <p className="inline-error">读取接口清单失败：{metaError}</p>
          </section>
        ) : null}

        <section className="block">
          <div className="stat-grid">
            <StatCard
              label="正常"
              value={`${summary.ok}/${summary.total}`}
              hint={summary.failed > 0 ? `${summary.failed} 个失败` : '可探测接口'}
              tone={summary.failed > 0 ? 'crit' : undefined}
            />
            <StatCard
              label="内部探测"
              value={lastInternal ? formatRelativeTime(lastInternal) : '—'}
              hint="每 30 秒"
            />
            <StatCard
              label="外部探测"
              value={lastExternal ? formatRelativeTime(lastExternal) : '—'}
              hint="GitHub / registry，每 5 分钟"
            />
            <StatCard
              label="ctrl 版本"
              value={meta?.version ?? '—'}
              hint={meta ? `${meta.endpoints.length} 个接口` : '清单未加载'}
            />
          </div>
        </section>

        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">管理面接口与状态</h2>
                <p className="card__subtitle">
                  只列出**管理面**（<code>/api/*</code>，需要 admin 凭据）；开放面是另一个监听上的
                  另一份契约，见下方卡片。状态是 WEB 在浏览器里真实请求的结果；4xx 里「无数据」类响应（如
                  <code> version_required</code>）按可达处理，<code>401</code> / <code>5xx</code>
                  算失败。
                </p>
              </div>
            </div>

            {!meta ? (
              metaError ? null : (
                <p className="loading-line">正在读取接口清单…</p>
              )
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>方法</th>
                      <th>路径</th>
                      <th>说明</th>
                      <th>鉴权</th>
                      <th>探测</th>
                      <th>状态</th>
                      <th>延迟</th>
                      <th>最近检测</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meta.endpoints.map((endpoint) => {
                      const result = results[probeKey(endpoint)]
                      const state = result?.state ?? 'pending'
                      return (
                        <tr key={probeKey(endpoint)}>
                          <td>
                            <Badge tone={endpoint.method === 'GET' ? 'blue' : 'amber'}>
                              {endpoint.method}
                            </Badge>
                          </td>
                          <td className="cell-mono">{endpoint.path}</td>
                          <td>{endpoint.summary}</td>
                          <td>{endpoint.auth ? <span className="cell-nowrap">需令牌</span> : '公开'}</td>
                          <td className="cell-nowrap">
                            {endpoint.probe === 'none'
                              ? '写接口'
                              : endpoint.probe === 'manual'
                                ? '手动'
                                : endpoint.external
                                  ? '外部 5min'
                                  : '自动 30s'}
                          </td>
                          <td>
                            {endpoint.probe === 'none' ? (
                              <Badge tone="gray">不探测</Badge>
                            ) : endpoint.probe === 'manual' ? (
                              <Badge tone="gray">手动</Badge>
                            ) : (
                              <ProbeBadge result={result} state={state} />
                            )}
                          </td>
                          <td className="cell-mono">
                            {result?.latencyMs !== undefined ? `${result.latencyMs} ms` : '—'}
                          </td>
                          <td className="cell-nowrap">
                            {result?.at ? formatRelativeTime(result.at) : '—'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">开放面（站点 / 安装脚本）</h2>
                <p className="card__subtitle">
                  {meta?.open?.enabled
                    ? '独立监听上的另一份契约：令牌同样由 wist-cred 签发，但角色是 download 且必须声明 resources.components；管理接口不会出现在这里。'
                    : '未配置 [open]：开放面未启用（令牌只来自 wist-cred，启用时必须同时配 [credentials]）。'}
                </p>
              </div>
            </div>

            {!meta?.open?.enabled ? (
              <p className="loading-line">未启用</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>方法</th>
                      <th>路径</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meta.open.endpoints.map((endpoint) => (
                      <tr key={`${endpoint.method} ${endpoint.path}`}>
                        <td>
                          <Badge tone={endpoint.method === 'GET' ? 'blue' : 'amber'}>
                            {endpoint.method}
                          </Badge>
                        </td>
                        <td>
                          <code>{endpoint.path}</code>
                        </td>
                        <td>{endpoint.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section className="block">
          <p className="note">
            <strong>为什么写接口不探测：</strong>
            <code>POST /api/sources</code> 会真的改配置，健康检查不能有副作用。
            外部探测会请求 GitHub API 与 ghcr，自动频率压到 5 分钟；需要立刻确认时点「立即检测全部」。
          </p>
        </section>
      </main>
    </div>
  )
}

function ProbeBadge({ state, result }: { state: ProbeState; result?: ProbeResult }) {
  if (state === 'pending') return <Badge tone="gray">待检测</Badge>
  if (state === 'skipped') return <Badge tone="gray">跳过</Badge>
  if (state === 'ok') {
    return (
      <span title={result?.detail ?? ''}>
        <Badge tone="green">正常{result?.status ? ` ${result.status}` : ''}</Badge>
      </span>
    )
  }
  return (
    <span title={result?.detail ?? ''}>
      <Badge tone="red">失败{result?.status ? ` ${result.status}` : ''}</Badge>
    </span>
  )
}
