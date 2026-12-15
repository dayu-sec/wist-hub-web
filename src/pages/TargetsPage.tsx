import { useState } from 'react'
import { ApiError, addSource, type AddedSource, type TargetsResponse } from '../api'
import { DeleteSourceDialog } from '../components/DeleteSourceDialog'
import { Badge, Empty } from '../components/ui'

interface Props {
  topology: TargetsResponse | null
  /** 新增源之后让 App 重新拉一次管理面（列表 / 矩阵都会更新）。 */
  onChanged?: () => void
  /** 点行进入源详情。 */
  onOpenSource?: (component: string) => void
}

interface DerivedRepo {
  component: string
  image: string
}

/** 前端只做预览；真正的推导与校验在 ctrl 的 `POST /api/sources`。 */
function deriveRepo(input: string): DerivedRepo | null {
  let path = input.trim()
  if (!path) return null
  for (const prefix of [
    'git@github.com:',
    'https://github.com/',
    'http://github.com/',
    'github.com/',
  ]) {
    if (path.startsWith(prefix)) {
      path = path.slice(prefix.length)
      break
    }
  }
  path = path.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '')
  const [owner, leaf] = path.split('/')
  if (!owner || !leaf) return null
  const repo = leaf.replace(/\.git$/, '')
  if (!repo) return null
  return { component: repo, image: `ghcr.io/${owner}/${repo}` }
}

export function TargetsPage({ topology, onChanged, onOpenSource }: Props) {
  // `#/targets?add=1` 直接展开表单（可分享 / 收藏成「添加源」入口）。
  const [open, setOpen] = useState(() => window.location.hash.includes('add=1'))
  const [repo, setRepo] = useState('')
  const [withImages, setWithImages] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [added, setAdded] = useState<AddedSource | null>(null)
  const [notes, setNotes] = useState<string[]>([])
  const [deleting, setDeleting] = useState<string | null>(null)

  const derived = deriveRepo(repo)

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
      const result = await addSource({ repo: value, images: withImages })
      setAdded(result.source)
      setNotes(result.notes)
      setRepo('')
      setWithImages(true)
      setOpen(false)
      onChanged?.()
    } catch (err) {
      setError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">目标与源</h1>
            <p className="page-summary">
              管理面只回报名字与非敏感字段，<strong>不回声任何凭据</strong>。
              「已配置凭据」只表示配置里填了用户名，不代表这次推送一定成功。
            </p>
          </div>
        </div>
      </header>

      <main className="page-main">
        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">目标云</h2>
                <p className="card__subtitle">
                  来自 <code>[[targets]]</code>。目标仓库名 = <code>namespace/&lt;源仓最后一段&gt;</code>；
                  对象存储是该 target 的子项 <code>[targets.storage]</code>。
                </p>
              </div>
            </div>

            {!topology || topology.targets.length === 0 ? (
              <Empty title="还没有配置目标" hint="在 wist-hub-ctrl.toml 的 [[targets]] 里登记。" />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>名字</th>
                      <th>registry</th>
                      <th>namespace</th>
                      <th>对象存储</th>
                      <th>凭据</th>
                      <th>TLS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topology.targets.map((target) => (
                      <tr key={target.name}>
                        <td>
                          <span className="cell-strong">{target.name}</span>
                        </td>
                        <td className="cell-mono">{target.registry}</td>
                        <td className="cell-mono">{target.namespace || '（沿用源仓）'}</td>
                        <td>
                          {target.storage ? (
                            <>
                              <span className="cell-strong">
                                {target.storage.kind.toUpperCase()} · {target.storage.bucket}
                              </span>
                              <span className="cell-sub cell-mono">
                                {target.storage.endpoint}
                                {target.storage.prefix ? `/${target.storage.prefix}` : ''}
                              </span>
                            </>
                          ) : (
                            <span className="cell-sub">只发镜像</span>
                          )}
                        </td>
                        <td>
                          {target.has_credentials ? (
                            <Badge tone="green">已配置</Badge>
                          ) : (
                            <Badge tone="amber">未配置</Badge>
                          )}
                        </td>
                        <td>
                          {target.insecure ? (
                            <Badge tone="red">跳过校验</Badge>
                          ) : (
                            <Badge tone="gray">默认校验</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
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
                <h2 className="card__title">订阅的源</h2>
                <p className="card__subtitle">
                  只填 GitHub 仓库即可：组件名取仓库名，镜像按 <code>ghcr.io/&lt;owner&gt;/&lt;repo&gt;</code> 推导。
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
                  <button className="button button--primary" type="submit" disabled={saving}>
                    {saving ? '添加中…' : '添加'}
                  </button>
                  <button
                    className="button button--ghost"
                    type="button"
                    onClick={() => {
                      setRepo('')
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

            {!topology || topology.sources.length === 0 ? (
              <Empty title="还没有订阅任何源" hint="在 wist-hub-ctrl.toml 的 [[sources]] 里登记。" />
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
                    {topology.sources.map((source) => (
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
                            <button
                              type="button"
                              className="button button--sm button--danger"
                              onClick={(event) => {
                                event.stopPropagation()
                                setDeleting(source.component)
                              }}
                              onKeyDown={(event) => event.stopPropagation()}
                            >
                              删除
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
      {deleting ? (
        <DeleteSourceDialog
          component={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            onChanged?.()
          }}
        />
      ) : null}
    </div>
  )
}
