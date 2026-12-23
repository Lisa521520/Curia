import { expect, it } from 'vitest'
import { confirmsBeforeClosing } from './terminal-close'

it('asks before closing a command that is still running', () => {
  expect(confirmsBeforeClosing({ command: 'npm run dev -- --host', exited: false })).toBe(true)
  expect(confirmsBeforeClosing({ command: 'npm run dev -- --host' })).toBe(true)
})

it('closes ended commands and plain shells directly', () => {
  expect(confirmsBeforeClosing({ command: 'npm run build', exited: true })).toBe(false)
  expect(confirmsBeforeClosing({ command: null })).toBe(false)
  expect(confirmsBeforeClosing({})).toBe(false)
})
