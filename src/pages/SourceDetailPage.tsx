import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ApiError,
  getComponentDownloads,
  getSourceArtifacts,
  getSync,
  getSyncJob,
  syncPackages,
  triggerSync,
  updateSource,
  type ComponentDownloads,
  type ManualSyncResult,
  type PackageSyncResult,
  type RunSummary,
  type SourceArtifacts,
  type SyncDetail,
  type TargetsResponse,
} from '../api'
import {
  absoluteUrl,
  formatBytes,
  formatDateTime,
  formatDuration,
  percent,
  shortDigest,
  stateLabel,
} from '../format'
import { CopyButton } from '../components/CopyButton'
import { DeleteSourceDialog } from '../components/DeleteSourceDialog'
import { waitForSyncJob } from '../sync'
import { Badge, Empty, StateBadge } from '../components/ui'
import {
  buildDownloadGroups,
  nextEditComponent,
  repoLeaf,
  SOURCE_TAB_KEY,
} from '../source'

interface Props {
  component: string
  topology: TargetsResponse | null
  runs: RunSummary[]
  onOpenSync: (id: number) => void
  onBack: () => void
  onRenamed?: (component: string) => void
  onChanged?: () => void
}


export function SourceDetailPage({
  component,
  topology,
  runs,
  onOpenSync,
  onBack,
  onRenamed,
  onChanged,
}: Props) {
  const source = topology?.sources.find((item) => item.component === component) ?? null
  const componentRuns = runs.filter((run) => run.component === component)
  const latest = componentRuns[0] ?? null
  const latestIsPackage = latest?.source_ref?.startsWith('github:') ?? false

  const [detail, setDetail] = useState<SyncDetail | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)

  const [artifacts, setArtifacts] = useState<SourceArtifacts | null>(null)
  const [artifactsError, setArtifactsError] = useState<string | null>(null)
  const [artifactsLoading, setArtifactsLoading] = useState(false)

  const [downloads, setDownloads] = useState<ComponentDownloads | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [downloadsLoading, setDownloadsLoading] = useState(false)
  const [downloadsAttempted, setDownloadsAttempted] = useState(false)
  const [activeDownloadTarget, setActiveDownloadTarget] = useState<string | null>(null)
  const [syncAction, setSyncAction] = useState<'image' | 'package' | null>(null)
  const [syncMessage, setSyncMessage] = useState<{
    scope: 'image' | 'package'
    tone: 'ok' | 'error'
    text: string
  } | null>(null)
  const [editing, setEditing] = useState(false)
  const [editComponent, setEditComponent] = useState('')
  const [editGroup, setEditGroup] = useState('')
  const [editRepository, setEditRepository] = useState('')
  const [editRegistry, setEditRegistry] = useState('')
  const [editImages, setEditImages] = useState(true)
  const [editReleases, setEditReleases] = useState(false)
  const [editUsername, setEditUsername] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [editStorage, setEditStorage] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  // 后台任务轮询跨组件切换时，避免旧页面的结果写回新组件。
  const componentRef = useRef(component)
  componentRef.current = component

  const loadArtifacts = useCallback(async () => {
    setArtifactsLoading(true)
    try {
      const value = await getSourceArtifacts(component)
      if (componentRef.current !== component) return
      setArtifacts(value)
      setArtifactsError(null)
    } catch (err) {
      if (componentRef.current !== component) return
      setArtifacts(null)
      setArtifactsError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      if (componentRef.current === component) setArtifactsLoading(false)
    }
  }, [component])

  const loadDownloads = useCallback(async () => {
    setDownloadsAttempted(true)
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
    // 切换组件时清空上一条详情，并自动加载最新镜像 tag / Release 与下载地址。
    setArtifacts(null)
    setArtifactsError(null)
    setArtifactsLoading(false)
    setDownloads(null)
    setDownloadError(null)
    setDownloadsAttempted(false)
    setActiveDownloadTarget(null)
    setSyncMessage(null)
    setSyncAction(null)
    setEditing(false)
    setEditError(null)
    setDeleting(false)
    void loadArtifacts()
    void loadDownloads()
  }, [component, loadArtifacts, loadDownloads])

  const latestImageTag = artifacts?.image.tags[0] ?? null
  const latestReleaseTag = artifacts?.releases[0]?.tag_name ?? null

  // 可编辑分组：显式声明的分组；当前源上已有的历史分组也跟着列出。
  const sourceGroupOptions = useMemo(() => {
    const names = new Set((topology?.groups ?? []).map((group) => group.name))
    if (source?.group) names.add(source.group)
    return [...names].sort((left, right) => left.localeCompare(right))
  }, [topology, source])
  const sourceGroupInfo =
    source?.group
      ? (topology?.groups ?? []).find((group) => group.name === source.group) ?? null
      : null

  function startEdit() {
    if (!source) return
    // 组件名约定取仓库最后一段；历史数据不一致时默认按仓库名修正（可手动改回）。
    setEditComponent(repoLeaf(source.repository) ?? source.component)
    setEditGroup(source.group ?? '')
    setEditRepository(source.repository)
    setEditRegistry(source.registry)
    setEditImages(source.images)
    setEditReleases(source.releases)
    setEditUsername('')
    setEditPassword('')
    setEditStorage(source.storage?.join(', ') ?? '')
    setEditError(null)
    setEditing(true)
  }

  function handleEditRepositoryChange(value: string) {
    const next = nextEditComponent(
      editComponent,
      editRepository,
      value,
      source?.component,
    )
    setEditRepository(value)
    if (next) setEditComponent(next)
  }

  async function handleSaveSource(event: React.FormEvent) {
    event.preventDefault()
    if (editSaving) return
    setEditSaving(true)
    setEditError(null)
    try {
      const result = await updateSource(component, {
        component: editComponent.trim(),
        group: editGroup.trim(),
        repository: editRepository.trim(),
        registry: editRegistry.trim(),
        images: editImages,
        releases: editReleases,
        username: editUsername.trim(),
        password: editPassword.trim(),
        storage: editStorage
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean),
      })
      setEditing(false)
      setEditUsername('')
      setEditPassword('')
      if (result.source.component !== component) {
        onRenamed?.(result.source.component)
      } else {
        await Promise.all([loadArtifacts(), loadDownloads()])
        onChanged?.()
      }
    } catch (err) {
      setEditError(
        err instanceof ApiError ? `${err.message}（${err.code}）` : String(err),
      )
    } finally {
      setEditSaving(false)
    }
  }

  async function handleSyncImage() {
    if (!latestImageTag || syncAction) return
    setSyncAction('image')
    setSyncMessage({
      scope: 'image',
      tone: 'ok',
      text: `镜像 ${latestImageTag} 已在后台同步，等待完成…`,
    })
    try {
      const started = await triggerSync({ component, tag: latestImageTag })
      const job = await waitForSyncJob(started, {
        poll: (id) => getSyncJob<ManualSyncResult>(id),
        isCurrent: () => componentRef.current === component,
      })
      if (componentRef.current !== component) return
      if (job.state === 'failed') {
        setSyncMessage({
          scope: 'image',
          tone: 'error',
          text: `镜像同步失败：${job.error ?? '后台任务失败'}`,
        })
      } else if (job.result) {
        const report = job.result
        const failed = report.targets.filter((target) => target.state === 'failed').length
        const detail = report.targets
          .map(
            (target) =>
              `${target.target}: ${stateLabel(target.state)}${target.note ? `（${target.note}）` : ''}`,
          )
          .join('，')
        const runRef = job.run_id ?? report.run_id
        setSyncMessage({
          scope: 'image',
          tone: failed > 0 ? 'error' : 'ok',
          text: `镜像 ${latestImageTag} 同步完成${detail ? `（${detail}）` : ''}${runRef ? ` · run #${runRef}` : ''}`,
        })
      } else {
        setSyncMessage({
          scope: 'image',
          tone: 'error',
          text: `镜像同步失败：后台任务没有返回结果`,
        })
      }
      await loadDownloads()
      onChanged?.()
    } catch (err) {
      if (componentRef.current !== component) return
      setSyncMessage({
        scope: 'image',
        tone: 'error',
        text: err instanceof ApiError ? `镜像同步失败：${err.message}（${err.code}）` : `镜像同步失败：${String(err)}`,
      })
    } finally {
      if (componentRef.current === component) setSyncAction(null)
    }
  }

  async function handleSyncPackages() {
    if (!latestReleaseTag || syncAction) return
    setSyncAction('package')
    setSyncMessage({
      scope: 'package',
      tone: 'ok',
      text: `Release ${latestReleaseTag} 已在后台同步，等待完成…`,
    })
    try {
      const started = await syncPackages(component, latestReleaseTag)
      const job = await waitForSyncJob(started, {
        poll: (id) => getSyncJob<PackageSyncResult>(id),
        isCurrent: () => componentRef.current === component,
      })
      if (componentRef.current !== component) return
      if (job.state === 'failed') {
        setSyncMessage({
          scope: 'package',
          tone: 'error',
          text: `Release 同步失败：${job.error ?? '后台任务失败'}`,
        })
      } else if (job.result) {
        const report = job.result
        const runRef = job.run_id ?? report.run_id
        setSyncMessage({
          scope: 'package',
          tone: report.failed > 0 ? 'error' : 'ok',
          text: `Release ${latestReleaseTag} 同步完成：上传 ${report.uploaded}、跳过 ${report.skipped}、失败 ${report.failed}${runRef ? ` · run #${runRef}` : ''}`,
        })
      } else {
        setSyncMessage({
          scope: 'package',
          tone: 'error',
          text: `Release 同步失败：后台任务没有返回结果`,
        })
      }
      await loadDownloads()
      onChanged?.()
    } catch (err) {
      if (componentRef.current !== component) return
      setSyncMessage({
        scope: 'package',
        tone: 'error',
        text: err instanceof ApiError ? `Release 同步失败：${err.message}（${err.code}）` : `Release 同步失败：${String(err)}`,
      })
    } finally {
      if (componentRef.current === component) setSyncAction(null)
    }
  }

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

  const downloadGroups = downloads
    ? buildDownloadGroups(
        downloads,
        topology?.targets.map((target) => target.name) ?? [],
      )
    : []
  const activeDownloadGroup =
    downloadGroups.find((group) => group.key === activeDownloadTarget) ??
    downloadGroups[0] ??
    null

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">{component}</h1>
            <p className="page-summary">
              {source ? (
                source.images ? (
                  <>
                    镜像 <code>{source.image}</code> · 仓库 <code>{source.repository}</code>
                  </>
                ) : (
                  <>
                    无镜像 · 仅 Release 包 · 仓库 <code>{source.repository}</code>
                  </>
                )
              ) : (
                '正在读取源配置…'
              )}
            </p>
          </div>
          <div className="page-actions">
            <button type="button" className="button button--ghost" onClick={onBack}>
              返回分组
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
                hint="它可能已被移除，或者管理面还没刷新。返回分组重新看一次。"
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
                      可通过「编辑」修改；变更写入 <code>&lt;配置名&gt;.d/</code> 覆盖层。
                    </p>
                  </div>
                  {!editing ? (
                    <div className="card__aside">
                      <button
                        type="button"
                        className="button button--sm button--ghost"
                        onClick={startEdit}
                      >
                        编辑
                      </button>
                    </div>
                  ) : null}
                </div>
                {editing ? (
                  <form className="source-form" onSubmit={(event) => void handleSaveSource(event)}>
                    <label className="form-field">
                      <span>组件名（默认取仓库名最后一段，可手动修改）</span>
                      <input
                        className="input"
                        value={editComponent}
                        onChange={(event) => setEditComponent(event.target.value)}
                        spellCheck={false}
                        required
                      />
                    </label>
                    <label className="form-field">
                      <span>分组（选择已有分组；未分组 = 不归组）</span>
                      <select
                        className="select"
                        value={editGroup}
                        onChange={(event) => setEditGroup(event.target.value)}
                      >
                        <option value="">未分组</option>
                        {sourceGroupOptions.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="form-field">
                      <span>GitHub 仓库（owner/repo）</span>
                      <input
                        className="input"
                        value={editRepository}
                        onChange={(event) => handleEditRepositoryChange(event.target.value)}
                        spellCheck={false}
                        required
                      />
                    </label>
                    <label className="form-field">
                      <span>镜像 registry</span>
                      <input
                        className="input"
                        value={editRegistry}
                        onChange={(event) => setEditRegistry(event.target.value)}
                        placeholder="ghcr.io"
                        disabled={!editImages}
                        spellCheck={false}
                      />
                    </label>
                    <div className="check-list">
                      <label className="check-row">
                        <input
                          type="checkbox"
                          checked={editImages}
                          onChange={(event) => setEditImages(event.target.checked)}
                        />
                        <span>包含容器镜像（取消勾选 = 仅 Release 包）</span>
                      </label>
                      <label className="check-row">
                        <input
                          type="checkbox"
                          checked={editReleases}
                          onChange={(event) => setEditReleases(event.target.checked)}
                        />
                        <span>自动同步 Release 包</span>
                      </label>
                    </div>
                    <label className="form-field">
                      <span>镜像用户名（留空 = 保持不变）</span>
                      <input
                        className="input"
                        value={editUsername}
                        onChange={(event) => setEditUsername(event.target.value)}
                        autoComplete="off"
                      />
                    </label>
                    <label className="form-field">
                      <span>镜像密码（留空 = 保持不变）</span>
                      <input
                        className="input"
                        type="password"
                        value={editPassword}
                        onChange={(event) => setEditPassword(event.target.value)}
                        autoComplete="new-password"
                      />
                    </label>
                    <label className="form-field">
                      <span>存储（逗号分隔；留空 = 全部 target 存储）</span>
                      <input
                        className="input"
                        value={editStorage}
                        onChange={(event) => setEditStorage(event.target.value)}
                        placeholder="txc-cn"
                        spellCheck={false}
                      />
                    </label>
                    {editError ? <p className="inline-error">{editError}</p> : null}
                    <div className="form-actions">
                      <button
                        type="submit"
                        className="button button--primary button--sm"
                        disabled={editSaving}
                      >
                        {editSaving ? '保存中…' : '保存'}
                      </button>
                      <button
                        type="button"
                        className="button button--ghost button--sm"
                        onClick={() => setEditing(false)}
                        disabled={editSaving}
                      >
                        取消
                      </button>
                    </div>
                  </form>
                ) : (
                  <dl className="kv">
                    <div className="kv__row">
                      <dt>组件</dt>
                      <dd>{source.component}</dd>
                    </div>
                    <div className="kv__row">
                      <dt>分组</dt>
                      <dd>
                        {source.group ? source.group : <span className="muted">未分组</span>}
                        {sourceGroupInfo?.description ? (
                          <span className="cell-sub">{sourceGroupInfo.description}</span>
                        ) : null}
                      </dd>
                    </div>
                    <div className="kv__row">
                      <dt>仓库</dt>
                      <dd className="cell-mono">{source.repository}</dd>
                    </div>
                    <div className="kv__row">
                      <dt>镜像</dt>
                      <dd>
                        {source.images ? (
                          <span className="cell-mono">{source.image}</span>
                        ) : (
                          <Badge tone="gray">无镜像 · 仅 Release 包</Badge>
                        )}
                      </dd>
                    </div>
                    {source.images ? (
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
                    ) : null}
                    <div className="kv__row">
                      <dt>Release 包</dt>
                      <dd>
                        {source.releases ? (
                          <Badge tone="green">自动同步</Badge>
                        ) : (
                          <Badge tone="gray">仅手动</Badge>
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
                  </dl>
                )}
              </div>

              <div className="card">
                <div className="card__header">
                  <div>
                    <h2 className="card__title">最近一次分发</h2>
                    <p className="card__subtitle">
                      {latest
                        ? `${latestIsPackage ? 'Release 包同步' : '镜像分发'} · run #${latest.id} · ${formatDateTime(latest.started_at)}`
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
                        <dt>{latestIsPackage ? 'Release 摘要' : '源 digest'}</dt>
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
                              <th>{latestIsPackage ? '资产' : '层'}</th>
                              <th>大小</th>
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
                                      ) : target.state === 'skipped' ? (
                                        <Badge tone="amber">保留原 digest</Badge>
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
                                  <td className="cell-nowrap">
                                    {target.bytes_done >= target.bytes_total ? (
                                      <span className="cell-mono">
                                        {formatBytes(target.bytes_total)}
                                      </span>
                                    ) : (
                                      <>
                                        <span className="cell-mono">
                                          {formatBytes(target.bytes_done)} /{' '}
                                          {formatBytes(target.bytes_total)}
                                        </span>
                                        <span className="cell-sub">
                                          {percent(target.bytes_done, target.bytes_total)}%
                                        </span>
                                      </>
                                    )}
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
                    hint="ctrl 轮询发现新版本，或点击「手动同步」后，这里会出现版本与分发进度。"
                  />
                )}
              </div>
            </div>
          </section>
        ) : null}

        <section className="block">
          <div className="grid grid--stretch">
            {source?.images ? (
              <div className="card">
                <div className="card__header">
                  <div>
                    <h2 className="card__title">镜像 tag</h2>
                    <p className="card__subtitle">
                      探测 <code>{source.image}</code> 的 tags/list（分 alpha / beta / stable 通道，最多展示 3 个版本）。
                    </p>
                  </div>
                  <div className="card__aside">
                    <button
                      type="button"
                      className="button button--sm button--primary"
                      onClick={() => void handleSyncImage()}
                      disabled={!latestImageTag || syncAction !== null}
                      title={latestImageTag ? `同步镜像 ${latestImageTag}` : '没有可同步的镜像 tag'}
                    >
                      {syncAction === 'image' ? '同步中…' : '手动同步'}
                    </button>
                    <button
                      type="button"
                      className="button button--sm button--ghost"
                      onClick={() => void loadArtifacts()}
                      disabled={artifactsLoading}
                    >
                      {artifactsLoading ? '探测中…' : '探测'}
                    </button>
                  </div>
                </div>

                {artifactsLoading ? (
                  <p className="loading-line">正在探测镜像 tag…</p>
                ) : artifacts?.image.error ? (
                  !source.has_credentials && /403|404|DENIED/i.test(artifacts.image.error) ? (
                    <Empty
                      title="没有可探测的镜像"
                      hint="该项目可能只提供 Release 制品包；如果是私有镜像，需要先在源上配置镜像凭据。"
                    />
                  ) : (
                    <p className="inline-error">探测镜像 tag 失败：{artifacts.image.error}</p>
                  )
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
                  <Empty
                    title="尚未读取镜像 tag"
                    hint="打开页面会自动读取 registry 的 tags/list；也可以点「探测」重新读取。"
                  />
                )}
                {syncMessage?.scope === 'image' ? (
                  <p className={syncMessage.tone === 'error' ? 'inline-error' : 'note'}>
                    {syncMessage.text}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="card">
              <div className="card__header">
                <div>
                  <h2 className="card__title">Release 包</h2>
                  <p className="card__subtitle">
                    {source?.releases
                      ? 'GitHub Releases 的资产（分 alpha / beta / stable 通道，最多展示 3 个版本）；可点「手动同步」上传最新版本。'
                      : '当前源未开启自动 Release 同步；可点「手动同步」上传最新版本到对象存储。'}
                  </p>
                </div>
                <div className="card__aside">
                  <button
                    type="button"
                    className="button button--sm button--primary"
                    onClick={() => void handleSyncPackages()}
                    disabled={!latestReleaseTag || syncAction !== null}
                    title={latestReleaseTag ? `同步 Release ${latestReleaseTag}` : '没有可同步的 Release'}
                  >
                    {syncAction === 'package' ? '同步中…' : '手动同步'}
                  </button>
                  <button
                    type="button"
                    className="button button--sm button--ghost"
                    onClick={() => void loadArtifacts()}
                    disabled={artifactsLoading}
                  >
                    {artifactsLoading ? '探测中…' : '探测'}
                  </button>
                </div>
              </div>

              {artifactsLoading ? (
                <p className="loading-line">正在探测 Release…</p>
              ) : artifacts?.release_error ? (
                <p className="inline-error">探测 Release 失败：{artifacts.release_error}</p>
              ) : artifacts ? (
                artifacts.releases.length === 0 ? (
                  <Empty
                    title="没有发现 Release 制品包"
                    hint="该项目可能只提供镜像，或者 Release 还没有发布。"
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
                <Empty
                  title="尚未读取 Release"
                  hint="打开页面会自动读取 GitHub Releases / assets；也可以点「探测」重新读取。"
                />
              )}
              {syncMessage?.scope === 'package' ? (
                <p className={syncMessage.tone === 'error' ? 'inline-error' : 'note'}>
                  {syncMessage.text}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">下载地址</h2>
                <p className="card__subtitle">
                  {source?.images
                    ? '按 target 分 tab 展示镜像引用与 Release 包签名 URL；签名 URL 默认 300s 后过期，稳定链接每次重新签名。'
                    : '按 target 分 tab 展示 Release 包签名 URL；签名 URL 默认 300s 后过期，稳定链接每次重新签名。'}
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
                {downloadGroups.length === 0 ? (
                  <Empty
                    title="当前版本没有可下载地址"
                    hint="该版本还没有可用的镜像地址或已同步的 Release 包。"
                  />
                ) : (
                  <>
                    <div className="download-tabs" role="tablist" aria-label="下载目标">
                      {downloadGroups.map((group) => (
                        <button
                          key={group.key}
                          type="button"
                          role="tab"
                          aria-selected={group.key === activeDownloadGroup?.key}
                          className={`download-tab${
                            group.key === activeDownloadGroup?.key ? ' download-tab--active' : ''
                          }`}
                          onClick={() => setActiveDownloadTarget(group.key)}
                        >
                          {group.label}
                        </button>
                      ))}
                    </div>

                    {activeDownloadGroup ? (
                      <div role="tabpanel">
                        {activeDownloadGroup.images.length > 0 ? (
                          <div className="download-block">
                            <h3 className="download-block__title">镜像</h3>
                            <ul className="download-list">
                              {activeDownloadGroup.images.map((image) => (
                                <li key={`${image.target}:${image.reference}`}>
                                  <code className="download-list__value">{image.reference}</code>
                                  <CopyButton
                                    value={image.reference}
                                    label="复制"
                                    title={`复制镜像引用：${image.reference}`}
                                  />
                                  {image.state && image.state !== 'source' ? (
                                    <StateBadge state={image.state} />
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {activeDownloadGroup.key !== SOURCE_TAB_KEY ? (
                          <div className="download-block">
                            <h3 className="download-block__title">Release 包</h3>
                            {activeDownloadGroup.packages.length === 0 ? (
                              <p className="muted">
                                {source?.releases
                                  ? '该 target 还没有已同步到对象存储的包（完成一轮 Release 同步后出现）。'
                                  : '该目标还没有已同步的包；可在上方手动同步 Release 包。'}
                              </p>
                            ) : (
                              <ul className="download-list">
                                {activeDownloadGroup.packages.map((pkg) => (
                                  <li key={`${pkg.storage}:${pkg.key}`}>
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
                                      <span className="inline-error">
                                        {pkg.error ?? '无法签名'}
                                      </span>
                                    )}
                                    <CopyButton
                                      value={absoluteUrl(pkg.download_path)}
                                      label="复制链接"
                                      title={`复制稳定下载链接：${absoluteUrl(pkg.download_path)}`}
                                    />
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
                        ) : null}
                      </div>
                    ) : null}
                  </>
                )}

                <p className="form-hint">
                  版本 <code>{downloads.version}</code> · 签名 URL {downloads.expires_in}s 后过期；
                  稳定链接是 <code>/api/downloads/...</code>，每次访问重新签名。
                </p>
              </>
            ) : downloadsLoading ? (
              <p className="loading-line">正在生成下载地址…</p>
            ) : !downloadsAttempted ? (
              <Empty
                title="尚未加载下载地址"
                hint="点击「刷新」加载当前版本的可下载地址（不会自动刷新）。"
              />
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

        {source ? (
          <section className="block">
            <div className="card card--danger">
              <div className="card__header">
                <div>
                  <h2 className="card__title">危险区</h2>
                  <p className="card__subtitle">
                    删除源只会移除订阅配置（写入 tombstone，重启后不会复活）；已分发到目标的镜像、
                    Release 包与历史账本都会保留。
                  </p>
                </div>
              </div>
              <div className="danger-row">
                <p className="danger-row__copy">
                  删除后该源不再参与轮询与分发，操作不可撤销。
                </p>
                <button
                  type="button"
                  className="button button--danger button--sm"
                  onClick={() => setDeleting(true)}
                >
                  删除源
                </button>
              </div>
            </div>
          </section>
        ) : null}
      </main>
      {deleting && source ? (
        <DeleteSourceDialog
          component={component}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            setDeleting(false)
            onBack()
            onChanged?.()
          }}
        />
      ) : null}
    </div>
  )
}
