/**
 * OpenAPI 3.1 的**渲染工具**（纯函数，不依赖 React）。
 *
 * 控制台不维护第二份接口清单：路径、参数、响应全部来自服务端输出的 spec。
 * 这里只做「spec → 行 / curl」的机械转换，方便单独跑契约测试。
 */

type Json = Record<string, unknown>

export interface OpenApiParameter {
  name: string
  location: string
  required: boolean
  type: string
  description?: string
}

export interface OpenApiResponse {
  status: string
  description: string
}

export interface OpenApiOperation {
  method: string
  path: string
  summary: string
  description?: string
  /** 是否需要令牌（operation.security ?? document.security）。 */
  requiresToken: boolean
  parameters: OpenApiParameter[]
  responses: OpenApiResponse[]
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']

function asObject(value: unknown): Json {
  return typeof value === 'object' && value !== null ? (value as Json) : {}
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** `paths × methods` 扁平化。 */
export function operationsOf(document: unknown): OpenApiOperation[] {
  const doc = asObject(document)
  const documentSecurity = asArray(doc.security)
  const paths = asObject(doc.paths)
  const operations: OpenApiOperation[] = []
  for (const [path, rawItem] of Object.entries(paths)) {
    const item = asObject(rawItem)
    for (const method of METHODS) {
      const rawOperation = item[method]
      if (!rawOperation) continue
      const operation = asObject(rawOperation)
      const security =
        operation.security === undefined ? documentSecurity : asArray(operation.security)
      operations.push({
        method: method.toUpperCase(),
        path,
        summary: typeof operation.summary === 'string' ? operation.summary : '',
        description:
          typeof operation.description === 'string' ? operation.description : undefined,
        requiresToken: security.length > 0,
        parameters: asArray(operation.parameters).map(parameterOf),
        responses: Object.entries(asObject(operation.responses)).map(([status, raw]) => ({
          status,
          description:
            typeof asObject(raw).description === 'string'
              ? String(asObject(raw).description)
              : '',
        })),
      })
    }
  }
  return operations.sort((a, b) =>
    a.path === b.path ? a.method.localeCompare(b.method) : a.path.localeCompare(b.path),
  )
}

function parameterOf(raw: unknown): OpenApiParameter {
  const parameter = asObject(raw)
  return {
    name: typeof parameter.name === 'string' ? parameter.name : '',
    location: typeof parameter.in === 'string' ? parameter.in : '',
    required: parameter.required === true,
    type: typeName(parameter.schema),
    description:
      typeof parameter.description === 'string' ? parameter.description : undefined,
  }
}

/** schema → 便于阅读的类型名（$ref / array / enum / oneOf）。 */
export function typeName(schema: unknown): string {
  const value = asObject(schema)
  if (typeof value.type === 'string') {
    if (value.type === 'array') return `${typeName(value.items)}[]`
    const enumValues = Array.isArray(value.enum) ? ` (${value.enum.join(' | ')})` : ''
    return `${value.type}${enumValues}`
  }
  if (typeof value.$ref === 'string') {
    return value.$ref.split('/').pop() ?? 'object'
  }
  if (Array.isArray(value.oneOf)) return value.oneOf.map(typeName).join(' | ')
  if (Array.isArray(value.anyOf)) return value.anyOf.map(typeName).join(' | ')
  return 'object'
}

/** `servers[0].url`；没配时返回 null（由调用方决定占位符）。 */
export function baseUrlOf(document: unknown): string | null {
  const servers = asArray(asObject(document).servers)
  const first = asObject(servers[0])
  return typeof first.url === 'string' && first.url ? first.url : null
}

const PLACEHOLDER_BASE = 'https://<开放面地址>'

/**
 * curl 示例：路径参数写成 `<id>`，令牌统一写 `${TOKEN}`。
 *
 * 令牌永远是占位符——页面不拼明文，也不把登录令牌塞进示例。
 */
export function curlForOperation(
  operation: OpenApiOperation,
  baseUrl: string | null,
  token = '${TOKEN}',
): string {
  const path = operation.path.replace(/\{([^}]+)\}/g, '<$1>')
  const base = (baseUrl ?? PLACEHOLDER_BASE).replace(/\/$/, '')
  const lines = [`curl -fsS '${base}${path}'`]
  if (operation.requiresToken) {
    lines.push(`  -H 'Authorization: Bearer ${token}'`)
  }
  return lines.join(' \\\n')
}
