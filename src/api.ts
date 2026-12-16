import { getToken, notifyUnauthorized } from './auth'

/** 管理面的错误信封：`{ "error": { "code", "message" } }`。 */
export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getToken()
  const headers = new Headers(init?.headers)
  headers.set('Accept', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(path, { ...init, headers, credentials: 'same-origin' })
  } catch (err) {
    throw new ApiError(0, 'network_error', `无法连接管理面：${String(err)}`)
  }

  if (response.status === 401) {
    notifyUnauthorized()
  }

  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const envelope = payload as { error?: { code?: string; message?: string } } | null
    const code = envelope?.error?.code ?? `http_${response.status}`
    const message = envelope?.error?.message ?? (text || response.statusText || '请求失败')
    throw new ApiError(response.status, code, message)
  }

  return (payload ?? null) as T
}

export interface PollerState {
  enabled: boolean
  interval_secs: number
}

/** `GET /healthz`（ctrl 的自查：进程 + 账本 + 轮询 + 计数）。 */
export interface HubHealth {
  status: string
  version: string
  ledger: string
  targets: number
  sources: number
  poller: PollerState
}

export function getHealth(): Promise<HubHealth> {
  return request<HubHealth>('/healthz')
}

export interface RunSummary {
  id: number
  component: string
  version: string
  source_ref?: string
  source_digest: string
  state: string
  actor: string
  error_code: string | null
  message: string | null
  started_at: string
  finished_at: string | null
}

export interface SyncsResponse {
  runs: RunSummary[]
}

export function listSyncs(): Promise<SyncsResponse> {
  return request<SyncsResponse>('/api/syncs')
}

export interface StorageInfo {
  name: string
  target: string | null
  kind: string
  region: string
  bucket: string
  prefix: string
  endpoint: string
  has_credentials: boolean
}

export interface TargetInfo {
  name: string
  registry: string
  namespace: string | null
  insecure: boolean
  has_credentials: boolean
  /** 该云配套的对象存储（target 的子项）；没配为 null。 */
  storage: StorageInfo | null
}

export interface SourceInfo {
  component: string
  group: string | null
  image: string
  registry: string
  repository: string
  images: boolean
  releases: boolean
  storage: string[] | null
  has_credentials: boolean
}

export interface SourceGroupInfo {
  name: string
  description: string | null
}

export interface TargetsResponse {
  targets: TargetInfo[]
  /** 显式声明的源分组（可含空组与说明）。 */
  groups: SourceGroupInfo[]
  sources: SourceInfo[]
}

export function getTargets(): Promise<TargetsResponse> {
  return request<TargetsResponse>('/api/targets')
}

export interface GroupResponse {
  group: string
  description: string | null
  groups: SourceGroupInfo[]
  sources: SourceInfo[]
}

/** `POST /api/groups`：新建源分组（可空组，可带说明）。 */
export function createGroup(name: string, description = ''): Promise<GroupResponse> {
  return request<GroupResponse>('/api/groups', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description }),
  })
}

/** `PUT /api/groups/{name}`：修改分组说明（空串 = 清除）。 */
export function updateGroupDescription(
  name: string,
  description: string,
): Promise<GroupResponse> {
  return request<GroupResponse>(`/api/groups/${encodeURIComponent(name)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ description }),
  })
}

export interface NewSourceInput {
  /** `owner/repo` 或 GitHub URL；后端推导组件名与 ghcr 地址。 */
  repo?: string
  group?: string
  component?: string
  registry?: string
  repository?: string
  username?: string
  password?: string
  images?: boolean
  releases?: boolean
  storage?: string[]
}

export type AddedSource = SourceInfo

export interface AddSourceResponse {
  source: AddedSource
  sources: SourceInfo[]
  notes: string[]
}

/** `POST /api/sources`：写 `<配置名>.d/<component>.toml` 并热更新内存配置。 */
export function addSource(input: NewSourceInput): Promise<AddSourceResponse> {
  return request<AddSourceResponse>('/api/sources', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export interface UpdateSourceInput {
  /** 新组件名（重命名）；省略时后端在只改仓库路径时自动跟随。 */
  component?: string
  group?: string
  registry?: string
  repository?: string
  username?: string
  password?: string
  images?: boolean
  releases?: boolean
  storage?: string[]
}

export interface UpdateSourceResponse {
  source: SourceInfo
  sources: SourceInfo[]
}

export interface DeleteSourceResponse {
  removed: string
  sources: SourceInfo[]
}

/** `DELETE /api/sources/{component}?confirm=<component>`：删除已有源（写 tombstone）。 */
export function deleteSource(
  component: string,
  confirm: string,
): Promise<DeleteSourceResponse> {
  const params = new URLSearchParams({ confirm })
  return request<DeleteSourceResponse>(
    `/api/sources/${encodeURIComponent(component)}?${params.toString()}`,
    { method: 'DELETE' },
  )
}

/** `PUT /api/sources/{component}`：修改已有源，写覆盖层并热更新。 */
export function updateSource(
  component: string,
  input: UpdateSourceInput,
): Promise<UpdateSourceResponse> {
  return request<UpdateSourceResponse>(
    `/api/sources/${encodeURIComponent(component)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  )
}

export interface TargetDetail {
  target: string
  state: string
  target_digest: string | null
  blobs_total: number
  blobs_done: number
  bytes_total: number
  bytes_done: number
  error: string | null
  updated_at: string
}

export interface BlobDetail {
  target: string
  digest: string
  size: number
  state: string
  attempts: number
  updated_at: string
}

export interface SyncDetail {
  run: RunSummary
  targets: TargetDetail[]
  blobs: BlobDetail[]
}

export function getSync(id: number): Promise<SyncDetail> {
  return request<SyncDetail>(`/api/syncs/${id}`)
}

export interface ManualSyncTargetReport {
  target: string
  state: string
  target_digest?: string | null
  blobs_total: number
  blobs_uploaded: number
  bytes_uploaded: number
  note?: string | null
}

export interface ManualSyncResult {
  component: string
  version: string
  source_digest: string
  run_id?: number | null
  targets: ManualSyncTargetReport[]
}

export interface SyncJob<T = unknown> {
  id: number
  kind: 'image' | 'package'
  component: string
  tag: string
  state: 'running' | 'ok' | 'failed'
  started_at: string
  finished_at: string | null
  run_id: number | null
  result: T | null
  error: string | null
}

/** 查询后台同步任务的状态；`state` 变成 ok / failed 后无需再轮询。 */
export function getSyncJob<T = unknown>(id: number): Promise<SyncJob<T>> {
  return request<SyncJob<T>>(`/api/syncs/jobs/${id}`)
}

/** `POST /api/syncs`：手动触发一次镜像分发（立即返回后台任务）。 */
export function triggerSync(input: {
  component: string
  tag: string
  targets?: string[]
  force?: boolean
}): Promise<SyncJob<ManualSyncResult>> {
  return request<SyncJob<ManualSyncResult>>('/api/syncs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}

export interface PackageSyncStorageReport {
  storage: string
  uploaded: number
  skipped: number
  failed: number
}

export interface PackageSyncResult {
  component: string
  version: string
  run_id?: number | null
  release_tag: string | null
  assets_total: number
  uploaded: number
  skipped: number
  failed: number
  storages: PackageSyncStorageReport[]
}

/** 手动把某个 tag 的 Release 资产同步到对象存储（立即返回后台任务）。 */
export function syncPackages(
  component: string,
  tag: string,
  storage?: string[],
): Promise<SyncJob<PackageSyncResult>> {
  return request<SyncJob<PackageSyncResult>>(
    `/api/sources/${encodeURIComponent(component)}/packages/sync`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tag, storage }),
    },
  )
}

export interface ReleaseAsset {
  id: number
  name: string
  size: number
  content_type?: string | null
  state?: string | null
  digest?: string | null
}

export interface ReleaseInfo {
  tag_name: string
  draft: boolean
  published_at?: string | null
  assets: ReleaseAsset[]
}

export interface SourceArtifacts {
  component: string
  image: {
    registry: string
    repository: string
    image: string
    tags: string[]
    error: string | null
  }
  releases: ReleaseInfo[]
  release_error: string | null
}

/** 源详情页的 best-effort 探测：ghcr tags + GitHub Releases。 */
export function getSourceArtifacts(component: string): Promise<SourceArtifacts> {
  return request<SourceArtifacts>(
    `/api/sources/${encodeURIComponent(component)}/artifacts`,
  )
}

export interface DownloadImage {
  target: string
  reference: string
  state: string | null
  digest: string | null
}

export interface DownloadPackage {
  storage: string
  key: string
  file: string
  size: number
  sha256: string | null
  state: string
  download_path: string
  url?: string
  expires_at?: string
  error?: string
  provider?: string
  region?: string
  endpoint?: string
  bucket?: string
  prefix?: string
  access_token_type?: string
  access_token?: string
}

export interface ComponentDownloads {
  component: string
  version: string
  expires_in: number
  images: DownloadImage[]
  packages: DownloadPackage[]
}

/** 组件下载地址：镜像引用 + 包签名 URL。`version` 省略时由 ctrl 选最新。 */
export function getComponentDownloads(
  component: string,
  version?: string,
): Promise<ComponentDownloads> {
  const params = new URLSearchParams()
  if (version) params.set('version', version)
  const query = params.toString()
  return request<ComponentDownloads>(
    `/api/components/${encodeURIComponent(component)}/downloads${query ? `?${query}` : ''}`,
  )
}

export interface ApiProbe {
  id: string
  label: string
  covers: string
  url: string
  status: 'ok' | 'warning' | 'unavailable' | 'not_configured' | 'not_verified'
  latency_ms: number
  detail: string
  checked_at_ms: number
}

/** 管理面聚合器：探活结果 + OpenAPI（接口清单的唯一真源）。 */
export interface ApiStatus {
  enabled: boolean
  listen_addr?: string | null
  base_url?: string | null
  credentials_enabled: boolean
  /** 文档字段名（第一个角色）；`required_roles` 是完整列表。 */
  required_role?: string
  required_roles: string[]
  checked_at_ms: number
  interfaces: ApiProbe[]
  openapi: unknown
}

export interface SelfCheckResult {
  id: string
  label: string
  method: string
  path: string
  expect: number
  http_status: number | null
  /** `null` = 跳过（例如没有样机），不是失败。 */
  ok: boolean | null
  latency_ms: number
  detail: string
  body?: unknown
  body_truncated?: boolean
}

export interface SelfCheckResponse {
  enabled: boolean
  checked_at_ms: number
  listen_addr?: string | null
  base_url?: string | null
  required_role?: string
  required_roles?: string[]
  /** 本次回环调用使用哪把令牌：页面填写的 `provided`，还是当前登录令牌 `login`。 */
  token_source?: 'provided' | 'login'
  results: SelfCheckResult[]
}

/** 探活 + OpenAPI：页面只打管理面，不直连业务 listener。 */
export function getApiStatus(): Promise<ApiStatus> {
  return request<ApiStatus>('/api/api-status')
}

/** 主动自检：只收被验证的令牌，调哪几条由服务端写死。 */
export function runSelfCheck(token?: string): Promise<SelfCheckResponse> {
  return request<SelfCheckResponse>('/api/api-self-check', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(token ? { token } : {}),
  })
}

/**
 * 校验一串令牌能不能读管理面。
 *
 * ctrl 没有单独的登录端点：拿 `/api/targets` 当探针（只读、不回声凭据）。
 * 成功才会把令牌存进 `sessionStorage`。
 */
export async function authenticate(token: string): Promise<void> {
  const response = await fetch('/api/targets', {
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    credentials: 'same-origin',
  })
  if (response.ok) return
  let code = `http_${response.status}`
  let message = response.statusText || '令牌不可用'
  try {
    const payload = (await response.json()) as { error?: { code?: string; message?: string } }
    code = payload.error?.code ?? code
    message = payload.error?.message ?? message
  } catch {
    // 非 JSON 就保留状态码文案。
  }
  throw new ApiError(response.status, code, message)
}
