import { useState } from 'react'
import { ApiError, deleteSource } from '../api'
import { deleteConfirmMatches } from '../source'

interface Props {
  component: string
  onClose: () => void
  onDeleted: () => void
}

/** 删除源：两步确认，第二步必须完整输入源名。只删订阅配置，不删已分发产物与账本。 */
export function DeleteSourceDialog({ component, onClose, onDeleted }: Props) {
  const [step, setStep] = useState<1 | 2>(1)
  const [confirmName, setConfirmName] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const nameMatches = deleteConfirmMatches(confirmName, component)

  async function handleDelete() {
    if (!nameMatches || deleting) return
    setDeleting(true)
    setError(null)
    try {
      await deleteSource(component, confirmName.trim())
      onDeleted()
    } catch (err) {
      setError(err instanceof ApiError ? `${err.message}（${err.code}）` : String(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div
      className="modal-scrim"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !deleting) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={`删除源 ${component}`}>
        {step === 1 ? (
          <>
            <div className="modal__header">
              <h2 className="modal__title">
                删除源 <code>{component}</code>？
              </h2>
              <span className="modal__step">第 1 / 2 步</span>
            </div>
            <p className="modal__body">
              删除后该源不再参与轮询与分发；已同步到目标的镜像和 Release 包不会删除，历史账本也会保留。
            </p>
            <div className="modal__actions">
              <button
                type="button"
                className="button button--ghost button--sm"
                onClick={onClose}
                disabled={deleting}
              >
                取消
              </button>
              <button
                type="button"
                className="button button--danger button--sm"
                onClick={() => setStep(2)}
              >
                继续删除
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="modal__header">
              <h2 className="modal__title">再次确认删除</h2>
              <span className="modal__step">第 2 / 2 步</span>
            </div>
            <p className="modal__body">
              请输入源名 <code>{component}</code> 以确认删除。此操作不可撤销。
            </p>
            <label className="form-field">
              <span>源名</span>
              <input
                className="input"
                value={confirmName}
                onChange={(event) => setConfirmName(event.target.value)}
                placeholder={component}
                autoFocus
                spellCheck={false}
                autoComplete="off"
                disabled={deleting}
              />
            </label>
            {error ? <p className="inline-error">{error}</p> : null}
            <div className="modal__actions">
              <button
                type="button"
                className="button button--ghost button--sm"
                onClick={onClose}
                disabled={deleting}
              >
                取消
              </button>
              <button
                type="button"
                className="button button--danger button--sm"
                onClick={() => void handleDelete()}
                disabled={!nameMatches || deleting}
              >
                {deleting ? '删除中…' : '确认删除'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
