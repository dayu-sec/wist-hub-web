import { useEffect, useMemo, useState } from 'react'
import {
  ApiError,
  addSource,
  updateSource,
  type AddedSource,
  type TargetsResponse,
} from '../api'
import { Badge, Empty } from '../components/ui'
import {
  availableSourceGroups,
  deriveRepo,
  filterSources,
  sourceGroupLabel,
  sourceGroupKey,
  UNGROUPED_GROUP,
  type ReleaseFilterMode,
} from '../source'

interface Props {
  /** 分组 key：真实分组名，或 `__ungrouped__`（未分组）。 */
  group: string
  topology: TargetsResponse | null
  /** 返回订阅分组列表页。 */
  onBack?: () => void
  /** 新增 / 修改源之后让 App 重新拉一次管理面。 */
  onChanged?: () => void
  /** 点行进入源详情。 */
  onOpenSource?: (component: string) => void
}

export function SourcesPage({
  group,
  topology,
  onBack,
  onChanged,
  onOpenSource,
}: Props) {
  // `#/sources?group=x&add=1` 直接展开表单（分组页「添加源」入口）。
  const [open, setOpen] = useState(() => window.location.hash.includes('add=1'))
  const [repo, setRepo] = useState('')
  const [addGroup, setAddGroup] = useState(() =>
    group === UNGROUPED_GROUP ? '' : group,
  )
  const [withImages, setWithImages] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [added, setAdded] = useState<AddedSource | null>(null)
  const [notes, setNotes] = useState<string[]>([])
  const [filter, setFilter] = useState('')
  const [releaseMode, setReleaseMode] = useState<ReleaseFilterMode>('')
  const [assigning, setAssigning] = useState<string | null>(null)
  const [assignError, setAssignError] = useState<string | null>(null)

  const groupLabel = sourceGroupLabel(group)
  const derived = deriveRepo(repo)
  const selectableGroups = useMemo(
    () =>
      availableSourceGroups(
        topology?.sources ?? [],
        (topology?.groups ?? []).map((group) => group.name),
      ).filter((key) => key !== UNGROUPED_GROUP),
    [topology],
  )
  const filteredSources = useMemo(
    () => filterSources(topology?.sources ?? [], filter, releaseMode, group),
    [topology, filter, releaseMode, group],
  )
  const groupSourceCount = useMemo(
    () =>
      (topology?.sources ?? []).filter((source) => sourceGroupKey(source) === group)
        .length,
    [topology, group],
  )

  useEffect(() => {
    // 切换分组时重置添加表单里的默认归属组。
    setAddGroup(group === UNGROUPED_GROUP ? '' : group)
    const hash = window.location.hash
    if (hash.includes('add=1')) setOpen(true)
  }, [group])

  useEffect(() => {
    function syncFromHash() {
      const hash = window.location.hash
      if (!hash.includes('add=1')) return
      setOpen(true)
    }
    window.addEventListener('hashchange', syncFromHash)
    return () => window.removeEventListener('hashchange', syncFromHash)
  }, [])

  async function assignGroup(component: string, nextGroup: string) {
    setAssigning(component)
    setAssignError(null)
    try {
      await updateSource(component, { group: nextGroup })
      onChanged?.()
    } catch (err) {
      setAssignError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      setAssigning(null)
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const value = repo.trim()
    if (!value) {
      setError('请填 GitHub 仓库')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const result = await addSource({
        repo: value,
        group: addGroup.trim() || undefined,
        images: withImages,
      })
      setAdded(result.source)
      setNotes(result.notes)
      setRepo('')
      setAddGroup(group === UNGROUPED_GROUP ? '' : group)
      setWithImages(true)
      setOpen(false)
      onChanged?.()
    } catch (err) {
      setError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      setSaving(false)
    }
  }

  const hasFilter = filter.trim() !== '' || releaseMode !== ''

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">{groupLabel}</h1>
            <p className="page-summary">
              组内源列表（共 {groupSourceCount} 个源）。管理面只回报名字与非敏感字段，
              <strong>不回声任何凭据</strong>。
            </p>
          </div>
          <div className="page-actions">
            <button type="button" className="button button--ghost" onClick={onBack}>
              返回分组列表
            </button>
            <input
              className="input source-filter"
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="搜索组件 / 仓库 / 镜像"
              aria-label="筛选源"
              spellCheck={false}
            />
            <select
              className="select"
              value={releaseMode}
              onChange={(event) => setReleaseMode(event.target.value as ReleaseFilterMode)}
              aria-label="按 Release 包同步方式筛选"
            >
              <option value="">全部源</option>
              <option value="auto">自动同步</option>
              <option value="manual">仅手动</option>
            </select>
          </div>
        </div>
      </header>

      <main className="page-main">
        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">组内源</h2>
                <p className="card__subtitle">
                  只填 GitHub 仓库即可：组件名取仓库名，镜像按{' '}
                  <code>ghcr.io/&lt;owner&gt;/&lt;repo&gt;</code> 推导。
                </p>
              </div>
              <div className="card__aside">
                <button
                  type="button"
                  className="button button--primary button--sm"
                  onClick={() => {
                    setOpen((value) => !value)
                    setError(null)
                  }}
                >
                  {open ? '收起' : '添加源'}
                </button>
              </div>
            </div>

            {open ? (
              <form className="source-form" onSubmit={submit}>
                <div className="repo-row">
                  <label className="form-field form-field--grow">
                    <span>GitHub 仓库</span>
                    <input
                      className="input"
                      value={repo}
                      onChange={(event) => setRepo(event.target.value)}
                      placeholder="https://github.com/dayu-sec/wist-field-api"
                      autoFocus
                      spellCheck={false}
                      required
                    />
                  </label>
                  <label className="form-field form-field--group">
                    <span>分组</span>
                    <select
                      className="select"
                      value={addGroup}
                      onChange={(event) => setAddGroup(event.target.value)}
                      aria-label="源分组"
                    >
                      <option value="">未分组</option>
                      {selectableGroups.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="button button--primary" type="submit" disabled={saving}>
                    {saving ? '添加中…' : '添加'}
                  </button>
                  <button
                    className="button button--ghost"
                    type="button"
                    onClick={() => {
                      setRepo('')
                      setAddGroup(group === UNGROUPED_GROUP ? '' : group)
                      setError(null)
                      setOpen(false)
                    }}
                    disabled={saving}
                  >
                    取消
                  </button>
                </div>

                {derived ? (
                  <div className="repo-preview">
                    <span>
                      组件 <code>{derived.component}</code>
                    </span>
                    <span>
                      镜像 {withImages ? <code>{derived.image}</code> : <code>无镜像</code>}
                    </span>
                    <span>
                      Release 包 <code>自动</code>
                    </span>
                  </div>
                ) : (
                  <p className="form-hint">
                    支持 <code>owner/repo</code>、<code>https://github.com/owner/repo</code> 或
                    <code>git@github.com:owner/repo.git</code>。
                  </p>
                )}
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={withImages}
                    onChange={(event) => setWithImages(event.target.checked)}
                  />
                  <span>包含容器镜像（取消勾选 = 仅 Release 包）</span>
                </label>
                <p className="form-hint">
                  Release 包在 ctrl 配了 <code>[github] token</code> 与 target 下的
                  <code>[targets.storage]</code> 时自动开启，否则只同步镜像。私有源凭据请在
                  <code>&lt;配置名&gt;.d/&lt;component&gt;.toml</code> 里补。
                </p>
                {error ? <p className="inline-error">{error}</p> : null}
              </form>
            ) : null}

            {added ? (
              <p className="note">
                <strong>已添加 {added.component}</strong>：镜像 <code>{added.image}</code>；
                Release 包 {added.releases ? '已开启' : '未开启'}。
                {notes.length > 0 ? ` ${notes.join('；')}` : ''}
              </p>
            ) : null}

            {assignError ? <p className="inline-error">{assignError}</p> : null}

            {!topology ? (
              <Empty title="正在读取源配置…" />
            ) : filteredSources.length === 0 ? (
              <Empty
                title={hasFilter ? '没有匹配的源' : '该分组还没有源'}
                hint={
                  hasFilter
                    ? '换一个关键词或筛选条件试试。'
                    : '点右上角「添加源」把源放进这个分组。'
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table table--clickable">
                  <thead>
                    <tr>
                      <th>组件</th>
                      <th>镜像</th>
                      <th>Release 包</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSources.map((source) => (
                      <tr
                        key={source.component}
                        tabIndex={0}
                        onClick={() => onOpenSource?.(source.component)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault()
                            onOpenSource?.(source.component)
                          }
                        }}
                      >
                        <td>
                          <span className="cell-strong">{source.component}</span>
                          <span className="cell-sub cell-mono">
                            {source.registry}/{source.repository}
                          </span>
                        </td>
                        <td className="cell-mono">
                          {source.images ? (
                            source.image
                          ) : (
                            <span className="muted">无镜像</span>
                          )}
                        </td>
                        <td>
                          {source.releases ? (
                            <Badge tone="green">自动同步</Badge>
                          ) : (
                            <Badge tone="gray">仅手动</Badge>
                          )}
                        </td>
                        <td>
                          <div className="row-actions">
                            <select
                              className="select select--sm"
                              value={source.group ?? ''}
                              disabled={assigning === source.component}
                              onChange={(event) =>
                                void assignGroup(source.component, event.target.value)
                              }
                              onClick={(event) => event.stopPropagation()}
                              onKeyDown={(event) => event.stopPropagation()}
                              aria-label={`设置 ${source.component} 的分组`}
                              title="归属组"
                            >
                              <option value="">未分组</option>
                              {selectableGroups.map((name) => (
                                <option key={name} value={name}>
                                  {name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="button button--sm button--ghost"
                              onClick={(event) => {
                                event.stopPropagation()
                                onOpenSource?.(source.component)
                              }}
                              onKeyDown={(event) => event.stopPropagation()}
                            >
                              详情
                            </button>
                          </div>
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
