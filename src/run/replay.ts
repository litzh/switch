import { compile, toLevel, VERSION, type Level, type Move, type World } from './game.ts'
import { certify } from './publish.ts'
import { replay, type Match } from './duel/battle.ts'
import type { Arena } from './duel/maps.ts'
import type { Replay } from './judge.ts'

const header = { formatVersion: 1, game: 'run', engineVersion: VERSION } as const

export function createSoloReplay(level: Level, input: Replay | Move[]) {
  const { map, proof } = certify(level, input)
  return { ...header, mode: 'solo' as const, map: toLevel(compile(map)), replay: proof }
}

// Ignore serialized collision and spawn caches. The level alone determines the world.
function lane(input: World) {
  const world = compile(toLevel(input))
  if (input.version !== VERSION) throw Error('赛道规则版本不匹配')
  return world
}

export function createDuelReplay<T extends string>(a: Arena, record: Match<T>) {
  const { id, name, hint, theme, lanes } = a
  if (
    !id ||
    !name ||
    ![id, name, hint].every((s) => typeof s === 'string') ||
    !Number.isSafeInteger(theme) ||
    theme < 0 ||
    theme > 2 ||
    !Array.isArray(lanes) ||
    lanes.length !== 2
  )
    throw Error('双人赛场格式错误')
  const arena: Arena = { id, name, hint, theme, lanes: [lane(lanes[0]), lane(lanes[1])] }
  const { map, bots, inputs } = record
  if (
    !Array.isArray(bots) ||
    bots.length !== 2 ||
    bots.some((b) => typeof b !== 'string' || !b.trim()) ||
    !Array.isArray(inputs) ||
    inputs.length !== 2 ||
    inputs.some(
      (moves) => !Array.isArray(moves) || moves.some((m) => !Array.isArray(m) || m.length !== 2),
    )
  )
    throw Error('双人录像格式错误')
  const match = structuredClone({ map, bots, inputs })
  replay(arena, match)
  return { ...header, mode: 'duel' as const, arena, match }
}

export type RunReplayBundle =
  ReturnType<typeof createSoloReplay> | ReturnType<typeof createDuelReplay<string>>

/** Also accept the original map/solution and arena/match file pairs. */
export function parseReplay(value: unknown): RunReplayBundle {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('无效的回放文件')
  const data = value as Record<string, unknown>
  if ('formatVersion' in data || 'engineVersion' in data || 'mode' in data || 'game' in data) {
    if (
      data.formatVersion !== header.formatVersion ||
      data.engineVersion !== VERSION ||
      data.game !== header.game ||
      (data.mode !== 'solo' && data.mode !== 'duel')
    )
      throw Error('未知的玩法、回放格式或游戏规则版本')
    if (data.mode === 'solo') return createSoloReplay(data.map as Level, data.replay as Replay)
  } else if ('map' in data && 'solution' in data) {
    return createSoloReplay(data.map as Level, data.solution as Replay)
  }
  if (data.arena && data.match)
    return createDuelReplay(data.arena as Arena, data.match as Match<string>)
  throw Error('缺少回放地图或输入')
}
