# wist-hub-web

`wist-hub` 套件的**只读控制台**：把一个组件的最新制品在每朵云上的状态、一次同步卡在哪一层，
放在一个页面里。

- 后端：`wist-hub-ctrl` 的管理面（浏览器只跟它说话，不直连任何 registry）
- 部署：`wist-hub-stack`（香港主机；管理面只绑回环 / VPN，见设计稿 §11.1）
- 设计：`../wist-hub-ctrl/docs/artifact-and-image-distribution.md`

## 页面

| 页面 | 数据源 | 说明 |
|---|---|---|
| 总览 | `GET /healthz`、`GET /api/targets`、`GET /api/syncs`、`GET /api/syncs/{id}` | 组件 × 云矩阵：每个组件取**最近一次分发**，逐目标显示状态与 digest 是否一致 |
| 同步记录 | `GET /api/syncs` | 最近 50 次分发；按组件 / 状态筛选，点行进入详情 |
| 同步详情 | `GET /api/syncs/{id}` | 每个目标的逐层 / 字节进度、digest 判等、错误；逐层 attempts。进行中的 run 每 5 秒自动刷新 |
| 目标 | `GET /api/targets` | `[[targets]]` 清单与配套对象存储；**不回声任何凭据** |
| 订阅 | `GET /api/targets`、`POST /api/sources`、`DELETE /api/sources/{component}`、`PUT /api/sources/{component}` | `[[sources]]` 清单；**不回声任何凭据**。右上角可**添加源**（只填 GitHub 仓库），行内可删除 / 进入详情。源详情：`GET /api/sources/{component}/artifacts`、`GET /api/components/{component}/downloads`（配置、最近分发与目标进度、历史、镜像 tag、GitHub Release 资产、下载地址） |
| 接口自检 | `GET /api/meta` + 各只看不写接口 | 接口清单来自 ctrl，不在前端维护第二份；内部接口每 30s、外部接口每 5min 在浏览器里真实探测，写接口不探测 |

**口径**：零记录 ≠ 故障。「未分发」是账本里没有记录；「已跳过」是目标端 HEAD 命中（零上传），
这是正常结果。失败不会自动重试，需要人工在 ctrl 侧重新触发 `sync`。

## 鉴权

- 管理面令牌来自 `wist-hub-ctrl` 的 `[server] token`（`Authorization: Bearer …`）。
- 令牌只放 `sessionStorage`，关标签页即失效；任何 401 都会清掉并回到令牌入口。
- 目前没有 `wist-cred` 接入；后续换成 cred 签发的令牌时，入口与 401 广播不用改。

## 本地开发

```bash
npm install

# 1) 纯源码：代理到本机 wist-hub-ctrl（默认 127.0.0.1:19300）
npm run dev

# 2) 指到站点栈（https + 自签证书时自动放宽校验）
VITE_CONSOLE_API_TARGET=https://127.0.0.1:8443 npm run dev

# 3) dev 令牌：只在请求没带 Authorization 时补，令牌输入框 / 401 路径仍然是真的
VITE_CONSOLE_DEV_TOKEN=... npm run dev
```

`VITE_CONSOLE_DEV_PORT` 改端口（默认 5176）。

```bash
npm test             # 纯函数单测（node --test，Node ≥ 24 直接跑 .ts）
```

## 构建

```bash
npm run build        # tsc --noEmit && vite build → dist/
```

镜像与 `wist-field-web` 同构：node 构建 → nginx 静态托管；`nginx.conf` 把 `/api` 与 `/healthz`
反代到 `wist-hub-ctrl:19300`。

## 与 ctrl 的契约

```text
GET /healthz
     → { status, version, ledger, targets, sources, poller: { enabled, interval_secs } }

GET /api/targets
     → { targets: [{ name, registry, namespace, insecure, has_credentials }],
         sources: [{ component, image }] }

GET /api/syncs
     → { runs: [RunSummary] }        # 最近 50 条，按 started_at 倒序

GET /api/syncs/{id}
     → { run: RunSummary,
         targets: [{ target, state, target_digest, blobs_total, blobs_done,
                     bytes_total, bytes_done, error, updated_at }],
         blobs:   [{ target, digest, size, state, attempts, updated_at }] }

POST /api/sources
     { repo }                       # owner/repo 或 GitHub URL
     → 201 { source: { component, image, releases }, sources: [{ component, image }], notes: [] }
     409 source_exists / 400 invalid_source / 500 config_write_failed

GET /api/sources/{component}/artifacts
     → { component,
         image: { registry, repository, image, tags: [], error },
         releases: [{ tag_name, draft, published_at, assets: [...] }],
         release_error }
     只读探测：registry tags/list + GitHub Releases/assets；两边独立失败

GET /api/components
     → { components: [{ component, image, releases, latest_version, latest_state, latest_at }] }

GET /api/meta
     → { version, endpoints: [{ method, path, summary, auth, probe, external?, write? }] }

GET /api/components/{component}/downloads?version=&expires=
     → { component, version, expires_in,
         images:   [{ target, reference, state, digest }],
         packages: [{ storage, file, size, sha256, download_path, url, expires_at,
                      provider, region, endpoint, bucket, prefix,
                      access_token_type: "presigned_url", access_token }] }

GET /api/storages
     → { storages: [{ name, kind, region, bucket, prefix, endpoint, has_credentials }] }

GET /api/downloads/{component}/{version}/{file}?storage=&expires=
     → 302 Location: 现签的 GET URL
```

存储地址与访问令牌：`GET /api/storages` 给 `endpoint / bucket / prefix`；
包下载的**访问令牌**是 `packages[].access_token`（短期预签名 URL），
**不下发 secret_id / secret_key**。

`repo` 写法会自动推导：组件名 = 仓库名，镜像 = `ghcr.io/<owner>/<repo>`，
Release 包在 ctrl 配了 `[github] token` + target 下的 `[targets.storage]` 时自动开启（否则 `notes` 说明原因）。

`RunSummary`：`{ id, component, version, source_digest, state, actor, error_code, message, started_at, finished_at }`。
状态闭集：`pending / running / ok / failed / skipped`（blob 行是 `uploaded / skipped`）。

「添加源」写到 ctrl 的 `<配置名>.d/<component>.toml`（0600，主配置同级），立即生效、重启后仍在；
例如 `conf/sync-hub.toml` → `conf/sync-hub.d/<component>.toml`。
只填 GitHub 仓库即可，镜像地址与 Release 开关由 ctrl 推导。
源详情页还会展示**下载地址**：镜像引用（源 + 各目标）与 Release 包签名 URL；
签名 URL 默认 300s 过期，稳定链接是 `/api/downloads/...`（每次重新签名）。
目标云仍在 ctrl 的 `[[targets]]` 里手工维护。
