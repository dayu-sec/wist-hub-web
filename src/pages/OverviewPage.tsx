import { useEffect, useMemo, useState } from 'react'
import type { HubHealth, RunSummary, SyncDetail, TargetsResponse } from '../api'
import { getSync } from '../api'
import { formatBytes, shortDigest } from '../format'
import { Empty, Loading, MatrixCell, StatCard, StateBadge } from '../components/ui'

interface Props {
  health: HubHealth | null
  runs: RunSummary[]
  topology: TargetsResponse | null
  onOpenSync: (id: number) => void
}

/** 每个组件最近一次分发（按 started_at，再按 id 打破平局）。 */
function latestByComponent(runs: RunSummary[]): Map<string, RunSummary> {
  const latest = new Map<string, RunSummary>()
  for (const run of runs) {
    const current = latest.get(run.component)
    if (!current) {
      latest.set(run.component, run)
      continue
    }
    const order = new Date(run.started_at).getTime() - new Date(current.started_at).getTime()
    if (order > 0 || (order === 0 && run.id > current.id)) {
      latest.set(run.component, run)
    }
  }
  return latest
}

export function OverviewPage({ health, runs, topology, onOpenSync }: Props) {
  const latest = useMemo(() => latestByComponent(runs), [runs])
  const components = useMemo(() => {
    const names = new Set<string>()
    for (const source of topology?.sources ?? []) names.add(source.component)
    for (const run of runs) names.add(run.component)
    return [...names].sort((left, right) => left.localeCompare(right))
  }, [topology, runs])

  // 详情是按需拉的：组件数就是订阅数（个位数），不会打爆管理面。
  const [details, setDetails] = useState<Map<number, SyncDetail>>(new Map())
  const [detailError, setDetailError] = useState<string | null>(null)

  useEffect(() => {
    const ids = [...latest.values()].map((run) => run.id)
    if (ids.length === 0) {
      setDetails(new Map())
      return
    }
    let alive = true
    void Promise.all(ids.map((id) => getSync(id)))
      .then((values) => {
        if (!alive) return
        setDetails(new Map(values.map((value) => [value.run.id, value])))
        setDetailError(null)
      })
      .catch((err: unknown) => {
        if (alive) setDetailError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      alive = false
    }
  }, [latest])

  const targets = useMemo(() => {
    const names = new Set<string>()
    for (const target of topology?.targets ?? []) names.add(target.name)
    for (const detail of details.values()) {
      for (const target of detail.targets) names.add(target.target)
    }
    return [...names].sort((left, right) => left.localeCompare(right))
  }, [topology, details])

  const totals = useMemo(() => {
    let uploaded = 0
    let bytes = 0
    for (const detail of details.values()) {
      for (const target of detail.targets) {
        uploaded += target.blobs_done
        bytes += target.bytes_done
      }
    }
    return { uploaded, bytes }
  }, [details])

  const imageByComponent = useMemo(() => {
    const images = new Map<string, string>()
    for (const source of topology?.sources ?? []) images.set(source.component, source.image)
    return images
  }, [topology])

  const detailPending = latest.size > 0 && details.size < latest.size

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">总览</h1>
            <p className="page-summary">
              订阅的 GitHub 项目产出的最新制品，由 <code>wist-hub-ctrl</code> 分发到各云端点。
              矩阵取<strong>每个组件最近一次分发</strong>；只读，不触发任何同步。
            </p>
          </div>
        </div>
      </header>

      <main className="page-main">
        <section className="block">
          <div className="stat-grid">
            <StatCard
              label="组件"
              value={health?.sources ?? topology?.sources.length ?? '—'}
              hint="登记在 [[sources]]"
            />
            <StatCard
              label="目标云"
              value={health?.targets ?? topology?.targets.length ?? '—'}
              hint="登记在 [[targets]]"
            />
            <StatCard
              label="轮询"
              value={health ? (health.poller.enabled ? `${health.poller.interval_secs}s` : '关闭') : '—'}
              hint={health ? `账本 ${health.ledger}` : '管理面未连接'}
              tone={health && !health.poller.enabled ? 'warn' : undefined}
            />
            <StatCard
              label="最近一轮已传"
              value={detailPending ? '…' : formatBytes(totals.bytes)}
              hint={
                detailPending
                  ? '正在汇总…'
                  : `${totals.uploaded} 层 / ${components.length} 个组件`
              }
            />
          </div>
        </section>

        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">版本矩阵</h2>
                <p className="card__subtitle">
                  组件 × 云。格子里的状态来自目标端账本；「digest 一致」是目标 digest 与源 digest 的判等结果。
                </p>
              </div>
            </div>

            {components.length === 0 ? (
              <Empty
                title="还没有任何组件"
                hint="在 wist-hub-ctrl.toml 的 [[sources]] 里登记组件后，这里会出现它的最新版本与各云端点状态。"
              />
            ) : targets.length === 0 ? (
              <Empty title="还没有配置目标云" hint="在 [[targets]] 里登记 TCR / ACR 等目标后重新加载。" />
            ) : (
              <div className="table-wrap">
                <table className="table matrix-table">
                  <thead>
                    <tr>
                      <th>组件</th>
                      <th>最新版本</th>
                      <th>源 digest</th>
                      {targets.map((target) => (
                        <th key={target}>{target}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {components.map((component) => {
                      const run = latest.get(component)
                      const detail = run ? details.get(run.id) : undefined
                      const byTarget = new Map(detail?.targets.map((target) => [target.target, target]))
                      return (
                        <tr key={component}>
                          <td>
                            <span className="cell-strong">{component}</span>
                            {imageByComponent.get(component) ? (
                              <span className="cell-sub cell-mono">
                                {imageByComponent.get(component)}
                              </span>
                            ) : null}
                          </td>
                          <td>
                            {run ? (
                              <button
                                type="button"
                                className="link-button"
                                onClick={() => onOpenSync(run.id)}
                                title={`打开 run #${run.id} 的详情`}
                              >
                                {run.version}
                              </button>
                            ) : (
                              <span className="muted">未分发</span>
                            )}
                            {run ? (
                              <span className="cell-sub">
                                <StateBadge state={run.state} />
                              </span>
                            ) : null}
                          </td>
                          <td className="cell-mono" title={run?.source_digest ?? ''}>
                            {run ? shortDigest(run.source_digest) : '—'}
                          </td>
                          {targets.map((name) => {
                            const target = byTarget.get(name)
                            return (
                              <td key={name}>
                                <MatrixCell
                                  state={target?.state}
                                  sourceDigest={run?.source_digest}
                                  targetDigest={target?.target_digest}
                                />
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {detailError ? (
              <p className="inline-error">读取最近一次分发详情失败：{detailError}</p>
            ) : null}
            {components.length > 0 && details.size === 0 && runs.length > 0 ? (
              <Loading label="正在读取各组件最近一次分发…" />
            ) : null}
          </div>

          <p className="note">
            <strong>口径提示：</strong>零记录 ≠ 故障。「未分发」表示账本里没有该组件的记录；
            「已跳过」表示目标端已有同 digest 的层或 tag（零上传）——后者是正常结果，不是失败。
            失败不会自动重试，需要人工重新触发 <code>sync</code>。
          </p>
        </section>
      </main>
    </div>
  )
}
