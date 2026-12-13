import { useState } from 'react'
import { ApiError, authenticate } from '../api'
import { clearToken, setToken } from '../auth'

interface Props {
  onAuthenticated: () => void
}

/**
 * 管理面令牌入口。
 *
 * 令牌由 `wist-cred` 签发（`wcr_…`，需要 `admin` 角色）；ctrl 的 `[server] token`
 * 只作为应急口令保留。浏览器只负责把令牌带在 `Authorization: Bearer` 上。
 */
export function TokenGate({ onAuthenticated }: Props) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const token = value.trim()
    if (!token) {
      setError('请粘贴管理面令牌')
      return
    }
    setChecking(true)
    setError(null)
    try {
      // 先在不存令牌的情况下探一次，成功再存：失败的瞬间别的请求不会拿它出去。
      await authenticate(token)
      setToken(token)
      onAuthenticated()
    } catch (err) {
      clearToken()
      if (err instanceof ApiError) {
        setError(
          err.status === 401
            ? `令牌不可用（${err.code}）：${err.message}`
            : `管理面不可达（${err.code}）：${err.message}`,
        )
      } else {
        setError(String(err))
      }
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="gate">
      <form className="gate__card card" onSubmit={submit}>
        <div>
          <h1 className="card__title">Warp Hub</h1>
          <p className="card__subtitle">
            制品分发控制台是只读的。令牌由 <code>wist-cred</code> 签发（<code>wcr_…</code>，
            需要 <code>admin</code> 角色）；<code>[server] token</code> 只作应急入口。
            令牌只存在本标签页里，关掉即失效。
          </p>
        </div>
        <label className="gate__label" htmlFor="token">
          管理面令牌
        </label>
        <input
          id="token"
          className="gate__input"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="粘贴 wcr_… 令牌…"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          disabled={checking}
        />
        {error ? <p className="gate__error">{error}</p> : null}
        <button className="button button--primary" type="submit" disabled={checking}>
          {checking ? '校验中…' : '进入'}
        </button>
      </form>
    </div>
  )
}
