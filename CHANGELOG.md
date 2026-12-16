# CHANGELOG

## [0.10.0-alpha] - 2026-12-16

### 新增（源分组与分级导航）

- 「订阅」改为分组列表页，点击分组进入组内源列表；支持新建分组、编辑分组说明与未分组入口。
- 组内可添加源、切换源归属组；源详情显示所属分组说明。
- 同步记录优先支持按分组筛选，组件筛选随所选分组收窄。

## [0.9.0-alpha] - 2026-12-15

### 新增（AI 阅读入口）

- 「接口清单」页底部新增独立「AI 阅读」卡片，展示匿名可读的 OpenAPI 地址并支持一键复制。

## [0.8.0-alpha] - 2026-12-15

### 新增（源详情自动加载与复制）

- 打开源详情自动读取最近的镜像 tag 与 Release 资产；保存源配置后同步刷新探测结果与下载地址。
- 下载地址新增「复制链接」，复制补全站点域名的稳定下载 URL；镜像引用新增「复制」按钮。

### 变更（布局与导航）

- 源详情顶部与镜像 / Release 卡片改为等高对齐。
- 左侧导航统一为两字标签：总览 / 同步 / 目标 / 订阅 / 接口；源详情返回按钮改为「返回订阅列表」。

## [0.7.0-alpha] - 2026-12-15

### 新增（页面拆分与筛选）

- 「目标与源」拆分为「目标」与「源」两个独立页面；旧 `#/targets/<component>` 与 `#/targets?add=1` 链接仍兼容。
- 源列表新增关键词搜索与 Release 同步方式筛选。

### 变更（删除入口与同步状态）

- 删除源入口从列表移到源详情页底部「危险区」。
- 目标 tag 冲突改为跳过展示（保留原 digest，琥珀提示），不再显示红色失败；手动同步结果使用中文状态文案。
- 发布流水线暂时屏蔽 TCR 镜像同步。

## [0.6.0-alpha] - 2026-12-15

### 新增（源删除与后台同步反馈）

- 源列表与源详情页支持删除源：两步确认，第二步必须完整输入源名后才调用删除接口。
- 手动同步改为后台任务轮询：卡片内显示后台执行中与完成结果（含 run 号、目标状态与跳过原因）；
  切换源时停止旧任务轮询，避免结果串页。

### 变更（接口自检与细节）

- API token 输入框明确提示「留空 = 当前登录令牌」；自检结果注明本次使用的令牌来源，
  填写 token 验证失败时明确提示未通过鉴权。
- 修复列表行按钮键盘事件冒泡误触发跳转。

## [0.5.0-alpha] - 2026-12-15

### 新增（源详情页与下载地址）

- 源配置支持编辑：仓库、registry、包含镜像 / 自动同步 Release 开关、凭据（留空不改）、存储范围；
  修改仓库时组件名默认跟随仓库名，可手动修改并重命名源。
- 镜像 / Release 包支持手动同步，结果（run 号、目标状态与跳过原因）直接显示在对应卡片内。
- 下载地址按 target 分 tab 展示镜像引用与 Release 包签名 URL；上游源镜像单独放在「源站」tab；
  进入页面自动加载已有版本的下载地址。
- 镜像 tag / Release 列表按 alpha / beta / stable 通道展示最近 3 个版本；纯 Release 源隐藏
  假镜像卡片与相关说明。

### 变更（表单与品牌）

- 修复复选框被全局 input 样式拉大的问题，源编辑 / 添加表单使用统一样式。
- 侧边栏 logo 与 favicon / apple-touch-icon / favicon.ico 统一为 WistHub 双向分发箭头徽章。

## [0.4.0-alpha] - 2026-12-14

### 变更（套件更名为 wist-hub）

- 包名、镜像、页面标题与品牌文案统一由 Warp Hub / `warp-hub-web` 改为 Wist Hub /
  `wist-hub-web`。
- 浏览器侧的本地存储键与事件名改为 `wist.hub.token` / `wist-hub:unauthorized` /
  `wistHubWeb.theme`。
- GitHub 仓库地址改为 `https://github.com/dayu-sec/wist-hub-web`。

## [0.3.0-alpha] - 2026-12-14

### 变更（接口清单按 target 展示下载地址）

- OpenAPI `target` 枚举渲染为下拉框；接口卡片头部常显「可选 target」集合，参数表与响应说明
  从折叠区移到默认可见。
- 随 ctrl 0.3.0 移除 `expires` 输入参数；curl 示例带上所选 target。

### 变更（表格与代码块可读性）

- 自检结果表改为摘要行 + 跨列详情；长路径 / 返回体按自然断点最多占两行，修复固定列宽与
  表格样式类名（`data-table` → `table`），不再挤压「期望」列。
- 调用基地址改为明确的只读样式；移除接口页多余的鉴权说明块。
- 自检返回体 JSON 与调用示例 curl 增加语法高亮（无第三方依赖）。
- 源详情页两排卡片等高、上下同宽对齐。

### 新增（测试）

- OpenAPI 渲染纯函数单测：枚举解析、path/query 拼接、curl 示例、基址缺省等。

## [0.2.0-alpha] - 2026-12-13

### 变更（接口清单：调用示例可填参数）

- 每张接口卡片的「调用示例」上方渲染参数输入（path / query，默认值取 schema）：
  填写后 curl 即时更新；path 参数没填仍显示 `<name>` 占位，query 非空才拼进 URL。
- query 默认值（如 `expires=300`）自动带上。

### 变更（接口清单改为文档的「一页式」呈现）

- 去掉页签：标题「接口清单」+ 服务端输出的 OpenAPI 版本。
- 首行：调用基地址（只读）+ API token（password / 显示）+ `N 个接口 / 令牌角色 / 凭据服务` 徽标。
- 鉴权说明由 spec + 状态生成（角色、`resources.components`、token 卫生）。
- 「执行自检」结果表：检查 / 方法·路径 / 期望 / 实际 / 耗时 / 返回体（details 展开）。
- 接口卡片：方法 + 路径 + 摘要，右侧「需要令牌 · 角色 X」，折叠「调用示例」（curl/参数/响应）。

### 变更（接口可用性页对齐 doc/api-display）

- 页面改成两个页签：**接口状态**（KPI + 服务端探活表 + 配置 + 主动自检）与
  **接口定义**（渲染服务端 OpenAPI 3.1：方法 / 路径 / 参数 / 响应 / curl）。
- 页面不再自己探业务接口，只打管理面 `GET /api/api-status`；接口清单不再手写。
- 自检令牌输入为 password + 显示/隐藏，只存组件内存（不写 storage / URL）。


### 变更（管理面 / 开放面分开展示）

- 「接口自检」页明确标成**管理面**清单；新增「开放面」卡片，渲染 ctrl `/api/meta` 里
  的 `open` 视图（独立监听、`download` 角色、`resources.components` 范围）。
- 与 ctrl `v0.2.0-alpha` 配套：`/healthz` 现在要令牌，登录前的状态探测按 401 处理。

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
- 数据只来自 `wist-hub-ctrl` 管理面：`GET /healthz`、`GET /api/syncs`、`GET /api/syncs/{id}`、`GET /api/targets`。
- 鉴权：`[server] token`，只存 `sessionStorage`；任何 401 清令牌并回到令牌入口。
  后续换 `wist-cred` 时入口与 401 广播不变。
- 与 `wist-field-web` 同一套设计令牌 / 字体 / 外壳（左侧导航 + 顶部状态条 + 深浅主题）。
- 构建与部署：Vite 静态产物 + nginx；`/api` 与 `/healthz` 反代到 `wist-hub-ctrl:19300`。
- 纯函数单测（`npm test`，Node 自带 test runner）：字节单位、digest 截断、进度百分比、状态色。
