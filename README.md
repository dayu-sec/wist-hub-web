# warp-hub-web

`warp-hub` 套件的**只读控制台**（P1，未实现）。

## 计划形态

- 与 `wist-field-web` 同一套栈：React + Vite；令牌走 `wist-cred-peer` 同一契约。
- 数据只来自 `warp-hub-ctrl` 的管理面（不直连任何 registry，不持云端凭据）：
  - `GET /api/targets` —— 目标云清单与「有没有配凭据」；
  - `GET /api/syncs` —— 最近分发的状态、源/目标 digest、字节数、卡在哪一层。
- 目标页面：
  1. **版本矩阵**：组件 × 云，一眼看出哪个版本在哪个云已就绪、digest 是否一致；
  2. **一次同步的详情**：逐层进度、失败原因（auth / 网络 / 配额）、重试入口；
  3. **口径提示**：零记录 ≠ 故障（未登记 / 未分发 / 已跳过要分清）。

## 依赖

- `warp-hub-ctrl` 的管理面契约（见其 README 与设计稿 §7）。
- 凭据：只放 `warp-hub-web` 自己的访问令牌，不出现 TCR / ghcr 的任何凭据。

## 设计

需求与方案见 [`../warp-hub-ctrl/docs/artifact-and-image-distribution.md`](../warp-hub-ctrl/docs/artifact-and-image-distribution.md)。
