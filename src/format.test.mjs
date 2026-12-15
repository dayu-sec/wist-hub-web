// 纯函数的单测：零依赖，`npm test` 走 Node 自带的 test runner（Node ≥ 24 直接跑 .ts）。
//
// 锁「展示口径」：字节单位、digest 截断、进度百分比与状态色。这些错了页面不会报错，
// 但会把「已跳过」显示成失败、或者把 digest 截成无法对照的串。

import assert from 'node:assert/strict'
import test from 'node:test'

import { absoluteUrl, formatBytes, percent, shortDigest, stateTone } from './format.ts'

test('formatBytes 用二进制单位并保留一位小数', () => {
  assert.equal(formatBytes(0), '0 B')
  assert.equal(formatBytes(1536), '1.5 KiB')
  assert.equal(formatBytes(2 * 1024 * 1024), '2.0 MiB')
  assert.equal(formatBytes(null), '—')
})

test('shortDigest 保留 sha256: 前缀与 12 位', () => {
  assert.equal(
    shortDigest('sha256:abcdef1234567890abcdef'),
    'sha256:abcdef123456',
  )
  assert.equal(shortDigest('sha256:abc'), 'sha256:abc')
  assert.equal(shortDigest(null), '—')
})

test('percent 不会越过 0–100，total=0 时是 0', () => {
  assert.equal(percent(0, 0), 0)
  assert.equal(percent(3, 4), 75)
  assert.equal(percent(9, 4), 100)
  assert.equal(percent(-1, 4), 0)
})

test('absoluteUrl 把站内路径补成绝对地址，绝对地址保持不变', () => {
  assert.equal(
    absoluteUrl('/api/downloads/demo/v1/a.tar.gz?storage=txc-cn', 'https://hub.example'),
    'https://hub.example/api/downloads/demo/v1/a.tar.gz?storage=txc-cn',
  )
  assert.equal(absoluteUrl('api/downloads/x', 'https://hub.example'), 'https://hub.example/api/downloads/x')
  assert.equal(
    absoluteUrl('https://cos.example/a?sign=1', 'https://hub.example'),
    'https://cos.example/a?sign=1',
  )
  assert.equal(absoluteUrl('/api/downloads/x'), '/api/downloads/x')
})

test('状态色：ok/uploaded 绿、running 蓝、failed 红、skipped 灰', () => {
  assert.equal(stateTone('ok'), 'green')
  assert.equal(stateTone('uploaded'), 'green')
  assert.equal(stateTone('running'), 'blue')
  assert.equal(stateTone('failed'), 'red')
  assert.equal(stateTone('skipped'), 'gray')
  assert.equal(stateTone(undefined), 'gray')
})
