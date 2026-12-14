import type { ReactNode } from 'react'

/**
 * 极轻量的代码高亮：只覆盖本页用到的 JSON 与 curl。
 * 不引 highlight.js / prism：体积不值，而且这里只有两种固定形态。
 */

const JSON_TOKEN =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}[\],])/g

export function highlightJson(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let last = 0
  let key = 0
  for (const match of text.matchAll(JSON_TOKEN)) {
    const index = match.index ?? 0
    if (index > last) nodes.push(text.slice(last, index))
    const [raw, string, colon, literal, number, punct] = match
    if (string !== undefined) {
      nodes.push(
        <span key={key++} className={colon ? 'tok-key' : 'tok-string'}>
          {string}
        </span>,
      )
      if (colon !== undefined) {
        nodes.push(
          <span key={key++} className="tok-punct">
            {colon}
          </span>,
        )
      }
    } else if (literal !== undefined) {
      nodes.push(
        <span key={key++} className="tok-literal">
          {literal}
        </span>,
      )
    } else if (number !== undefined) {
      nodes.push(
        <span key={key++} className="tok-number">
          {number}
        </span>,
      )
    } else if (punct !== undefined) {
      nodes.push(
        <span key={key++} className="tok-punct">
          {punct}
        </span>,
      )
    }
    last = index + raw.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

const CURL_TOKEN =
  /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(curl|wget)\b|((?:^|\s)--?[A-Za-z][\w-]*)|(\\\n)|\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g

export function highlightCurl(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let last = 0
  let key = 0
  for (const match of text.matchAll(CURL_TOKEN)) {
    const index = match.index ?? 0
    if (index > last) nodes.push(text.slice(last, index))
    const [raw, quoted, command, flag, continuation, method] = match
    const className = quoted
      ? 'tok-string'
      : command
        ? 'tok-command'
        : flag
          ? 'tok-flag'
          : continuation
            ? 'tok-punct'
            : method
              ? 'tok-method'
              : undefined
    if (className) {
      nodes.push(
        <span key={key++} className={className}>
          {raw}
        </span>,
      )
    } else {
      nodes.push(raw)
    }
    last = index + raw.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}
