import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('独立 CLI 在空目录挑战关卡、验证回放并提供 SDK', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'switch-cli-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const game = fileURLToPath(new URL('../dist/cli/index.js', import.meta.url))
  const call = (...args: string[]) =>
    execFileSync(process.execPath, [game, 'run', ...args], {
      cwd,
      encoding: 'utf8',
      timeout: 15000,
    })
  call('solve', '--map', '1', '--solver', 'sprint', '--out', 'replay.json')
  const report = JSON.parse(call('replay', 'replay.json'))
  assert.equal(report.valid, true)
  assert.equal(report.map, '930bf5590f91dda7')
  assert.equal(JSON.parse(readFileSync(join(cwd, 'replay.json'), 'utf8')).mode, 'solo')
  assert.match(call('sdk'), /export function simulate/)
  assert.equal(
    JSON.parse(call('batch', '--map', '1', '--map', '2', '--solver', 'sprint')).length,
    2,
  )
})
