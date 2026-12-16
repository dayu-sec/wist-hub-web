import { Fragment, useMemo, useState } from 'react'
import {
  ApiError,
  createGroup,
  updateGroupDescription,
  type TargetsResponse,
} from '../api'
import { Empty } from '../components/ui'
import {
  availableSourceGroups,
  sourceGroupKey,
  sourceGroupLabel,
  UNGROUPED_GROUP,
} from '../source'

interface Props {
  topology: TargetsResponse | null
  onChanged?: () => void
  /** 点分组进入组内源列表。 */
  onOpenGroup?: (group: string) => void
}

export function GroupsPage({ topology, onChanged, onOpenGroup }: Props) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [editing, setEditing] = useState<string | null>(null)
  const [editDescription, setEditDescription] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const groups = useMemo(() => {
    const raw = availableSourceGroups(
      topology?.sources ?? [],
      (topology?.groups ?? []).map((group) => group.name),
    )
    // 未分组始终保留入口：没加分组的源都在这个虚拟组里。
    return raw.includes(UNGROUPED_GROUP) ? raw : [...raw, UNGROUPED_GROUP]
  }, [topology])
  const descriptions = useMemo(() => {
    const map = new Map<string, string | null>()
    for (const group of topology?.groups ?? []) map.set(group.name, group.description)
    return map
  }, [topology])
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const source of topology?.sources ?? []) {
      const key = sourceGroupKey(source)
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }, [topology])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const value = name.trim()
    if (!value) {
      setError('请填分组名称')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await createGroup(value, description.trim())
      setName('')
      setDescription('')
      setOpen(false)
      onChanged?.()
    } catch (err) {
      setError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      setSaving(false)
    }
  }

  function startEdit(group: string) {
    setEditing(group)
    setEditDescription(descriptions.get(group) ?? '')
    setEditError(null)
  }

  async function saveEdit(event: React.FormEvent, group: string) {
    event.preventDefault()
    if (editSaving) return
    setEditSaving(true)
    setEditError(null)
    try {
      await updateGroupDescription(group, editDescription.trim())
      setEditing(null)
      onChanged?.()
    } catch (err) {
      setEditError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      setEditSaving(false)
    }
  }

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">订阅</h1>
            <p className="page-summary">
              源的订阅分组。先建立分组，再进入分组管理组内源；空分组也会保留。
            </p>
          </div>
        </div>
      </header>

      <main className="page-main">
        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">源分组</h2>
                <p className="card__subtitle">分组名与说明会出现在源列表与源详情里。</p>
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
                  {open ? '收起' : '新建分组'}
                </button>
              </div>
            </div>

            {open ? (
              <form className="source-form" onSubmit={(event) => void submit(event)}>
                <div className="repo-row">
                  <label className="form-field form-field--grow">
                    <span>分组名称</span>
                    <input
                      className="input"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="例如 dayu-sec"
                      autoFocus
                      spellCheck={false}
                      required
                    />
                  </label>
                  <label className="form-field form-field--grow">
                    <span>说明（可选）</span>
                    <input
                      className="input"
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="这个分组里放什么源"
                      spellCheck={false}
                    />
                  </label>
                  <button className="button button--primary" type="submit" disabled={saving}>
                    {saving ? '创建中…' : '创建分组'}
                  </button>
                  <button
                    className="button button--ghost"
                    type="button"
                    onClick={() => {
                      setName('')
                      setDescription('')
                      setError(null)
                      setOpen(false)
                    }}
                    disabled={saving}
                  >
                    取消
                  </button>
                </div>
                {error ? <p className="inline-error">{error}</p> : null}
              </form>
            ) : null}

            {!topology || groups.length === 0 ? (
              <Empty title="还没有分组" hint="点右上角「新建分组」创建第一个分组。" />
            ) : (
              <div className="table-wrap">
                <table className="table table--clickable">
                  <thead>
                    <tr>
                      <th>分组</th>
                      <th>源数量</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((key) => {
                      const note = descriptions.get(key)
                      const isEditing = editing === key
                      return (
                        <Fragment key={key}>
                          <tr
                            tabIndex={0}
                            onClick={() => onOpenGroup?.(key)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                onOpenGroup?.(key)
                              }
                            }}
                          >
                            <td>
                              <span className="cell-strong">{sourceGroupLabel(key)}</span>
                              {key === UNGROUPED_GROUP ? (
                                <span className="cell-sub">没有归属分组的源会出现在这里</span>
                              ) : note ? (
                                <span className="cell-sub">{note}</span>
                              ) : null}
                            </td>
                            <td>{counts.get(key) ?? 0} 个源</td>
                            <td>
                              <div className="row-actions">
                                {key !== UNGROUPED_GROUP ? (
                                  <button
                                    type="button"
                                    className="icon-button"
                                    title={note ? '编辑说明' : '添加说明'}
                                    aria-label={`${note ? '编辑' : '添加'} ${sourceGroupLabel(key)} 的说明`}
                                    onClick={(event) => {
                                      event.stopPropagation()
                                      if (isEditing) {
                                        setEditing(null)
                                      } else {
                                        startEdit(key)
                                      }
                                    }}
                                    onKeyDown={(event) => event.stopPropagation()}
                                  >
                                    <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                                      <path
                                        d="M10.8 2.6 13.4 5.2 5.6 13H3v-2.6l7.8-7.8Z"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="1.4"
                                        strokeLinejoin="round"
                                      />
                                    </svg>
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                          {isEditing ? (
                            <tr className="table__group-row">
                              <td colSpan={3}>
                                <form
                                  className="source-form group-edit-form"
                                  onSubmit={(event) => void saveEdit(event, key)}
                                >
                                  <div className="repo-row">
                                    <label className="form-field form-field--grow">
                                      <span>分组说明</span>
                                      <input
                                        className="input"
                                        value={editDescription}
                                        onChange={(event) => setEditDescription(event.target.value)}
                                        placeholder="这个分组里放什么源（留空 = 清除说明）"
                                        autoFocus
                                        spellCheck={false}
                                      />
                                    </label>
                                    <button
                                      className="button button--primary button--sm"
                                      type="submit"
                                      disabled={editSaving}
                                    >
                                      {editSaving ? '保存中…' : '保存'}
                                    </button>
                                    <button
                                      className="button button--ghost button--sm"
                                      type="button"
                                      onClick={() => {
                                        setEditing(null)
                                        setEditError(null)
                                      }}
                                      disabled={editSaving}
                                    >
                                      取消
                                    </button>
                                  </div>
                                  {editError ? (
                                    <p className="inline-error">{editError}</p>
                                  ) : null}
                                </form>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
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
