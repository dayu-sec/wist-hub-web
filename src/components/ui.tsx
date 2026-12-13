import type { ReactNode } from 'react'
import { percent, stateLabel, stateTone, type Tone } from '../format'

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>
}

export function StateBadge({ state }: { state: string | null | undefined }) {
  return <Badge tone={stateTone(state)}>{stateLabel(state)}</Badge>
}

/** 层 / 字节进度条。`total = 0` 时显示「—」，不给一个假的 0%。 */
export function Progress({
  done,
  total,
  label,
  showCounts = true,
}: {
  done: number
  total: number
  label?: string
  /** 字节这类已有格式化文案时关掉原始计数，避免 `20800000/31200000` 重复一遍。 */
  showCounts?: boolean
}) {
  if (!total) {
    return <span className="muted">—</span>
  }
  const value = percent(done, total)
  return (
    <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress__track">
        <div className="progress__bar" style={{ width: `${value}%` }} />
      </div>
      {showCounts ? (
        <span className="progress__label">
          {done}/{total}
          {label ? ` ${label}` : ''}
        </span>
      ) : null}
    </div>
  )
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="empty">
      <p className="empty__title">{title}</p>
      {hint ? <p className="empty__hint">{hint}</p> : null}
    </div>
  )
}

export function Loading({ label = '加载中…' }: { label?: string }) {
  return <p className="loading-line">{label}</p>
}

export function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string
  value: ReactNode
  hint?: ReactNode
  tone?: 'ok' | 'warn' | 'crit'
}) {
  return (
    <div className={`stat-card${tone ? ` stat-card--${tone}` : ''}`}>
      <span className="stat-card__label">{label}</span>
      <span className="stat-card__value">{value}</span>
      {hint ? <span className="stat-card__hint">{hint}</span> : null}
    </div>
  )
}

/** 组件 × 云的一个格子：状态 + digest 是否一致。 */
export function MatrixCell({
  state,
  sourceDigest,
  targetDigest,
}: {
  state: string | null | undefined
  sourceDigest?: string | null
  targetDigest?: string | null
}) {
  if (!state) {
    return <span className="matrix-cell matrix-cell--none">未分发</span>
  }
  const tone = stateTone(state)
  const same = sourceDigest && targetDigest ? sourceDigest === targetDigest : null
  return (
    <span className={`matrix-cell matrix-cell--${tone}`}>
      <span className="matrix-cell__dot" aria-hidden="true" />
      {stateLabel(state)}
      {same === true ? <span className="matrix-cell__note">digest 一致</span> : null}
      {same === false ? <span className="matrix-cell__note matrix-cell__note--bad">digest 不一致</span> : null}
    </span>
  )
}
