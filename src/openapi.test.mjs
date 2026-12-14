// OpenAPI 渲染纯函数的单测：枚举参数解析、path/query 拼接、curl 示例。
// 接口页的 target 下拉、文档表格、curl 示例都依赖这些函数，错了页面不会报错。

import assert from 'node:assert/strict'
import test from 'node:test'

import {
  baseUrlOf,
  curlForOperation,
  operationsOf,
  paramKey,
  pathWithValues,
  typeName,
} from './openapi.ts'

const spec = {
  openapi: '3.1.0',
  servers: [{ url: 'https://hub.example' }],
  security: [{ bearer: [] }],
  paths: {
    '/open/v1/components/{component}/downloads': {
      get: {
        summary: '组件下载地址',
        parameters: [
          {
            name: 'component',
            in: 'path',
            required: true,
            schema: { type: 'string', minLength: 1 },
          },
          { name: 'version', in: 'query', schema: { type: 'string' } },
          {
            name: 'target',
            in: 'query',
            schema: { type: 'string', enum: ['txc-cn', 'txc-hk'] },
            description: '目标云/地域端点',
          },
        ],
        responses: {
          200: { description: 'ok' },
          404: { description: 'not found' },
        },
      },
    },
    '/open/v1/version': {
      get: {
        security: [],
        responses: { 200: { description: '版本（匿名）' } },
      },
    },
  },
}

test('operationsOf 保留 path 顺序无关、按路径排序，并解析鉴权与响应', () => {
  const operations = operationsOf(spec)
  assert.deepEqual(
    operations.map((operation) => operation.path),
    ['/open/v1/components/{component}/downloads', '/open/v1/version'],
  )
  assert.equal(operations[0].requiresToken, true)
  assert.equal(operations[1].requiresToken, false)
  assert.deepEqual(
    operations[0].responses.map((response) => response.status),
    ['200', '404'],
  )
})

test('schema.enum 解析为有限枚举并展示在类型名里', () => {
  const operation = operationsOf(spec)[0]
  const target = operation.parameters.find((parameter) => parameter.name === 'target')
  assert.deepEqual(target.enumValues, ['txc-cn', 'txc-hk'])
  assert.equal(target.type, 'string (txc-cn | txc-hk)')
  const version = operation.parameters.find((parameter) => parameter.name === 'version')
  assert.equal(version.enumValues, undefined)
  assert.equal(typeName({ type: 'string', enum: ['a', 'b'] }), 'string (a | b)')
})

test('pathWithValues 只用非空 query；path 占位与编码正确', () => {
  const operation = operationsOf(spec)[0]
  assert.equal(paramKey(operation.parameters[0]), 'path:component')
  assert.equal(paramKey(operation.parameters[2]), 'query:target')

  assert.equal(
    pathWithValues(operation, {
      'path:component': 'wist-field-api',
      'query:target': 'txc-cn',
    }),
    '/open/v1/components/wist-field-api/downloads?target=txc-cn',
  )
  // 空 target 不拼 query；未填 component 保留占位。
  assert.equal(
    pathWithValues(operation, { 'query:target': '  ' }),
    '/open/v1/components/<component>/downloads',
  )
  assert.equal(
    pathWithValues(operation, {
      'path:component': 'a/b c',
      'query:target': 'ali-hk',
    }),
    '/open/v1/components/a%2Fb%20c/downloads?target=ali-hk',
  )
})

test('curlForOperation 生成 target 示例且不出现 expires 输入', () => {
  const operation = operationsOf(spec)[0]
  const curl = curlForOperation(operation, baseUrlOf(spec), 'tok', {
    'path:component': 'wist-field-api',
    'query:target': 'txc-cn',
  })
  assert.equal(
    curl,
    "curl -fsS 'https://hub.example/open/v1/components/wist-field-api/downloads?target=txc-cn' \\\n  -H 'Authorization: Bearer tok'",
  )
  assert.ok(!curl.includes('expires'))

  const anonymous = curlForOperation(operationsOf(spec)[1], null)
  assert.equal(anonymous, "curl -fsS 'https://<开放面地址>/open/v1/version'")
})

test('baseUrlOf 在缺 servers 时返回 null', () => {
  assert.equal(baseUrlOf(spec), 'https://hub.example')
  assert.equal(baseUrlOf({ paths: {} }), null)
  assert.equal(baseUrlOf({ servers: [{ url: '' }] }), null)
})
