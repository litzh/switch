import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { compress } from '../game.ts'
import { start, TURN, replay, sides, type Bot, type Match, type Snapshot } from '../duel/battle.ts'
import type { Arena, Pair, Side } from '../duel/maps.ts'
import { getDuelSdk, getOpponentSource } from '../resources.ts'
import { advance, limits, type DuelLimits } from './race.ts'

export const maxBytes = 512 * 1024
export const sdk = getDuelSdk()
const runner = fileURLToPath(new URL('./duel-worker.mjs', import.meta.url))
const worker = readFileSync(runner, 'utf8')
type Response = { ms: number; keys: number[]; error?: string }

export type DuelExecutor = (job: { flags: string[]; worker: string; signal: AbortSignal }) => {
  child: ChildProcessWithoutNullStreams
  startupMs?: number
  cleanup?: () => Promise<void>
}

/** The local VM and process are for trusted algorithms, not a host security boundary. */
export const localDuelExecutor: DuelExecutor = ({ flags }) => ({
  child: spawn(process.execPath, [...flags, '--allow-fs-read=' + runner, runner], {
    cwd: tmpdir(),
    env: {},
    stdio: 'pipe',
  }),
})

function player(signal: AbortSignal, executor: DuelExecutor, budget: ReturnType<typeof limits>) {
  signal.throwIfAborted()
  const flags = [
    '--permission',
    '--max-old-space-size=256',
    '--experimental-vm-modules',
    '--disable-warning=ExperimentalWarning',
  ]
  const { child, startupMs, cleanup } = executor({ flags, worker, signal })
  const finished = new Promise<void>((resolve) => child.once('close', () => resolve()))
  function interrupt() {
    child.kill('SIGKILL')
  }
  signal.addEventListener('abort', interrupt, { once: true })
  let pending: ((value: Response | Error) => void) | undefined
  let closed = false
  child.stderr.resume()
  function fail() {
    closed = true
    pending?.(Error('策略进程已结束或超出资源限制'))
  }
  child.on('error', fail).on('exit', fail)
  child.stdin.on('error', fail)
  const lines = createInterface({ input: child.stdout })
  lines.on('line', (line) => {
    try {
      pending?.(JSON.parse(line))
    } catch {
      fail()
    }
  })
  // The inner clock covers execution. This second deadline also catches
  // stalled module evaluation, serialization and unresponsive children.
  function request(data: unknown, limit: number, grace = 500): Promise<Response> {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted()
      if (closed) return reject(Error('策略进程已结束'))
      const timer = setTimeout(() => {
        pending?.(Error('策略进程超时'))
        interrupt()
      }, limit + grace)
      pending = (value) => {
        pending = undefined
        clearTimeout(timer)
        if (value instanceof Error) return reject(value)
        if (value?.error) return reject(Error(value.error))
        if (!Number.isFinite(value?.ms) || value.ms < 0 || value.ms > limit)
          return reject(Error('超过 ' + limit + ' ms 限制'))
        resolve(value)
      }
      child.stdin.write(JSON.stringify(data) + '\n')
    })
  }
  let maxMs = 0,
    totalMs = 0,
    turns = 0
  return {
    async close() {
      signal.removeEventListener('abort', interrupt)
      child.stdin.end()
      const watchdog = setTimeout(interrupt, 1000)
      await finished
      clearTimeout(watchdog)
      await cleanup?.()
    },
    async init(source: string, map: Arena, side: Side, seed: number) {
      const config = { side, seed, timeMs: budget.init }
      return (await request({ source, sdk, map, config }, budget.init, startupMs)).ms
    },
    async act(state: Snapshot, lastInputs: Pair<number[]>, side: Side) {
      if (state.revive[side]) return Array<number>(TURN).fill(0)
      const { keys, ms } = await request(
        { state: { ...state, lastInputs }, timeMs: budget.turn },
        budget.turn,
      )
      if (
        !Array.isArray(keys) ||
        keys.length !== TURN ||
        keys.some((k) => !Number.isInteger(k) || k < 0 || k > 15 || (k & 3) === 3)
      )
        throw Error('按键必须是 0～15 的整数且不能同时左右')
      maxMs = Math.max(maxMs, ms)
      totalMs += ms
      turns++
      return keys
    },
    stats() {
      return { turns, maxMs, avgMs: totalMs / Math.max(1, turns) }
    },
  }
}

export async function check(
  source: string,
  map: Arena,
  signal = new AbortController().signal,
  executor = localDuelExecutor,
) {
  const p = player(signal, executor, limits({}))
  try {
    const init = await p.init(source, map, 0, 0)
    const keys = await p.act(start(map), [[], []], 0)
    return { initMs: init, keys, ...p.stats() }
  } finally {
    await p.close()
  }
}

export type Player<T extends string = string> = { id: T; source: string }
export type DuelOptions<T extends string = string> = DuelLimits & {
  arena: Arena
  players: Pair<Player<T>>
  seed?: number
  executor?: DuelExecutor
}

export type DuelStats<T extends string = string> = {
  map: string
  opponent: T
  side: Side
  result: 'win' | 'loss' | 'draw'
  frames: number
  deaths: Pair<number>
  switches: number
  initMs: number
  turns: number
  maxMs: number
  avgMs: number
}
export type DuelGame<T extends string = string> = {
  match: Match<T>
  stats: Pair<DuelStats<T>>
  seed: number
}

export async function runDuel<T extends string>(options: DuelOptions<T>): Promise<DuelGame<T>> {
  const {
    arena,
    players,
    seed = 0,
    signal = new AbortController().signal,
    executor = localDuelExecutor,
  } = options
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error('需要无符号 32 位整数种子')
  const budget = limits(options)
  const agents: ReturnType<typeof player>[] = []
  const pair: Pair<T> = [players[0].id, players[1].id]
  const keys: Pair<number[]> = [[], []]
  let state = start(arena)
  let last: Pair<number[]> = [[], []]
  const both = <V>(run: (i: Side) => Promise<V>) =>
    Promise.all(
      sides.map(async (i) => {
        try {
          return await run(i)
        } catch (e) {
          signal.throwIfAborted()
          throw Error(
            arena.id +
              ' · ' +
              pair[i] +
              ' P' +
              (i + 1) +
              ' · 第 ' +
              state.frame +
              ' 帧 · ' +
              (e as Error).message,
          )
        }
      }),
    ) as Promise<Pair<V>>
  try {
    for (const _ of sides) agents.push(player(signal, executor, budget))
    const times = await both((i) => agents[i].init(players[i].source, arena, i, seed))
    while (state.result === null) {
      last = await both((i) => agents[i].act(state, last, i))
      state = advance(arena, state, last, keys)
    }
    const match: Match<T> = {
      map: arena.id,
      bots: pair,
      inputs: [compress(keys[0]), compress(keys[1])],
    }
    const { end, events } = replay(arena, match)
    if (end.frame !== state.frame || end.result !== state.result) throw Error('重演结果不一致')
    const switches = events.filter((event) => event.kind === 'switch').length
    const stats = (i: Side): DuelStats<T> => ({
      map: arena.id,
      opponent: pair[1 - i],
      side: i,
      result: end.result === 'draw' ? 'draw' : end.result === i ? 'win' : 'loss',
      frames: end.frame,
      deaths: end.deaths,
      switches,
      initMs: times[i],
      ...agents[i].stats(),
    })
    return { match, stats: [stats(0), stats(1)], seed }
  } finally {
    const closed = await Promise.allSettled(agents.map((agent) => agent.close()))
    for (const outcome of closed) if (outcome.status === 'rejected') throw outcome.reason
    signal.throwIfAborted()
  }
}

export type Stats = DuelStats<Bot>

/** Convenience for a named challenger playing against one of the bundled bots. */
export async function play(
  source: string,
  map: Arena,
  opponent: Bot,
  side: Side,
  seed: number,
  signal: AbortSignal,
  executor = localDuelExecutor,
) {
  const ai = { id: opponent, source: getOpponentSource(opponent) }
  const challenger = { id: 'Challenger', source } as const
  const { match, stats } = await runDuel<Bot | 'Challenger'>({
    arena: map,
    players: side ? [ai, challenger] : [challenger, ai],
    seed,
    signal,
    executor,
  })
  return { match, stats: { ...stats[side], opponent } }
}
