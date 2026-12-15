/** 手动同步后台任务的纯逻辑（轮询等待，便于单测）。 */

import type { SyncJob } from './api'

export interface WaitForSyncJobOptions<T> {
  poll: (id: number) => Promise<SyncJob<T>>
  /** 页面是否仍停留在这个源上；切走后停止轮询。 */
  isCurrent?: () => boolean
  /** 测试可注入的等待函数。 */
  sleep?: (ms: number) => Promise<void>
  intervalMs?: number
}

const DEFAULT_POLL_MS = 1000

/** 等后台同步任务结束（运行中按间隔查状态；切走页面后停止轮询）。 */
export async function waitForSyncJob<T>(
  job: SyncJob<T>,
  options: WaitForSyncJobOptions<T>,
): Promise<SyncJob<T>> {
  const isCurrent = options.isCurrent ?? (() => true)
  const sleep =
    options.sleep ??
    ((ms: number) =>
      new Promise<void>((resolve) => {
        globalThis.setTimeout(resolve, ms)
      }))
  const intervalMs = options.intervalMs ?? DEFAULT_POLL_MS
  let current = job
  while (current.state === 'running' && isCurrent()) {
    await sleep(intervalMs)
    if (!isCurrent()) break
    current = await options.poll(current.id)
  }
  return current
}
