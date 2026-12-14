// 管理面访问令牌（`wist-hub-ctrl` 的 `[server] token`）。
//
// 浏览器不持有任何服务端会话：token 只放 `sessionStorage`（关标签页就没），
// 每个请求以 `Authorization: Bearer` 发给 ctrl。
//
// 为什么不是 localStorage：关掉页面后不该还在；令牌的生命周期由服务端配置决定，
// 浏览器不该再延长它。
//
// 后续接 `wist-cred` 时，只需把签发方换掉，这个入口和 401 广播不用改。

const STORAGE_KEY = 'wist.hub.token'

/** 任何请求返回 401 时广播一次：App 据此弹出令牌输入框。 */
export const UNAUTHORIZED_EVENT = 'wist-hub:unauthorized'

export function getToken(): string {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setToken(token: string): void {
  try {
    if (token) {
      window.sessionStorage.setItem(STORAGE_KEY, token)
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // 隐私模式下 sessionStorage 可能不可写：让请求直接 401，而不是假装已经登录。
  }
}

export function clearToken(): void {
  setToken('')
}

export function notifyUnauthorized(): void {
  clearToken()
  window.dispatchEvent(new Event(UNAUTHORIZED_EVENT))
}
