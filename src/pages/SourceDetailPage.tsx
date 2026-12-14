import { useCallback, useEffect, useState } from 'react'
import {
  ApiError,
  getComponentDownloads,
  getSourceArtifacts,
  getSync,
  type ComponentDownloads,
  type RunSummary,
  type SourceArtifacts,
  type SyncDetail,
  type TargetsResponse,
} from '../api'
import {
  formatBytes,
  formatDateTime,
  formatDuration,
  percent,
  shortDigest,
} from '../format'
import { Badge, Empty, StateBadge } from '../components/ui'

interface Props {
  component: string
  topology: TargetsResponse | null
  runs: RunSummary[]
  onOpenSync: (id: number) => void
  onBack: () => void
}

export function SourceDetailPage({ component, topology, runs, onOpenSync, onBack }: Props) {
  const source = topology?.sources.find((item) => item.component === component) ?? null
  const componentRuns = runs.filter((run) => run.component === component)
  const latest = componentRuns[0] ?? null

  const [detail, setDetail] = useState<SyncDetail | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)

  const [artifacts, setArtifacts] = useState<SourceArtifacts | null>(null)
  const [artifactsError, setArtifactsError] = useState<string | null>(null)
  const [artifactsLoading, setArtifactsLoading] = useState(false)

  const [downloads, setDownloads] = useState<ComponentDownloads | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [downloadsLoading, setDownloadsLoading] = useState(false)

  const loadArtifacts = useCallback(async () => {
    setArtifactsLoading(true)
    try {
      const value = await getSourceArtifacts(component)
      setArtifacts(value)
      setArtifactsError(null)
    } catch (err) {
      setArtifacts(null)
      setArtifactsError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      setArtifactsLoading(false)
    }
  }, [component])

  useEffect(() => {
    if (!source) return
    void loadArtifacts()
  }, [source?.component, loadArtifacts])

  const loadDownloads = useCallback(async () => {
    setDownloadsLoading(true)
    try {
      const value = await getComponentDownloads(component)
      setDownloads(value)
      setDownloadError(null)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'version_required') {
        setDownloads(null)
        setDownloadError(null)
      } else {
        setDownloads(null)
        setDownloadError(
          err instanceof ApiError ? `${err.message}（${err.code}）` : String(err),
        )
      }
    } finally {
      setDownloadsLoading(false)
    }
  }, [component])

  useEffect(() => {
    if (!source) return
    void loadDownloads()
  }, [source?.component, latest?.id, loadDownloads])

  useEffect(() => {
    if (!latest) {
      setDetail(null)
      setDetailError(null)
      return
    }
    let alive = true
    void getSync(latest.id)
      .then((value) => {
        if (alive) {
          setDetail(value)
          setDetailError(null)
        }
      })
      .catch((err: unknown) => {
        if (alive) {
          setDetail(null)
          setDetailError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
        }
      })
    return () => {
      alive = false
    }
  }, [latest?.id])

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">{component}</h1>
            <p className="page-summary">
              {source ? (
                <>
                  镜像 <code>{source.image}</code> · registry <code>{source.registry}</code> ·
                  repository <code>{source.repository}</code>
                </>
              ) : (
                '正在读取源配置…'
              )}
            </p>
          </div>
          <div className="page-actions">
            <button type="button" className="button button--ghost" onClick={onBack}>
              返回源列表
            </button>
          </div>
        </div>
      </header>

      <main className="page-main">
        {topology && !source ? (
          <section className="block">
            <div className="card">
              <Empty
                title={`没有找到源 ${component}`}
                hint="它可能已被移除，或者管理面还没刷新。返回列表重新看一次。"
              />
            </div>
          </section>
        ) : null}

        {source ? (
          <section className="block">
            <div className="grid grid--stretch">
              <div className="card">
                <div className="card__header">
                  <div>
                    <h2 className="card__title">源配置</h2>
                    <p className="card__subtitle">
                      运行期新增的源在 <code>&lt;配置名&gt;.d/</code> 覆盖层里。
                    </p>
                  </div>
                </div>
                <dl className="kv">
                  <div className="kv__row">
                    <dt>组件</dt>
                    <dd>{source.component}</dd>
                  </div>
                  <div className="kv__row">
                    <dt>镜像</dt>
                    <dd className="cell-mono">{source.image}</dd>
                  </div>
                  <div className="kv__row">
                    <dt>registry / repository</dt>
                    <dd className="cell-mono">
                      {source.registry} / {source.repository}
                    </dd>
                  </div>
                  <div className="kv__row">
                    <dt>Release 包</dt>
                    <dd>
                      {source.releases ? (
                        <Badge tone="green">同步</Badge>
                      ) : (
                        <Badge tone="gray">未开启</Badge>
                      )}
                    </dd>
                  </div>
                  <div className="kv__row">
                    <dt>存储</dt>
                    <dd className="cell-mono">
                      {source.storage && source.storage.length > 0
                        ? source.storage.join(', ')
                        : '全部 target 存储'}
                    </dd>
                  </div>
                  <div className="kv__row">
                    <dt>镜像凭据</dt>
                    <dd>
                      {source.has_credentials ? (
                        <Badge tone="green">已配置</Badge>
                      ) : (
                        <Badge tone="gray">未配置</Badge>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="card">
                <div className="card__header">
                  <div>
                    <h2 className="card__title">最近一次分发</h2>
                    <p className="card__subtitle">
                      {latest
                        ? `run #${latest.id} · ${formatDateTime(latest.started_at)}`
                        : '账本里还没有这个组件的分发记录。'}
                    </p>
                  </div>
                  {latest ? (
                    <div className="card__aside">
                      <StateBadge state={latest.state} />
                    </div>
                  ) : null}
                </div>

                {latest ? (
                  <>
                    <dl className="kv kv--compact">
                      <div className="kv__row">
                        <dt>版本</dt>
                        <dd className="cell-mono">{latest.version}</dd>
                      </div>
                      <div className="kv__row">
                        <dt>源 digest</dt>
                        <dd className="cell-mono" title={latest.source_digest}>
                          {shortDigest(latest.source_digest)}
                        </dd>
                      </div>
                      <div className="kv__row">
                        <dt>耗时</dt>
                        <dd>{formatDuration(latest.started_at, latest.finished_at)}</dd>
                      </div>
                    </dl>

                    {detail ? (
                      <div className="table-wrap source-targets">
                        <table className="table">
                          <thead>
                            <tr>
                              <th>目标</th>
                              <th>状态</th>
                              <th>digest</th>
                              <th>层</th>
                              <th>字节</th>
                            </tr>
                          </thead>
                          <tbody>
                            {detail.targets.map((target) => {
                              const same = target.target_digest === latest.source_digest
                              return (
                                <tr key={target.target}>
                                  <td>{target.target}</td>
                                  <td>
                                    <StateBadge state={target.state} />
                                  </td>
                                  <td>
                                    {target.target_digest ? (
                                      same ? (
                                        <Badge tone="green">一致</Badge>
                                      ) : (
                                        <Badge tone="red">不一致</Badge>
                                      )
                                    ) : (
                                      <Badge tone="gray">未写</Badge>
                                    )}
                                  </td>
                                  <td>
                                    <span className="cell-mono">
                                      {target.blobs_done}/{target.blobs_total}
                                    </span>
                                  </td>
                                  <td>
                                    <span className="cell-mono">
                                      {formatBytes(target.bytes_done)} /{' '}
                                      {formatBytes(target.bytes_total)}
                                    </span>
                                    <span className="cell-sub">
                                      {percent(target.bytes_done, target.bytes_total)}%
                                    </span>
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : detailError ? (
                      <p className="inline-error">{detailError}</p>
                    ) : (
                      <p className="loading-line">正在读取目标进度…</p>
                    )}

                    <div className="form-actions">
                      <button
                        type="button"
                        className="button button--sm"
                        onClick={() => onOpenSync(latest.id)}
                      >
                        查看 run 详情
                      </button>
                    </div>
                  </>
                ) : (
                  <Empty
                    title="还没有分发记录"
                    hint="ctrl 轮询发现新 tag，或手工执行 sync 后，这里会出现版本与目标进度。"
                  />
                )}
              </div>
            </div>
          </section>
        ) : null}

        <section className="block">
          <div className="grid grid--stretch">
            <div className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">镜像 tag</h2>
                  <p className="card__subtitle">
                    探测 <code>{source?.image ?? component}</code> 的 tags/list（按 semver 取最新 30 个）。
                  </p>
                </div>
                <div className="card__aside">
                  <button
                    type="button"
                    className="button button--sm button--ghost"
                    onClick={() => void loadArtifacts()}
                    disabled={artifactsLoading}
                  >
                    {artifactsLoading ? '探测中…' : '重新探测'}
                  </button>
                </div>
              </div>

              {artifacts?.image.error ? (
                <p className="inline-error">探测镜像 tag 失败：{artifacts.image.error}</p>
              ) : artifacts ? (
                artifacts.image.tags.length === 0 ? (
                  <Empty
                    title="没有发现镜像 tag"
                    hint="公开仓库可能还没推过镜像；私有仓库需要在源上配凭据。"
                  />
                ) : (
                  <div className="tag-list">
                    {artifacts.image.tags.map((tag) => (
                      <span className="tag-chip" key={tag}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )
              ) : artifactsError ? (
                <p className="inline-error">{artifactsError}</p>
              ) : (
                <p className="loading-line">正在探测镜像 tag…</p>
              )}
            </div>

            <div className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">Release 包</h2>
                  <p className="card__subtitle">
                    {source?.releases
                      ? 'GitHub Releases 的资产（最近 10 个）；只读探测，不会触发同步。'
                      : '当前源未开启 Release 同步；这里仅只读展示 GitHub 上的资产。'}
                  </p>
                </div>
              </div>

              {artifacts?.release_error ? (
                <p className="inline-error">探测 Release 失败：{artifacts.release_error}</p>
              ) : artifacts ? (
                artifacts.releases.length === 0 ? (
                  <Empty
                    title="没有发现 Release"
                    hint="仓库可能只推镜像，或者 Release 还没有发布。"
                  />
                ) : (
                  <div className="release-list">
                    {artifacts.releases.map((release) => (
                      <div className="release-item" key={release.tag_name}>
                        <div className="release-item__head">
                          <span className="cell-mono">{release.tag_name}</span>
                          {release.draft ? <Badge tone="amber">draft</Badge> : null}
                          <span className="cell-sub">
                            {formatDateTime(release.published_at)}
                          </span>
                        </div>
                        {release.assets.length === 0 ? (
                          <span className="muted">没有资产</span>
                        ) : (
                          <ul className="asset-list">
                            {release.assets.map((asset) => (
                              <li key={asset.id}>
                                <span className="cell-mono">{asset.name}</span>
                                <span>{formatBytes(asset.size)}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )
              ) : artifactsError ? (
                <p className="inline-error">{artifactsError}</p>
              ) : (
                <p className="loading-line">正在探测 Release…</p>
              )}
            </div>
          </div>
        </section>

        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">下载地址</h2>
                <p className="card__subtitle">
                  镜像引用 + Release 包签名 URL；签名 URL 默认 300s 后过期，稳定链接每次重新签名。
                </p>
              </div>
              <div className="card__aside">
                <button
                  type="button"
                  className="button button--sm button--ghost"
                  onClick={() => void loadDownloads()}
                  disabled={downloadsLoading}
                >
                  {downloadsLoading ? '刷新中…' : '刷新'}
                </button>
              </div>
            </div>

            {downloadError ? (
              <p className="inline-error">{downloadError}</p>
            ) : downloads ? (
              <>
                <div className="download-block">
                  <h3 className="download-block__title">镜像</h3>
                  <ul className="download-list">
                    {downloads.images.map((image) => (
                      <li key={image.target}>
                        <span className="download-list__label">{image.target}</span>
                        <code className="download-list__value">{image.reference}</code>
                        {image.state && image.state !== 'source' ? (
                          <StateBadge state={image.state} />
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="download-block">
                  <h3 className="download-block__title">Release 包</h3>
                  {downloads.packages.length === 0 ? (
                    <p className="muted">
                      这个版本还没有已同步到对象存储的包（开启 Release 同步并完成一轮后出现）。
                    </p>
                  ) : (
                    <ul className="download-list">
                      {downloads.packages.map((pkg) => (
                        <li key={`${pkg.storage}:${pkg.key}`}>
                          <span className="download-list__label">{pkg.storage}</span>
                          <code className="download-list__value">{pkg.file}</code>
                          <span className="muted">{formatBytes(pkg.size)}</span>
                          {pkg.url ? (
                            <a
                              className="button button--sm button--primary"
                              href={pkg.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              下载
                            </a>
                          ) : (
                            <span className="inline-error">{pkg.error ?? '无法签名'}</span>
                          )}
                          <code className="download-list__path" title="稳定链接">
                            {pkg.download_path}
                          </code>
                          {pkg.endpoint ? (
                            <span className="download-list__meta">
                              {pkg.storage} · {pkg.provider ?? 'storage'} ·{' '}
                              {pkg.endpoint} · {pkg.bucket ?? ''}
                              {pkg.prefix ? `/${pkg.prefix}` : ''} ·{' '}
                              {pkg.access_token_type ?? 'presigned_url'}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <p className="form-hint">
                  版本 <code>{downloads.version}</code> · 签名 URL {downloads.expires_in}s 后过期；
                  稳定链接是 <code>/api/downloads/...</code>，每次访问重新签名。
                </p>
              </>
            ) : downloadsLoading ? (
              <p className="loading-line">正在生成下载地址…</p>
            ) : (
              <Empty
                title="还没有可下载的版本"
                hint="该组件还没有分发记录，也没有已同步的包。"
              />
            )}
          </div>
        </section>

        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">历史分发</h2>
                <p className="card__subtitle">
                  最近 50 条账本里属于 {component} 的记录，点行进入该次同步详情。
                </p>
              </div>
            </div>

            {componentRuns.length === 0 ? (
              <Empty title="没有历史记录" hint="这个组件还没有被分发过。" />
            ) : (
              <div className="table-wrap">
                <table className="table table--clickable">
                  <thead>
                    <tr>
                      <th>版本</th>
                      <th>状态</th>
                      <th>开始</th>
                      <th>耗时</th>
                      <th>源 digest</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {componentRuns.map((run) => (
                      <tr
                        key={run.id}
                        tabIndex={0}
                        onClick={() => onOpenSync(run.id)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            onOpenSync(run.id)
                          }
                        }}
                      >
                        <td>
                          <span className="cell-mono">{run.version}</span>
                          <span className="cell-sub">#{run.id}</span>
                        </td>
                        <td>
                          <StateBadge state={run.state} />
                        </td>
                        <td className="cell-nowrap">{formatDateTime(run.started_at)}</td>
                        <td className="cell-nowrap">
                          {formatDuration(run.started_at, run.finished_at)}
                        </td>
                        <td className="cell-mono" title={run.source_digest}>
                          {shortDigest(run.source_digest)}
                        </td>
                        <td className="cell-error">
                          {run.error_code ? <code>{run.error_code}</code> : null}
                          {run.message ? <span title={run.message}>{run.message}</span> : null}
                          {!run.error_code && !run.message ? <span className="muted">—</span> : null}
                        </td>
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
