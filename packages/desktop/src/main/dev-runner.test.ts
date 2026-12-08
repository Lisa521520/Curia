import { expect, it } from 'vitest'
import { validDevRunnerRequest } from './dev-runner'

it('accepts only development-runner API methods and paths', () => {
  expect(validDevRunnerRequest('/dev-runner/api/status', 'GET', undefined)).toBe(true)
  expect(validDevRunnerRequest('/dev-runner/api/projects/test/start', 'POST', '{}')).toBe(true)
  expect(validDevRunnerRequest('/dev-runner/api/projects/test', 'DELETE', undefined)).toBe(true)
  expect(validDevRunnerRequest('/dev-runner/api/status', 'POST', undefined)).toBe(false)
  expect(validDevRunnerRequest('https://example.invalid/dev-runner/api/status', 'GET', undefined)).toBe(false)
  expect(validDevRunnerRequest('/dev-runner/api/../../status', 'GET', undefined)).toBe(false)
  expect(validDevRunnerRequest('/dev-runner/api/status', 'GET', 123)).toBe(false)
})
