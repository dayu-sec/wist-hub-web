import { useMemo, useState } from 'react'
import type { RunSummary, TargetsResponse } from '../api'
import { formatDateTime, formatDuration, shortDigest } from '../format'
import { Empty, StateBadge } from '../components/ui'
import {
  filterSyncRuns,
  sourceGroupLabel,
  syncComponentOptions,
  syncGroupOptions,
} from '../source'

interface Props {
  runs: RunSummary[]
  topology: TargetsResponse | null
  onOpenSync: (id: number) => void
}

const STATES = ['', 'ok', 'running', 'failed', 'skipped'] as const

export function SyncsPage({ runs, topology, onOpenSync }: Props) {
  const [group, setGroup] = useState('')
  const [component, setComponent] = useState('')
  const [state, setState] = useState('')

  const sources = topology?.sources ?? []
  const declaredGroups = useMemo(
    () => (topology?.groups ?? []).map((item) => item.name),
    [topology],
  )
  const runComponents = useMemo(
    () => [...new Set(runs.map((run) => run.component))],
    [runs],
  )
  const groups = useMemo(
    () => syncGroupOptions(sources, declaredGroups, runComponents),
    [sources, declaredGroups, runComponents],
  )
  const components = useMemo(
    () => syncComponentOptions(sources, runComponents, group),
    [sources, runComponents, group],
  )
  const filtered = useMemo(
    () => filterSyncRuns(runs, sources, { group, component, state }),
    [runs, sources, group, component, state],
  )

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">同步记录</h1>
            <p className="page-summary">
              最近 50 次分发（按开始时间倒序）。点一行看逐目标进度与逐层状态；只有读接口，没有「重跑」按钮。
            </p>
          </div>
          <div className="page-actions">
            <select
              className="select"
              value={group}
              onChange={(event) => {
                setGroup(event.target.value)
                setComponent('')
              }}
              aria-label="按分组筛选"
            >
              <option value="">全部分组</option>
              {groups.map((key) => (
                <option key={key} value={key}>
                  {sourceGroupLabel(key)}
                </option>
              ))}
            </select>
            <select
              className="select"
              value={component}
              onChange={(event) => setComponent(event.target.value)}
              aria-label="按组件筛选"
            >
              <option value="">全部组件</option>
              {components.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <select
              className="select"
              value={state}
              onChange={(event) => setState(event.target.value)}
              aria-label="按状态筛选"
            >
              <option value="">全部状态</option>
              {STATES.filter(Boolean).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="page-main">
        <section className="block">
          <div className="card">
            {filtered.length === 0 ? (
              <Empty
                title={runs.length === 0 ? '还没有分发记录' : '没有匹配的记录'}
                hint={
                  runs.length === 0
                    ? '轮询发现新 tag 或手工执行 sync 后，这里会出现记录。'
                    : '换一个分组 / 组件 / 状态筛选试试。'
                }
              />
            ) : (
              <div className="table-wrap">
                <table className="table table--clickable">
                  <thead>
                    <tr>
                      <th>组件</th>
                      <th>版本</th>
                      <th>状态</th>
                      <th>触发者</th>
                      <th>开始</th>
                      <th>耗时</th>
                      <th>源 digest</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((run) => (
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
                          <span className="cell-strong">{run.component}</span>
                          <span className="cell-sub">#{run.id}</span>
                        </td>
                        <td className="cell-mono">{run.version}</td>
                        <td>
                          <StateBadge state={run.state} />
                        </td>
                        <td>{run.actor || '—'}</td>
                        <td className="cell-nowrap">{formatDateTime(run.started_at)}</td>
                        <td className="cell-nowrap">{formatDuration(run.started_at, run.finished_at)}</td>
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
