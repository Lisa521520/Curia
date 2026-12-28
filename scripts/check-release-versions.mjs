#!/usr/bin/env node
// Release preflight: the desktop app, core and daemon are bumped together (docs/RELEASING.md).
import { appVersion, releaseVersionProblem, repoRoot } from './release-policy.mjs'

const problem = releaseVersionProblem(repoRoot)
if (problem) {
  process.stderr.write(`[Curia] ${problem}\n`)
  process.exitCode = 1
} else {
  process.stdout.write(`[Curia] release versions agree: ${appVersion(repoRoot)}\n`)
}
