import { compress } from '../game.ts'
import { start, simulate, TURN, type Bot, type Match, type Snapshot } from '../duel/battle.ts'
import { init } from '../duel/agents.ts'
import type { Arena, Pair } from '../duel/maps.ts'

export type DuelLimits = { initMs?: number; turnMs?: number; signal?: AbortSignal }
export const initMs = 3000
export const turnMs = 30

export function limits(options: DuelLimits) {
  const init = options.initMs ?? initMs
  const turn = options.turnMs ?? turnMs
  if (![init, turn].every((n) => Number.isSafeInteger(n) && n >= 1 && n <= 2 ** 31 - 1 - 15_000))
    throw new Error('初始化和决策时限必须是有效的正整数毫秒数')
  return { init, turn }
}

// Both players decide from the same snapshot. Stop recording exactly at the terminal frame.
export function advance(
  arena: Arena,
  state: Snapshot,
  actions: Pair<number[]>,
  keys: Pair<number[]>,
) {
  for (let j = 0; j < TURN && state.result === null; j++) {
    keys[0].push(actions[0][j])
    keys[1].push(actions[1][j])
    state = simulate(arena, state, [actions[0][j], actions[1][j]])
  }
  return state
}

/** Same-process simulation of the built-in bots. Suitable for a browser Worker. */
export function raceBots(arena: Arena, pair: Pair<Bot>, options: DuelLimits = {}): Match {
  const { init: setup, turn } = limits(options)
  options.signal?.throwIfAborted()
  const agents = pair.map((bot, i) => {
    const before = performance.now()
    const agent = init(bot, structuredClone(arena), i === 0 ? 0 : 1)
    if (performance.now() - before > setup) throw Error('初始化超时')
    return agent
  })
  const keys: Pair<number[]> = [[], []]
  let state = start(arena)
  while (state.result === null) {
    options.signal?.throwIfAborted()
    const actions = agents.map((agent, i) => {
      if (state.revive[i]) return Array<number>(TURN).fill(0)
      const observation = structuredClone(state)
      const before = performance.now()
      const action = agent.act(observation, { timeMs: turn })
      const elapsed = performance.now() - before
      if (elapsed > turn || action.length !== TURN) throw Error(pair[i] + ' 决策无效 ' + elapsed)
      return action
    }) as Pair<number[]>
    state = advance(arena, state, actions, keys)
  }
  return { map: arena.id, bots: pair, inputs: [compress(keys[0]), compress(keys[1])] }
}
