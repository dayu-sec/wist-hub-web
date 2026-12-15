/** 接口自检页的纯逻辑：令牌来源提示与 401 判定。 */

import type { SelfCheckResult } from './api'

export type TokenSource = 'provided' | 'login'

export function selfCheckTokenNote(tokenSource?: TokenSource): string {
  return tokenSource === 'provided'
    ? '本次自检使用页面填写的 API token 回环调用开放面；401 表示令牌无效、缺少角色或不在组件授权范围。'
    : '未填写 API token：本次使用当前登录令牌回环调用开放面；如需验证外部令牌，请在上方填入后重新执行自检。'
}

export function selfCheckHasAuthFailure(
  results: Array<Pick<SelfCheckResult, 'id' | 'http_status'>>,
  tokenSource?: TokenSource,
): boolean {
  return (
    tokenSource === 'provided' &&
    results.some(
      (result) =>
        result.id !== 'baseline' &&
        result.id !== 'listener' &&
        result.http_status === 401,
    )
  )
}
