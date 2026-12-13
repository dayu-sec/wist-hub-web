import { defineConfig, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'

// 开发态把管理面代理到 `warp-hub-ctrl`；容器里由 nginx 做同样的反代（见 nginx.conf）。
//
// 两种用法：
//   1. 源码：`VITE_CONSOLE_API_TARGET` 指本机 `warp-hub-ctrl`（默认 127.0.0.1:19300）；
//   2. 令牌：`VITE_CONSOLE_DEV_TOKEN` 只在页面**没带** `Authorization` 时补，
//      所以令牌输入框 / 401 这些路径在 dev 里仍然是真的。
const apiTarget = process.env.VITE_CONSOLE_API_TARGET ?? 'http://127.0.0.1:19300'
const devToken = process.env.VITE_CONSOLE_DEV_TOKEN ?? ''
const port = Number(process.env.VITE_CONSOLE_DEV_PORT ?? 5176)

const proxy = (target: string): ProxyOptions => ({
  target,
  changeOrigin: true,
  secure: !target.startsWith('https://'),
  configure: (server) => {
    server.on('proxyReq', (outgoing, incoming) => {
      if (!devToken || incoming.headers.authorization) return
      outgoing.setHeader('authorization', `Bearer ${devToken}`)
    })
  },
})

export default defineConfig({
  plugins: [react()],
  // 版本号来自 Dockerfile 的 `ARG APP_VERSION`（`VITE_APP_VERSION`）；本地构建回落 dev。
  define: {
    __APP_VERSION__: JSON.stringify(process.env.VITE_APP_VERSION ?? 'dev'),
  },
  server: {
    port,
    proxy: {
      '/api': proxy(apiTarget),
      '/healthz': proxy(apiTarget),
    },
  },
})
