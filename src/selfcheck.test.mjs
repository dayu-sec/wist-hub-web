// 接口自检页的纯逻辑单测：令牌来源提示与 401 提示只在 provided 时出现。

import assert from 'node:assert/strict'
import test from 'node:test'

import { selfCheckHasAuthFailure, selfCheckTokenNote } from './selfcheck.ts'

test('selfCheckTokenNote 区分页面填写与当前登录令牌', () => {
  assert.match(selfCheckTokenNote('provided'), /页面填写的 API token/)
  assert.match(selfCheckTokenNote('login'), /当前登录令牌/)
  assert.match(selfCheckTokenNote(undefined), /当前登录令牌/)
})

test('selfCheckHasAuthFailure 只看 provided 下的业务接口 401', () => {
  const unauthorized = [
    { id: 'baseline', http_status: 401 },
    { id: 'meta', http_status: 401 },
    { id: 'downloads', http_status: 401 },
  ]
  assert.equal(selfCheckHasAuthFailure(unauthorized, 'provided'), true)
  assert.equal(selfCheckHasAuthFailure(unauthorized, 'login'), false)
  assert.equal(selfCheckHasAuthFailure(unauthorized, undefined), false)
  assert.equal(
    selfCheckHasAuthFailure(
      [
        { id: 'baseline', http_status: 401 },
        { id: 'listener', http_status: 401 },
        { id: 'meta', http_status: 200 },
      ],
      'provided',
    ),
    false,
  )
})
