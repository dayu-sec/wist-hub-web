# CHANGELOG

## 0.1.0-alpha.2 · 2026-12-13

### 变更（管理面 / 开放面分开展示）

- 「接口自检」页明确标成**管理面**清单；新增「开放面」卡片，渲染 ctrl `/api/meta` 里
  的 `open` 视图（独立监听、`download` 角色、`resources.components` 范围）。
- 与 ctrl `v0.1.0-alpha.2` 配套：`/healthz` 现在要令牌，登录前的状态探测按 401 处理。

## 0.1.0 · 2026-12-01

### 新增（P1：对象存储地址）

- `GET /api/storages`：返回 `kind / region / bucket / prefix / endpoint / has_credentials`，
  **不回声 `secret_id` / `secret_key`**。
- `/api/components/{component}/downloads` 的包项新增 `provider / region / endpoint / bucket / prefix`
  与 `access_token`（短期预签名 URL，`access_token_type = "presigned_url"`）。
- 源详情下载卡片展示存储端点与桶/前缀。

### 新增（P1：接口自检页）

- 新增导航「接口自检」：渲染 ctrl 的 `GET /api/meta` 清单，不维护第二份接口文档。
- 浏览器定期真实探测：内部接口 30s；GitHub / registry 外部接口 5min；
  写接口与需要具体文件的 `/api/downloads/...` 不自动探测；支持「立即检测全部」。
- 4xx 中的 `version_required` / `run_not_found` / `artifact_not_found` /
  `source_not_found` 按可达处理，`401` / `5xx` 算失败。

### 新增（P1：下载地址）

- 源详情新增**下载地址**卡片：镜像引用（源 + 各目标）与 Release 包签名 URL；
  签名 URL 默认 300s 过期，稳定链接 `/api/downloads/...` 每次重新签名。
- 数据来自 `GET /api/components/{component}/downloads`；镜像状态/digest 取最近一次 run，
  包来自 `hub_object`（只展示 `ok` / `skipped`）。

### 新增（P1：源详情与制品探测）

- 「订阅的源」行可点击（或点「详情」）进入 `#/targets/<component>`：
  源配置、最近一次分发与逐目标进度、历史分发。
- `GET /api/sources/{component}/artifacts` best-effort 探测：镜像 `tags/list`（最新 30 个）+ 
  GitHub Releases/assets（最近 10 个）。两边独立失败，页面分别展示错误；可手动「重新探测」。

### 新增（P1：运行期添加源）

- 「目标与源 → 订阅的源」卡片右上角新增**添加源**：**只填一个 GitHub 仓库**
  （`owner/repo` 或 `https://github.com/owner/repo`），组件名、`ghcr.io/<owner>/<repo>` 镜像地址、
  Release 包开关由 ctrl 自动推导。`#/targets?add=1` 可直接展开。
- 提交走 `POST /api/sources`：成功后自动刷新清单与总览矩阵；409/400/401 的错误原样展示。
- 私有源凭据提示放在 `<配置名>.d/<component>.toml` 里补，不在表单里收明文。

### 新增（P1：只读控制台）

- 页面：**总览**（组件 × 云矩阵，取每个组件最近一次分发）、**同步记录**（最近 50 条，按组件 / 状态筛选）、
  **同步详情**（逐目标层 / 字节进度、digest 判等、错误、逐层 attempts；进行中的 run 每 5 秒刷新）、
  **目标与源**（`[[targets]]` / `[[sources]]`；不回声凭据）。
- 数据只来自 `warp-hub-ctrl` 管理面：`GET /healthz`、`GET /api/syncs`、`GET /api/syncs/{id}`、`GET /api/targets`。
- 鉴权：`[server] token`，只存 `sessionStorage`；任何 401 清令牌并回到令牌入口。
  后续换 `wist-cred` 时入口与 401 广播不变。
- 与 `wist-field-web` 同一套设计令牌 / 字体 / 外壳（左侧导航 + 顶部状态条 + 深浅主题）。
- 构建与部署：Vite 静态产物 + nginx；`/api` 与 `/healthz` 反代到 `warp-hub-ctrl:19300`。
- 纯函数单测（`npm test`，Node 自带 test runner）：字节单位、digest 截断、进度百分比、状态色。
