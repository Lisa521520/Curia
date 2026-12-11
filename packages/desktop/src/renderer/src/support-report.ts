// Modified for Curia; see MODIFICATIONS.md.
import { PROJECT_GITHUB_URL } from '@antumi/protocol'

const HIDDEN = '[redacted]'
const HIDDEN_PATH = '[redacted-path]'

// A selected error may contain private file names, home directories, or mounted
// workspaces. Keep its error category but do not transmit those absolute paths.
// Ordinary HTTP(S) URLs are not filesystem paths.
const LOCAL_PATH_PREFIX = String.raw`(?:file(?::|%3a)(?:/{2,}|(?:%2f){2,})|[a-z](?::|%3a)(?:[\\/]|%5c|%2f)|\\{2,}|(?:%5c){2,}|~[\\/]|/(?=[^/\s])|\\/|%2f)`
const QUOTED_PATH = new RegExp(String.raw`(["'\x60])(?:${LOCAL_PATH_PREFIX}|//(?=[^/\s]+/))[^\r\n]*?\1`, 'gi')
const LOCAL_PATH = new RegExp(String.raw`(^|[\s"'\x60([{<,=:;，：；（【《\u3400-\u9fff])${LOCAL_PATH_PREFIX}`, 'i')
const FORWARD_UNC_PATH = /(^|[\s"'\x60([{<,=;，：；（【《\u3400-\u9fff])\/\/(?=[^/\s]+\/)/
const ERROR_CODE = /\b(?:E(?:ACCES|PERM|NOENT|ISDIR|NOTDIR|EXIST|NOSPC|LOOP|IO|BUSY|TIMEDOUT|CONNREFUSED|CONNRESET|ADDRINUSE|HOSTUNREACH|PIPE|INVAL|NOTEMPTY|ROFS|MFILE|NAMETOOLONG)|ERR_(?:MODULE_NOT_FOUND|INVALID_ARG_VALUE|INVALID_ARG_TYPE|ACCESS_DENIED|REQUIRE_ESM|STREAM_DESTROYED|ABORTED))\b/g

function redactLocalPaths(text: string): string {
  return text.split(/\r?\n/).map((line) => {
    const quoted = line.replace(QUOTED_PATH, (_match, quote: string) => `${quote}${HIDDEN_PATH}${quote}`)
    // An unquoted path may contain spaces or punctuation. Conservatively withhold
    // the path and the rest of that line, retaining recognizable error codes.
    const paths = [LOCAL_PATH.exec(quoted), FORWARD_UNC_PATH.exec(quoted)].filter((match): match is RegExpExecArray => match !== null)
    const match = paths.sort((a, b) => a.index - b.index)[0]
    if (!match) return quoted
    const start = match.index + (match[1]?.length ?? 0)
    const kept = quoted.slice(0, start)
    const codes = [...new Set(quoted.slice(start).match(ERROR_CODE) ?? [])].filter((code) => !kept.includes(code))
    return kept + HIDDEN_PATH + (codes.length ? ` (${codes.join(', ')})` : '')
  }).join('\n')
}

export function githubIntegrationIssueUrl(kind: 'source' | 'agent', locale: string): string {
  const zh = locale === 'zh-CN'
  const source = kind === 'source'
  const title = zh
    ? source ? '来源接入请求：' : 'Agent 接入请求：'
    : source ? 'Task source integration request: ' : 'Agent integration request: '
  const body = zh
    ? `## ${source ? '任务来源' : 'Agent'}名称\n\n## 官方网站或项目地址\n\n## 使用场景\n<!-- 你希望在 Curia 中如何使用它？ -->\n\n## 相关文档\n<!-- 如有 API、CLI 或协议文档，请附上链接。 -->\n`
    : `## ${source ? 'Task source' : 'Agent'} name\n\n## Official website or repository\n\n## Use case\n<!-- How would you like to use it in Curia? -->\n\n## Documentation\n<!-- Link API, CLI or protocol documentation, if available. -->\n`
  return `${PROJECT_GITHUB_URL}/issues/new?${new URLSearchParams({ title, body })}`
}

// Reports contain the selected error only, never settings, conversation history or logs.
export function supportError(text: string): string {
  const redacted = text.slice(0, 64_000)
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, HIDDEN)
    .replace(/\b(?:Bearer|Basic)\s+[A-Za-z0-9+/_.=~-]+/gi, HIDDEN)
    .replace(/((?:authorization|(?:set-)?cookie)\s*["']?\s*[:=]\s*)[^\r\n]+/gi, `$1${HIDDEN}`)
    .replace(/(\b(?:[\w-]*(?:token|password|passwd|secret|api[-_]?key|credential)[\w-]*)["']?\s*[:=]\s*)("[^"\r\n]*"|'[^'\r\n]*'|[^\s&,;}]+)/gi, `$1${HIDDEN}`)
    .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, `$1${HIDDEN}@`)
    .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abeoprs]-[A-Za-z0-9-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{30,}|eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/g, HIDDEN)
  return redactLocalPaths(redacted).slice(0, 8_000)
}

export function supportReport(error: string, version: string | null, platform: string, locale: string): string {
  return [`Curia: ${version ?? 'unknown'}`, `OS: ${platform}`, `Language: ${locale}`, ...(error ? ['', supportError(error)] : [])].join('\n')
}

// Keep the encoded URL short enough for browsers and GitHub, including non-ASCII errors.
export function githubIssueUrl(report: string, error: string, locale: string): string {
  const zh = locale === 'zh-CN'
  const summary = Array.from(supportError(error).split('\n')[0]?.trim() ?? '').slice(0, 100).join('')
  const chars = Array.from(supportError(report))
  const urlFor = (length: number) => {
    const truncated = length < chars.length ? (zh ? '\n\n（错误信息已截短，可从 Curia 复制完整问题信息后补充。）' : '\n\n(Error shortened. Copy the full problem details from Curia to add them here.)') : ''
    // This field's id belongs to bug_report.yml; GitHub passes it through the chooser too.
    const params = new URLSearchParams({ environment: chars.slice(0, length).join('') + truncated })
    if (error) {
      params.set('template', 'bug_report.yml')
      params.set('title', summary || (zh ? '问题反馈' : 'Bug report'))
    }
    return `${PROJECT_GITHUB_URL}/issues/new${error ? '' : '/choose'}?${params}`
  }
  const full = urlFor(chars.length)
  if (full.length <= 7_500) return full
  let low = 0
  let high = chars.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (urlFor(mid).length <= 7_500) low = mid
    else high = mid - 1
  }
  return urlFor(low)
}
