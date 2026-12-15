import { useEffect, useRef, useState } from 'react'

interface Props {
  value: string
  label?: string
  title?: string
}

/** 复制一段文本到剪贴板，并在按钮上短暂反馈成功 / 失败。 */
export function CopyButton({ value, label = '复制', title }: Props) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  async function copy() {
    let ok = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value)
        ok = true
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = value
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        ok = document.execCommand('copy')
        document.body.removeChild(textarea)
      }
    } catch {
      ok = false
    }
    setState(ok ? 'copied' : 'failed')
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 1600)
  }

  return (
    <button
      type="button"
      className="button button--sm button--ghost copy-button"
      onClick={() => void copy()}
      title={title ?? value}
    >
      {state === 'copied' ? '已复制' : state === 'failed' ? '复制失败' : label}
    </button>
  )
}
