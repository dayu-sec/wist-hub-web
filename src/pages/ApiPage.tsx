import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import {
  ApiError,
  getApiStatus,
  runSelfCheck,
  type ApiStatus,
  type SelfCheckResponse,
} from '../api'
import { Badge, Empty } from '../components/ui'
import { CopyButton } from '../components/CopyButton'
import { absoluteUrl } from '../format'
import { selfCheckHasAuthFailure, selfCheckTokenNote } from '../selfcheck'
import { highlightCurl, highlightJson } from '../highlight'
import {
  baseUrlOf,
  curlForOperation,
  operationsOf,
  paramKey,
  type OpenApiOperation,
} from '../openapi'

const PLACEHOLDER_BASE = 'https://<开放面地址>'

/** 在路径与摘要的自然断点（斜杠 / 查询符 / 箭头）处加 wbr，避免把单词硬拆成两行。 */
function breakable(text: string) {
  const parts = text.split(/(?<=[\/?&=→])/)
  return parts.map((part, index) => (
    <Fragment key={index}>
      {part}
      {index < parts.length - 1 ? <wbr /> : null}
    </Fragment>
  ))
}

/**
 * 接口清单（对齐 `doc/api-display` 的呈现）：
 *
 * 一页式：基地址 + token + 徽标 → 鉴权说明 → 执行自检 → 接口卡片。
 * 清单只有一份真源（服务端输出的 OpenAPI 3.1）；页面不直连开放面，
 * 自检由 ctrl 在**本机回环**发起；token 只活在本页内存。
 */
export function ApiPage() {
  const [status, setStatus] = useState<ApiStatus | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [token, setToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [checking, setChecking] = useState(false)
  const [check, setCheck] = useState<SelfCheckResponse | null>(null)
  const [checkError, setCheckError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const load = useCallback(async () => {
    try {
      setStatus(await getApiStatus())
      setError(null)
    } catch (err) {
      setError(describe(err))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const timer = window.setInterval(() => void load(), 30_000)
    return () => window.clearInterval(timer)
  }, [load])

  const spec = (status?.openapi ?? null) as Record<string, unknown> | null
  const specInfo = (spec?.info ?? {}) as Record<string, unknown>
  const operations = useMemo(() => operationsOf(spec), [spec])
  const baseUrl = useMemo(() => baseUrlOf(spec), [spec])
  const aiReadUrl = useMemo(() => {
    const base = baseUrl?.trim().replace(/\/+$/, '')
    if (base && !base.includes('<')) return `${base}/open/v1/openapi.json`
    return absoluteUrl('/api/openapi.json')
  }, [baseUrl])
  const role = status?.required_role || status?.required_roles?.[0] || '—'

  async function runCheck() {
    setChecking(true)
    setCheckError(null)
    setExpanded({})
    try {
      setCheck(await runSelfCheck(token.trim() || undefined))
    } catch (err) {
      setCheck(null)
      setCheckError(describe(err))
    } finally {
      setChecking(false)
    }
  }

  const brokenProbes =
    status?.enabled && (status.interfaces ?? []).filter((probe) => probe.status === 'unavailable')

  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">接口清单</h1>
            <p className="page-summary">
              接口清单由服务端自己输出（OpenAPI {String(spec?.openapi ?? '3.1.0')}，
              v{String(specInfo.version ?? '—')}）。
            </p>
          </div>
        </div>
      </header>

      <main className="page-main">
        {error ? (
          <section className="block">
            <p className="inline-error">读取接口清单失败：{error}</p>
          </section>
        ) : null}

        <section className="block">
          <div className="api-head">
            <span className="api-head__label">调用基地址（curl 示例用）</span>
            <input
              className="input input--readonly"
              value={baseUrl ?? PLACEHOLDER_BASE}
              readOnly
            />

            <span className="api-head__label">
              API token{' '}
              <button
                type="button"
                className="link-button"
                onClick={() => setShowToken((on) => !on)}
              >
                {showToken ? '隐藏' : '显示'}
              </button>
            </span>
            <input
              className="input"
              type={showToken ? 'text' : 'password'}
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="wcr_…（留空 = 当前登录令牌）"
              autoComplete="off"
              spellCheck={false}
              aria-label="API token"
            />

            <div className="api-head__badges">
              <Badge tone="blue">{operations.length} 个接口</Badge>
              <span>令牌角色 {role}</span>
              <span>凭据服务 {status?.credentials_enabled ? '已启用' : '未接入'}</span>
            </div>
          </div>


          {brokenProbes && brokenProbes.length > 0 ? (
            <p className="inline-error">
              入口探活异常：
              {brokenProbes.map((probe) => `${probe.label} ${probe.detail}`).join('；')}
            </p>
          ) : null}
        </section>

        <section className="block">
          <div className="self-check-bar">
            <button
              className="button button--primary"
              type="button"
              onClick={() => void runCheck()}
              disabled={checking || !status?.enabled}
            >
              {checking ? '执行中…' : '执行自检'}
            </button>
            <span className="muted">由 ctrl 在本机回环调用开放面（浏览器不直连入口）</span>
          </div>

          {!status?.enabled ? (
            <p className="note">
              开放面未启用：配置 <code>[open]</code> 并接入 wist-cred 后，「执行自检」才可用。
            </p>
          ) : null}

          {checkError ? <p className="inline-error">自检失败：{checkError}</p> : null}

          {check && !check.enabled ? (
            <Empty title="开放面未启用" hint="启用 [open] 后才能执行自检。" />
          ) : null}

          {check?.enabled ? (
            <>
              <p className="form-hint self-check-token-note">
                {selfCheckTokenNote(check.token_source)}
              </p>
              {selfCheckHasAuthFailure(check.results, check.token_source) ? (
                <p className="inline-error">
                  API token 未通过鉴权：带头令牌的接口返回了 401。
                </p>
              ) : null}
              <div className="table-wrap">
              <table className="table self-check-table">
                <thead>
                  <tr>
                    <th>检查</th>
                    <th>方法 / 路径</th>
                    <th className="cell-nowrap">期望</th>
                    <th className="cell-nowrap">实际</th>
                    <th className="cell-nowrap">耗时</th>
                    <th>返回体</th>
                  </tr>
                </thead>
                <tbody>
                  {check.results.flatMap((result) => {
                    const open = expanded[result.id] ?? false
                    const rows = [
                      <tr key={result.id}>
                        <td className="cell-nowrap">{result.label}</td>
                        <td
                          className="cell-mono self-check-path"
                          title={`${result.method} ${result.path}`}
                        >
                          <span className="self-check-clamp">
                            {result.method} {breakable(result.path)}
                          </span>
                        </td>
                        <td className="cell-nowrap">{result.expect}</td>
                        <td className="cell-nowrap">
                          <Badge
                            tone={result.ok === null ? 'gray' : result.ok ? 'green' : 'red'}
                          >
                            {result.http_status ?? '—'}
                          </Badge>
                        </td>
                        <td className="cell-nowrap">{result.latency_ms} ms</td>
                        <td>
                          <button
                            type="button"
                            className="link-button"
                            title={result.detail}
                            onClick={() =>
                              setExpanded((current) => ({
                                ...current,
                                [result.id]: !open,
                              }))
                            }
                          >
                            <span className="self-check-clamp">
                              {open ? '▾' : '▸'} {breakable(result.detail)}
                            </span>
                          </button>
                        </td>
                      </tr>,
                    ]
                    if (open) {
                      rows.push(
                        <tr key={`${result.id}-detail`} className="self-check-detail">
                          <td colSpan={6}>
                            <pre className="codeblock__code codeblock__code--wrap">
                              {highlightJson(JSON.stringify(result.body ?? null, null, 2))}
                            </pre>
                          </td>
                        </tr>,
                      )
                    }
                    return rows
                  })}
                </tbody>
              </table>
              </div>
            </>
          ) : null}
        </section>

        <section className="block">
          {operations.length === 0 ? (
            <Empty
              title="当前版本没有输出接口清单"
              hint="服务端还没有 OpenAPI 文档；这里不会编造路径。"
            />
          ) : (
            <div className="card-stack">
              {operations.map((operation) => (
                <OperationCard
                  key={`${operation.method} ${operation.path}`}
                  operation={operation}
                  baseUrl={baseUrl}
                  role={role}
                />
              ))}
            </div>
          )}
        </section>

        <section className="block">
          <div className="card api-ai-card">
            <div className="card__header">
              <div>
                <h2 className="card__title">AI 阅读</h2>
                <p className="card__subtitle">
                  写给 AI / 客户端生成器的机器可读接口契约（OpenAPI 3.1 JSON，无需令牌）。
                </p>
              </div>
              <div className="card__aside">
                <CopyButton
                  value={aiReadUrl}
                  label="复制地址"
                  title={`复制给 AI 阅读的 OpenAPI 地址：${aiReadUrl}`}
                />
              </div>
            </div>
            <input
              className="input input--readonly api-ai-url"
              value={aiReadUrl}
              readOnly
              aria-label="AI 阅读地址"
              spellCheck={false}
            />
          </div>
        </section>
      </main>
    </div>
  )
}

function describe(err: unknown): string {
  if (err instanceof ApiError) return `${err.code}：${err.message}`
  return String(err)
}

/** 一张接口卡片：参数可填，curl 跟着变。 */
function OperationCard({
  operation,
  baseUrl,
  role,
}: {
  operation: OpenApiOperation
  baseUrl: string | null
  role: string
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      operation.parameters.map((parameter) => [
        paramKey(parameter),
        parameter.default !== undefined && parameter.default !== null
          ? String(parameter.default)
          : '',
      ]),
    ),
  )
  // path 参数在前：那是必须先填的。
  const ordered = [...operation.parameters].sort(
    (left, right) =>
      Number(right.location === 'path') - Number(left.location === 'path'),
  )
  const enumParameters = operation.parameters.filter(
    (parameter) => parameter.enumValues?.length,
  )

  return (
    <article className="card">
      <div className="card__header">
        <div>
          <h2 className="card__title">
            <Badge tone={operation.method === 'GET' ? 'blue' : 'amber'}>
              {operation.method}
            </Badge>{' '}
            <code>{operation.path}</code> {operation.summary}
          </h2>
        </div>
        <span className="card__aside muted">
          {operation.requiresToken ? `需要令牌 · 角色 ${role}` : '匿名'}
        </span>
      </div>

      {enumParameters.length ? (
        <div className="api-enum-hint">
          {enumParameters.map((parameter) => (
            <span key={paramKey(parameter)}>
              可选 {parameter.name}：
              {parameter.enumValues?.map((value) => (
                <code key={value}>{value}</code>
              ))}
            </span>
          ))}
        </div>
      ) : null}

      <details className="details">
        <summary className="details__summary">调用示例</summary>
        <div className="details__body">
          {ordered.length ? (
            <div className="param-inputs">
              {ordered.map((parameter) => (
                <label className="param-field" key={paramKey(parameter)}>
                  <span className="param-field__label">
                    {parameter.name}{' '}
                    <span className="muted">
                      （{parameter.location}
                      {parameter.required ? ' · 必填' : ''}）
                    </span>
                  </span>
                  {parameter.enumValues?.length ? (
                    <select
                      className="select"
                      value={values[paramKey(parameter)] ?? ''}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          [paramKey(parameter)]: event.target.value,
                        }))
                      }
                    >
                      {parameter.required ? null : <option value="">（不指定）</option>}
                      {parameter.enumValues.map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="input"
                      value={values[paramKey(parameter)] ?? ''}
                      onChange={(event) =>
                        setValues((current) => ({
                          ...current,
                          [paramKey(parameter)]: event.target.value,
                        }))
                      }
                      placeholder={parameter.required ? '必填' : '可选'}
                      autoComplete="off"
                      spellCheck={false}
                    />
                  )}
                </label>
              ))}
            </div>
          ) : null}

          <pre className="codeblock__code codeblock__code--wrap">
            {highlightCurl(curlForOperation(operation, baseUrl, '${TOKEN}', values))}
          </pre>
        </div>
      </details>

      {operation.parameters.length ? (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>参数</th>
                <th>位置</th>
                <th>类型</th>
                <th>必填</th>
                <th>说明</th>
              </tr>
            </thead>
            <tbody>
              {operation.parameters.map((parameter) => (
                <tr key={`${parameter.location}:${parameter.name}`}>
                  <td className="cell-mono">{parameter.name}</td>
                  <td className="cell-nowrap">{parameter.location}</td>
                  <td className="cell-mono">{parameter.type}</td>
                  <td className="cell-nowrap">{parameter.required ? '是' : '否'}</td>
                  <td>{parameter.description ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="note">
        <strong>响应：</strong>
        {operation.responses
          .map((response) => `${response.status} ${response.description}`)
          .join(' · ')}
      </p>
    </article>
  )
}
