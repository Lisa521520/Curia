import { credentialParts } from '@antumi/protocol'

// Keep the model's useful diagnostic, stripping credentials before splitting it
// into a reason and detail, or forwarding it to console-capable error formatters.
export function failureDetail(raw: string) {
  const scrubbed = credentialParts(raw).map(part => part.kind === 'text' ? part.text : '[…]').join('')
  return scrubbed
    .replace(/(\b(?:authorization|proxy-authorization|x-api-key|api[_-]?key|set-cookie|cookie)["']?\s*[:=]\s*)[^\r\n]+/gi, '$1[…]')
    .replace(/\bBearer[ \t]+[^\s"']+/gi, 'Bearer […]')
    .split(/\r?\n/).filter(line => !/^\s*at (?:async )?\S+.*:\d+:\d+\)?\s*$/.test(line)).join('\n').trim()
}

// Hints only for recognizable service diagnostics. Never retry or change the
// selected account, model, provider or permissions based on error prose.
export function failureHint(detail: string) {
  const summary = detail.slice(0, 2048)
  if (/\b(?:rate[_ -]?limit(?:ed|_exceeded)?|usage[_ -]?limit|insufficient[_ -]quota|quota[_ -]exceeded|too many requests|(?:HTTP|status)[: ]+429)\b|额度已用完|请求过于频繁/i.test(summary)) return 'Parallel.checkQuota'
  if (/\b(?:auth-failed|invalid[_ -]api[_ -]key|unauthorized|not logged in|authentication[_ -]error|(?:HTTP|status)[: ]+401)\b|请先登录|登录已过期/i.test(summary)) return 'Parallel.checkLogin'
  if (/\b(?:model[_ -]not[_ -]found|model[_ -]unavailable|unsupported[_ -]model|invalid[_ -]model|model .{1,100} does not exist)\b|模型不存在|模型不可用/i.test(summary)) return 'Parallel.checkModel'
  if (/\b(?:ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|fetch failed|network[_ -]error|dns-error|tls-error)\b/i.test(summary)) return 'Parallel.checkNetwork'
  if (/^(?:command-not-found|agent-not-installed|dsh-cli-missing|dsh-runtime-missing|agent-lost|daemon-unavailable)\b/i.test(summary)) return 'Parallel.checkAgent'
  return null
}
