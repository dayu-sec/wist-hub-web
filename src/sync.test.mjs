// 手动同步后台任务轮询的纯逻辑单测：等待到终态、已结束不轮询、切页后停止。

import assert from 'node:assert/strict'
import test from 'node:test'

import { waitForSyncJob } from './sync.ts'

const job = (state, extra = {}) => ({
  id: 7,
  kind: 'image',
  component: 'demo',
  tag: 'v1',
  state,
  started_at: '',
  finished_at: null,
  run_id: null,
  result: null,
  error: null,
  ...extra,
})

test('waitForSyncJob 轮询到 ok 并返回结果', async () => {
  const calls = []
  const sleeps = []
  const result = await waitForSyncJob(job('running'), {
    poll: async (id) => {
      calls.push(id)
      return job('ok', { run_id: 12, result: { uploaded: 1 } })
    },
    sleep: async (ms) => {
      sleeps.push(ms)
    },
    intervalMs: 5,
  })
  assert.deepEqual(calls, [7])
  assert.deepEqual(sleeps, [5])
  assert.equal(result.state, 'ok')
  assert.equal(result.run_id, 12)
  assert.deepEqual(result.result, { uploaded: 1 })
})

test('waitForSyncJob 对已结束的任务不再轮询', async () => {
  let touched = false
  const result = await waitForSyncJob(job('failed', { error: 'boom' }), {
    poll: async () => {
      touched = true
      return job('ok')
    },
    sleep: async () => {
      touched = true
    },
  })
  assert.equal(touched, false)
  assert.equal(result.state, 'failed')
  assert.equal(result.error, 'boom')
})

test('waitForSyncJob 在页面切走后停止轮询', async () => {
  let current = true
  let polls = 0
  const result = await waitForSyncJob(job('running'), {
    poll: async () => {
      polls += 1
      return job('ok')
    },
    sleep: async () => {
      current = false
    },
    isCurrent: () => current,
  })
  assert.equal(polls, 0)
  assert.equal(result.state, 'running')
})
