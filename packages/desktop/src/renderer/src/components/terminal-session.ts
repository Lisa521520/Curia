import type { RpcConnection } from '@antumi/protocol'
import type { Terminal } from '@xterm/xterm'
import { t } from '../i18n'

const ignore = () => {}
type Output = { offset: number; data: string }
// Where the last attach left the terminal, so a reattach resumes after what is already on screen,
// and whether it already reported the session's end so a reattach does not print that note again.
export type TerminalReplayProgress = { offset: number; ended?: boolean }

// The attach snapshot and live events overlap; each character is written only once. A reattach starts
// from the offset the previous stream rendered to, so the daemon's retained buffer is not replayed
// over scrollback the retained surface still shows. If the buffer was cut off meanwhile, the server
// starts at its new bufferStart and only that gap is lost, never written twice.
function bufferedOutput(term: Pick<Terminal, 'write'>, fromOffset: number, progress?: TerminalReplayProgress) {
  let attached = false
  let cursor = fromOffset
  const queued: Output[] = []
  const writeAt = ({ offset, data }: Output) => {
    const skip = Math.max(0, cursor - offset)
    if (skip >= data.length) return
    term.write(data.slice(skip))
    cursor = offset + data.length
    if (progress) progress.offset = cursor
  }
  return {
    data: (event: Output) => { if (attached) writeAt(event); else queued.push(event) },
    attach: (buffer: Output) => {
      writeAt(buffer)
      queued.sort((a, b) => a.offset - b.offset).forEach(writeAt)
      queued.length = 0
      attached = true
    }
  }
}

export function attachTerminalSession({ rpc, term, sessionId, sendSize, fromOffset = 0, progress }: {
  rpc: RpcConnection
  term: Pick<Terminal, 'write'>
  sessionId: string
  sendSize: () => void
  // The next offset to render from; 0 on a new surface (the first attach replays the full buffer).
  fromOffset?: number
  // Updated as output is written, for the next attach after a reconnect.
  progress?: TerminalReplayProgress
}) {
  let disposed = false
  const output = bufferedOutput(term, fromOffset, progress)
  const stopData = rpc.on('sessions.data', (event) => {
    if (event.sessionId === sessionId && !disposed) output.data(event)
  })
  const stopExit = rpc.on('sessions.exit', (event) => {
    if (event.sessionId === sessionId && !disposed) {
      term.write(t('SessionTerminal.2mProcessExitedCode0m', { value1: event.exitCode }))
      if (progress) progress.ended = true
    }
  })
  void rpc.call('sessions.attach', { sessionId, fromOffset }).then(({ buffer, bufferStart, exited }) => {
    if (disposed) return
    output.attach({ offset: bufferStart, data: buffer })
    if (exited) {
      // The retained surface may already have shown the exit; report the end once per surface.
      if (!progress?.ended) {
        term.write(t('SessionTerminal.2mSessionEnded0m'))
        if (progress) progress.ended = true
      }
    } else sendSize()
  }).catch((error: unknown) => {
    term.write(t('SessionTerminal.cannotConnectToSession', { value1: error instanceof Error ? error.message : String(error) }))
  })
  return () => {
    disposed = true
    stopData()
    stopExit()
    void rpc.call('sessions.detach', { sessionId }).catch(ignore)
  }
}
