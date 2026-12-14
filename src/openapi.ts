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
  /** schema 里的默认值；渲染成输入框的初始值。 */
  default?: string | number
  /** schema.enum：有限取值，渲染成下拉框而不是自由输入。 */
  enumValues?: string[]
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
  const schema = asObject(parameter.schema)
  const fallback =
    typeof schema.default === 'string' || typeof schema.default === 'number'
      ? schema.default
      : undefined
  const enumValues = Array.isArray(schema.enum)
    ? schema.enum.filter((value): value is string => typeof value === 'string')
    : undefined
  return {
    name: typeof parameter.name === 'string' ? parameter.name : '',
    location: typeof parameter.in === 'string' ? parameter.in : '',
    required: parameter.required === true,
    type: typeName(schema),
    description:
      typeof parameter.description === 'string' ? parameter.description : undefined,
    default: fallback,
    enumValues: enumValues?.length ? enumValues : undefined,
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

/** 参数值的键：`path:component` / `query:target`。 */
export function paramKey(parameter: OpenApiParameter): string {
  return `${parameter.location}:${parameter.name}`
}

/**
 * 把调用方填的值拼进路径：
 *   - path 参数：没填就保留 `<name>` 占位（让人一眼看出要替换）；
 *   - query 参数：非空才拼，按 `encodeURIComponent` 编码。
 */
export function pathWithValues(
  operation: OpenApiOperation,
  values: Record<string, string>,
): string {
  const path = operation.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const value = values[`path:${name}`]?.trim()
    return value ? encodeURIComponent(value) : `<${name}>`
  })
  const query = operation.parameters
    .filter((parameter) => parameter.location === 'query')
    .map((parameter) => [parameter.name, values[paramKey(parameter)]?.trim()] as const)
    .filter(([, value]) => Boolean(value))
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value!)}`)
  return query.length ? `${path}?${query.join('&')}` : path
}

/**
 * curl 示例：路径参数用调用方填的值（没填就写 `<id>`），令牌统一写 `${TOKEN}`。
 *
 * 令牌永远是占位符——页面不拼明文，也不把登录令牌塞进示例。
 */
export function curlForOperation(
  operation: OpenApiOperation,
  baseUrl: string | null,
  token = '${TOKEN}',
  values: Record<string, string> = {},
): string {
  const path = pathWithValues(operation, values)
  const base = (baseUrl ?? PLACEHOLDER_BASE).replace(/\/$/, '')
  const lines = [`curl -fsS '${base}${path}'`]
  if (operation.requiresToken) {
    lines.push(`  -H 'Authorization: Bearer ${token}'`)
  }
  return lines.join(' \\\n')
}
