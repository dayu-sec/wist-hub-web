/** 字节数 → 可读大小。 */
export function formatBytes(size: number | null | undefined): string {
  if (size === null || size === undefined || !Number.isFinite(size)) return '—'
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KiB`
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MiB`
  return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GiB`
}

/** 绝对时刻（本地时区，24h）。 */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date)
}

/** 相对时间："x 秒前 / x 分钟前 / x 小时前 / x 天前"。 */
export function formatRelativeTime(
  value: string | number | null | undefined,
  now = Date.now(),
): string {
  if (value === null || value === undefined) return '—'
  const then = typeof value === 'number' ? value : new Date(value).getTime()
  if (Number.isNaN(then)) return '—'
  const diff = now - then
  if (diff < 0) return '刚刚'
  const seconds = Math.floor(diff / 1000)
  if (seconds < 10) return '刚刚'
  if (seconds < 60) return `${seconds} 秒前`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} 分钟前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} 小时前`
  return `${Math.floor(hours / 24)} 天前`
}

/** 两个时刻之间的耗时；未结束显示「进行中」。 */
export function formatDuration(start: string | null, end: string | null): string {
  if (!start) return '—'
  const from = new Date(start).getTime()
  const to = end ? new Date(end).getTime() : Date.now()
  if (Number.isNaN(from) || Number.isNaN(to)) return '—'
  const seconds = Math.max(0, Math.round((to - from) / 1000))
  if (!end) return '进行中'
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes < 60) return `${minutes} 分 ${rest} 秒`
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`
}

/** digest 太长，列表里只留前 19 位（`sha256:` + 12 位）。 */
export function shortDigest(digest: string | null | undefined): string {
  if (!digest) return '—'
  const value = digest.startsWith('sha256:') ? digest.slice('sha256:'.length) : digest
  return `sha256:${value.slice(0, 12)}`
}

/** 百分比（0–100，整数）。 */
export function percent(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)))
}

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'gray'

/** 把站内路径补成绝对 URL；已是绝对地址时原样返回。 */
export function absoluteUrl(path: string, origin?: string): string {
  if (/^https?:\/\//i.test(path)) return path
  const base = origin ?? (typeof window === 'undefined' ? '' : window.location.origin)
  if (!base) return path
  return `${base}${path.startsWith('/') ? path : `/${path}`}`
}

/** 状态 → 语义色。闭集与 ctrl 的账本一致：pending/running/ok/failed/skipped。 */
export function stateTone(state: string | null | undefined): Tone {
  switch ((state ?? '').toLowerCase()) {
    case 'ok':
    case 'uploaded':
    case 'done':
      return 'green'
    case 'running':
    case 'pending':
      return 'blue'
    case 'failed':
    case 'error':
      return 'red'
    case 'skipped':
      return 'gray'
    default:
      return 'gray'
  }
}

export function stateLabel(state: string | null | undefined): string {
  switch ((state ?? '').toLowerCase()) {
    case 'ok':
      return '就绪'
    case 'running':
      return '进行中'
    case 'pending':
      return '等待中'
    case 'failed':
      return '失败'
    case 'skipped':
      return '已跳过'
    case 'uploaded':
      return '已上传'
    case '':
      return '未知'
    default:
      return state ?? '未知'
  }
}
