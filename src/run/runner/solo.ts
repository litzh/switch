import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import {
  chmodSync,
  readFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execute, nodeArgs } from './kit/execute.ts'
import type { Level, Move } from '../game.ts'
import type { Replay } from '../judge.ts'
import { certify, solverMap } from '../publish.ts'

export type SolverOptions = {
  executor?: SolverExecutor
  timeoutMs: number
  baselineGame?: string
  signal?: AbortSignal
  stagingRoot?: string
  // Public development trials also keep legal inputs that didn't reach the goal.
  onMoves?: (moves: Move[]) => void
}
export type SolverResult = {
  status: 'ok' | 'unsolved' | 'timeout' | 'error' | 'invalid'
  elapsedMs: number
  proof?: Replay
  error?: string
}

const worker = readFileSync(new URL('runner-worker.mjs', import.meta.url), 'utf8')

// Keep the outer temporary directory private. Inside the read-only mount the
// non-root container user needs read access even with a restrictive host umask.
function stage(root: string, source: string, baselineGame?: string) {
  const cwd = join(root, 'work')
  const dirs = [cwd, join(cwd, 'submission')]
  const files = [
    ['package.json', '{"type":"module"}'],
    ['submission/solver.ts', source],
    ['runner-worker.mjs', worker],
  ]
  if (baselineGame) {
    dirs.push(join(cwd, 'sdk'))
    files.push(['sdk/game.ts', baselineGame])
  }
  for (const path of dirs) {
    mkdirSync(path)
    chmodSync(path, 0o755)
  }
  for (const [name, data] of files) {
    const path = join(cwd, name)
    writeFileSync(path, data)
    chmodSync(path, 0o644)
  }
  return cwd
}

// Hosts own process isolation and cleanup. Only the protocol and judgement are shared.
export type SolverExecutor = (
  job: { cwd: string; args: string[]; signal?: AbortSignal },
  run: (child: ChildProcessWithoutNullStreams) => Promise<SolverResult>,
) => Promise<SolverResult>

/** Local execution is for trusted algorithms only. */
export const localSolverExecutor: SolverExecutor = ({ cwd, args }, run) =>
  run(spawn(process.execPath, args, { cwd, env: {} }))

export async function runSolver(
  source: string,
  level: Level,
  options: SolverOptions,
): Promise<SolverResult> {
  const { executor = localSolverExecutor, timeoutMs, baselineGame, signal, onMoves } = options
  signal?.throwIfAborted()
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2 ** 31 - 1)
    throw new Error('求解时限必须为有效的正整数毫秒数')
  const map = solverMap(level)
  const root = mkdtempSync(join(realpathSync(options.stagingRoot ?? tmpdir()), 'switchrun-'))
  try {
    const cwd = stage(root, source, baselineGame)
    const args = baselineGame ? [...nodeArgs, '../sdk/game.ts'] : [...nodeArgs]
    return await executor({ cwd, args, signal }, async (child) => {
      const result = await execute(cwd, map, timeoutMs, { child, signal })
      if (result.status === 'unsolved') onMoves?.([])
      if (result.status !== 'ok') return result
      const { elapsedMs, moves } = result
      onMoves?.(moves)
      try {
        return { status: 'ok', elapsedMs, proof: certify(map, moves).proof }
      } catch (e) {
        return { status: 'invalid', elapsedMs, error: (e as Error).message }
      }
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}
