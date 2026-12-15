import type { TargetsResponse } from '../api'
import { Badge, Empty } from '../components/ui'

interface Props {
  topology: TargetsResponse | null
}

export function TargetsPage({ topology }: Props) {
  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__row">
          <div>
            <h1 className="page-title">目标</h1>
            <p className="page-summary">
              管理面只回报名字与非敏感字段，<strong>不回声任何凭据</strong>。
              「已配置凭据」只表示配置里填了用户名，不代表这次推送一定成功。
            </p>
          </div>
        </div>
      </header>

      <main className="page-main">
        <section className="block">
          <div className="card">
            <div className="card__header">
              <div>
                <h2 className="card__title">目标云</h2>
                <p className="card__subtitle">
                  来自 <code>[[targets]]</code>。目标仓库名 = <code>namespace/&lt;源仓最后一段&gt;</code>；
                  对象存储是该 target 的子项 <code>[targets.storage]</code>。
                </p>
              </div>
            </div>

            {!topology || topology.targets.length === 0 ? (
              <Empty title="还没有配置目标" hint="在 wist-hub-ctrl.toml 的 [[targets]] 里登记。" />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>名字</th>
                      <th>registry</th>
                      <th>namespace</th>
                      <th>对象存储</th>
                      <th>凭据</th>
                      <th>TLS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topology.targets.map((target) => (
                      <tr key={target.name}>
                        <td>
                          <span className="cell-strong">{target.name}</span>
                        </td>
                        <td className="cell-mono">{target.registry}</td>
                        <td className="cell-mono">{target.namespace || '（沿用源仓）'}</td>
                        <td>
                          {target.storage ? (
                            <>
                              <span className="cell-strong">
                                {target.storage.kind.toUpperCase()} · {target.storage.bucket}
                              </span>
                              <span className="cell-sub cell-mono">
                                {target.storage.endpoint}
                                {target.storage.prefix ? `/${target.storage.prefix}` : ''}
                              </span>
                            </>
                          ) : (
                            <span className="cell-sub">只发镜像</span>
                          )}
                        </td>
                        <td>
                          {target.has_credentials ? (
                            <Badge tone="green">已配置</Badge>
                          ) : (
                            <Badge tone="amber">未配置</Badge>
                          )}
                        </td>
                        <td>
                          {target.insecure ? (
                            <Badge tone="red">跳过校验</Badge>
                          ) : (
                            <Badge tone="gray">默认校验</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
