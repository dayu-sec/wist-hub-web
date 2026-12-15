import { useCallback, useEffect, useState } from 'react'
import { ApiError, getSync, type SyncDetail } from '../api'
import {
  formatBytes,
  formatDateTime,
  formatDuration,
  percent,
  shortDigest,
} from '../format'
import { Badge, Empty, Loading, Progress, StateBadge } from '../components/ui'

interface Props {
  id: number
  onBack: () => void
}

export function SyncDetailPage({ id, onBack }: Props) {
  const [detail, setDetail] = useState<SyncDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      const value = await getSync(id)
      setDetail(value)
      setError(null)
    } catch (err) {
      setError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    setLoading(true)
    setDetail(null)
    void load()
  }, [load])

  // 只在进行中的 run 上轮询：结束后停掉，别让一个打开着的详情页一直打管理面。
  useEffect(() => {
    if (detail?.run.state !== 'running') return
    const timer = window.setInterval(() => void load(), 5_000)
    return () => window.clearInterval(timer)
  }, [detail?.run.state, load])

  if (loading) {
    return (
      <div className="page-shell">
        <div className="block">
          <Loading label={`正在读取 run #${id}…`} />
        </div>
      </div>
    )
  }

  if (error && !detail) {
    return (
      <div className="page-shell">
        <header className="page-header">
          <div className="page-header__row">
            <div>
              <h1 className="page-title">同步 #{id}</h1>
              <p className="page-summary">读完这条记录失败。</p>
            </div>
            <div className="page-actions">
              <button type="button" className="button button--ghost" onClick={onBack}>
                返回列表
              </button>
            </div>
          </div>
        </header>
        <main className="page-main">
          <section className="block">
            <p className="inline-error">{error}</p>
          </section>
        </main>
      </div>
    )
  }

  if (!detail) return null

  const { run, targets, blobs } = detail
  const mismatched = targets.filter(
    (target) => target.target_digest && target.target_digest !== run.source_digest,
  )
  const hasDigestError = mismatched.some((target) => target.state === 'failed')
  const pending = targets.filter((target) => !target.target_digest)
  const digestSummary =
    targets.length === 0
      ? null
      : mismatched.length > 0
        ? hasDigestError
          ? { tone: 'red' as const, label: '有目标 digest 不一致' }
          : { tone: 'amber' as const, label: '有目标保留原 digest' }
        : pending.length > 0
          ? { tone: 'amber' as const, label: '有目标尚未写 tag' }
          : { tone: 'green' as const, label: '全部目标 digest 一致' }

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">
              {run.component} <span className="title-version">{run.version}</span>
            </h1>
            <p className="page-summary">
              run #{run.id} · 触发者 <strong>{run.actor || '—'}</strong> · 开始{' '}
              {formatDateTime(run.started_at)} · 耗时 {formatDuration(run.started_at, run.finished_at)}
            </p>
          </div>
          <div className="page-actions">
            <StateBadge state={run.state} />
            <button type="button" className="button button--ghost" onClick={onBack}>
              返回列表
            </button>
          </div>
        </div>
      </header>

      <main className="page-main">
        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">源</h2>
                <p className="card__subtitle">
                  源 digest 是本次分发的基线。目标端 digest 与它不一致时，整次 run 按失败处理。
                </p>
              </div>
              <div className="card__aside">
                {digestSummary ? (
                  <Badge tone={digestSummary.tone}>{digestSummary.label}</Badge>
                ) : null}
              </div>
            </div>
            <dl className="kv">
              <div className="kv__row">
                <dt>源 digest</dt>
                <dd className="cell-mono" title={run.source_digest}>
                  {run.source_digest}
                </dd>
              </div>
              <div className="kv__row">
                <dt>开始 / 结束</dt>
                <dd>
                  {formatDateTime(run.started_at)} → {formatDateTime(run.finished_at)}
                </dd>
              </div>
              {run.error_code || run.message ? (
                <div className="kv__row">
                  <dt>错误</dt>
                  <dd className="cell-error">
                    {run.error_code ? <code>{run.error_code}</code> : null} {run.message ?? ''}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </section>

        <section className="block">
          {targets.length === 0 ? (
            <div className="card">
              <Empty
                title="这次 run 还没有目标记录"
                hint="可能仍在解析源 index，或者源 digest 校验先失败了。"
              />
            </div>
          ) : (
            <div className="grid">
              {targets.map((target) => {
                const same = target.target_digest === run.source_digest
                return (
                  <div className="card target-card" key={target.target}>
                    <div className="card__header">
                      <div>
                        <h2 className="card__title">{target.target}</h2>
                        <p className="card__subtitle">更新于 {formatDateTime(target.updated_at)}</p>
                      </div>
                      <div className="card__aside">
                        <StateBadge state={target.state} />
                      </div>
                    </div>

                    <dl className="kv kv--compact">
                      <div className="kv__row">
                        <dt>目标 digest</dt>
                        <dd>
                          <span className="cell-mono" title={target.target_digest ?? ''}>
                            {shortDigest(target.target_digest)}
                          </span>{' '}
                          {target.target_digest ? (
                            same ? (
                              <Badge tone="green">一致</Badge>
                            ) : target.state === 'skipped' ? (
                              <Badge tone="amber">保留原 digest</Badge>
                            ) : (
                              <Badge tone="red">不一致</Badge>
                            )
                          ) : target.state === 'running' ? (
                            <Badge tone="blue">进行中</Badge>
                          ) : (
                            <Badge tone="gray">未写 tag</Badge>
                          )}
                        </dd>
                      </div>
                      <div className="kv__row">
                        <dt>层</dt>
                        <dd>
                          <Progress done={target.blobs_done} total={target.blobs_total} label="层" />
                        </dd>
                      </div>
                      <div className="kv__row">
                        <dt>字节</dt>
                        <dd>
                          <Progress done={target.bytes_done} total={target.bytes_total} showCounts={false} />
                          <span className="cell-sub">
                            {formatBytes(target.bytes_done)} / {formatBytes(target.bytes_total)} ·{' '}
                            {percent(target.bytes_done, target.bytes_total)}%
                          </span>
                        </dd>
                      </div>
                    </dl>

                    {target.error ? (
                      <p className={target.state === 'failed' ? 'inline-error' : 'note'}>
                        {target.error}
                      </p>
                    ) : null}
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">逐层状态</h2>
                <p className="card__subtitle">
                  「已上传」= 本次真的传了；「已跳过」= 目标端 HEAD 命中（零上传）。attempts 是该层在这条 run 里被记录的次数。
                </p>
              </div>
            </div>

            {blobs.length === 0 ? (
              <Empty title="还没有层记录" hint="blob 阶段开始后，这里会按目标列出每一层。" />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>目标</th>
                      <th>层 digest</th>
                      <th>大小</th>
                      <th>状态</th>
                      <th>attempts</th>
                      <th>更新于</th>
                    </tr>
                  </thead>
                  <tbody>
                    {blobs.map((blob) => (
                      <tr key={`${blob.target}:${blob.digest}`}>
                        <td>{blob.target}</td>
                        <td className="cell-mono" title={blob.digest}>
                          {shortDigest(blob.digest)}
                        </td>
                        <td>{formatBytes(blob.size)}</td>
                        <td>
                          <StateBadge state={blob.state} />
                        </td>
                        <td>{blob.attempts}</td>
                        <td>{formatDateTime(blob.updated_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
