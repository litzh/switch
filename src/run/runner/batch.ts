import type { Level } from '../game.ts'
import type { Arena, Pair } from '../duel/maps.ts'
import { TIME_LIMIT } from '../baselines.ts'
import { runSolver, type SolverOptions, type SolverResult } from './solo.ts'
import { runDuel, type DuelGame, type DuelOptions, type Player } from './duel.ts'

type BatchOptions<T> = {
  concurrency?: number
  signal?: AbortSignal
  onProgress?: (done: number, total: number, game: T) => void | Promise<void>
}

// Progress follows completion order; output follows the original draw. Abort siblings
// and await their teardown before the host is allowed to dispose of shared resources.
async function schedule<T>(
  count: number,
  options: BatchOptions<T>,
  run: (index: number, signal: AbortSignal) => Promise<T>,
) {
  const { concurrency = 1, onProgress } = options
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw Error('并发数需为正整数')
  if (!count) throw Error('赛程不能为空')
  const controller = new AbortController()
  const signal = options.signal
    ? AbortSignal.any([options.signal, controller.signal])
    : controller.signal
  const results: T[] = new Array(count)
  let next = 0,
    completed = 0
  async function worker() {
    try {
      while (next < count && !signal.aborted) {
        const index = next++
        const result = await run(index, signal)
        signal.throwIfAborted()
        results[index] = result
        await onProgress?.(++completed, count, result)
      }
    } catch (error) {
      controller.abort(error)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, count) }, worker))
  signal.throwIfAborted()
  return results
}

function checkPlayers(players: readonly Player[]) {
  if (
    players.some((p) => !p.id.trim()) ||
    new Set(players.map((p) => p.id)).size !== players.length
  )
    throw Error('同一批次的选手编号不能为空或重复')
}

export type Solver = Player & { baselineGame?: string }
export type BatchGame = SolverResult & {
  mapIndex: number
  solverIndex: number
  solver: string
  frames?: number
}
export type RunBatchOptions = BatchOptions<BatchGame> &
  Pick<SolverOptions, 'executor' | 'stagingRoot'> & {
    maps: readonly Level[]
    solvers: readonly Solver[]
    timeoutMs?: number
  }

export async function runBatch(options: RunBatchOptions) {
  const { maps, solvers, timeoutMs = TIME_LIMIT, executor, stagingRoot } = options
  checkPlayers(solvers)
  return schedule<BatchGame>(maps.length * solvers.length, options, async (index, signal) => {
    const mapIndex = Math.floor(index / solvers.length),
      solverIndex = index % solvers.length
    const { id, source, baselineGame } = solvers[solverIndex]
    const result = await runSolver(source, maps[mapIndex], {
      signal,
      timeoutMs,
      executor,
      stagingRoot,
      baselineGame,
    })
    const frames = result.proof?.moves.reduce((sum, [frames]) => sum + frames, 0)
    return { ...result, mapIndex, solverIndex, solver: id, frames }
  })
}

export type TournamentOptions<T extends string = string> = BatchOptions<DuelGame<T>> &
  Omit<DuelOptions<T>, 'arena' | 'players' | 'seed'> & {
    arenas: readonly Arena[]
    players: readonly Player<T>[]
    format?: 'round-robin' | 'challenge'
    swapSides?: boolean
    seeds?: readonly number[]
  }

export async function runTournament<T extends string>(options: TournamentOptions<T>) {
  const { arenas, players, format = 'round-robin', swapSides = true, seeds = [0] } = options
  checkPlayers(players)
  if (format !== 'challenge' && format !== 'round-robin') throw Error('未知赛制')
  if (seeds.some((seed) => !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff))
    throw Error('需要无符号 32 位整数种子')
  const pairs: Pair<Player<T>>[] = []
  // In a challenge, only the first player faces each opponent.
  for (let i = 0; i < (format === 'challenge' ? 1 : players.length); i++) {
    for (let j = i + 1; j < players.length; j++) pairs.push([players[i], players[j]])
  }
  const count = arenas.length * pairs.length * seeds.length * (swapSides ? 2 : 1)
  return schedule<DuelGame<T>>(count, options, (index, signal) => {
    const match = swapSides ? Math.floor(index / 2) : index
    const seed = seeds[match % seeds.length]
    const pairing = Math.floor(match / seeds.length)
    const arena = arenas[Math.floor(pairing / pairs.length)]
    const [a, b] = pairs[pairing % pairs.length]
    return runDuel({
      arena,
      players: swapSides && index % 2 ? [b, a] : [a, b],
      seed,
      signal,
      executor: options.executor,
      initMs: options.initMs,
      turnMs: options.turnMs,
    })
  })
}

export function standings(games: readonly DuelGame[]) {
  const rows = new Map<
    string,
    { id: string; wins: number; draws: number; losses: number; points: number }
  >()
  for (const { match, stats } of games) {
    for (const { side, result } of stats) {
      const id = match.bots[side]
      const row = rows.get(id) ?? { id, wins: 0, draws: 0, losses: 0, points: 0 }
      if (result === 'win') row.wins++
      else if (result === 'loss') row.losses++
      else row.draws++
      row.points = row.wins * 3 + row.draws
      rows.set(id, row)
    }
  }
  return [...rows.values()].sort((a, b) => b.points - a.points || b.wins - a.wins)
}
