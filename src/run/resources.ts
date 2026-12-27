import { readFileSync } from 'node:fs'
import { bots, type Bot } from './duel/battle.ts'
import { baselineIds, stageBaseline, type Baseline } from './baselines.ts'

const root = new URL(import.meta.url.endsWith('.ts') ? './' : '../assets/run/', import.meta.url)
const read = (name: string) => readFileSync(new URL(name, root), 'utf8')

// These three modules have no external dependencies. Bundle their source for
// download and run the same bytes inside the participant's isolated process.
const sdk =
  ['game.ts', 'duel/maps.ts', 'duel/battle.ts']
    .map((name) => read(name).replace(/^import (?:type )?\{[^}]*\} from ['"][^'"]+['"];?$/gm, ''))
    .join('\n') +
  `
export type Config = {side: Side; seed: number; timeMs: number}
export type Observation = Snapshot & {lastInputs: Pair<number[]>}
export type Budget = {timeMs: number}
`

const builtins = read('duel/agents.ts')
  .replace(/from '[^']+'/g, "from './sdk.ts'")
  .replace('export function init(', 'function createAgent(')
export function getDuelSdk() {
  return sdk
}
export function getOpponentSource(bot: Bot) {
  if (!bots.includes(bot)) throw Error('未知的内置对手')
  return (
    builtins +
    `
let agent: Agent
export function init(map: Arena, config: {side: Side}) {
  agent = createAgent('${bot}', map, config.side)
}
export function act(state: Snapshot, budget: {timeMs: number}) {
  return agent.act(state, budget)
}
`
  )
}

export const duelExample = `import { RIGHT, RUN, JUMP, TURN, type Arena, type Config, type Observation, type Budget } from './sdk.ts'
let side: 0 | 1
export function init(map: Arena, config: Config) {
  side = config.side
}
export function act(state: Observation, budget: Budget): number[] {
  const me = state.players[side]
  const jump = me.grounded && !(me.input & JUMP)
  return Array(TURN).fill(RIGHT | RUN | (jump ? JUMP : 0))
}
`

const physics = read('kit/RULES.md').replace(/^程序返回有序数组.*$/m, '')
export const duelRules = `# Switch · Run Arena · 双人竞速 v1

每场重置策略。两名选手互相穿透，分别在 map.lanes[0] 和 map.lanes[1] 上从 S 出发前往各自的 G。位置、机关和按键公开。双方在同一帧读取相同局面，同时决定接下来 6 帧的输入，不能预知对方本轮的操作。每帧先按照旧机关计算双方接触，再按位或合并开关，同色只翻转一次，最后同时结算支撑、死亡、到达。

死亡后等待 90 帧在自己的起点复活，地图、机关和计时继续，复活后的下一轮恢复决策。revive[i] 为复活目标帧，存活时为 0。lastInputs 是两边上一轮的按键，首轮为两个空数组。先抵达者胜，同帧抵达或 3600 帧均未到达则平局。每种地图和对手都交换出生位各跑一局。胜 3 分，平 1 分，负 0 分。

SDK 的 start(map) 创建初态，simulate(map, state, [p1Key, p2Key]) 同时推进双方一帧并返回新状态。step 只演算单人。下面是基础物理规则，双人结算以上述规则和 simulate 为准。

${physics}`

export function gameSource() {
  return read('game.ts')
}

export function baselineSource(id: Baseline, staged = true) {
  if (!baselineIds.includes(id)) throw Error('未知的内置求解器')
  const source = read('benchmarks/' + id + '.ts')
  return staged ? stageBaseline(source) : source
}

// The solver distribution deliberately excludes game logic, solutions and baselines.
export function getSolverFiles(): Record<string, string> {
  return {
    'RULES.md': read('kit/RULES.md'),
    'examples/solver.ts': read('kit/examples/solver.ts'),
    'runner-worker.mjs': read('runner/runner-worker.mjs'),
    'types.ts': read('runner/kit/types.ts'),
    'execute.ts': read('runner/kit/execute.ts'),
    'client.ts': read('runner/kit/client.ts').replaceAll(
      '../runner-worker.mjs',
      'runner-worker.mjs',
    ),
  }
}

export function getDesignerFiles(): Record<string, string> {
  const files: Record<string, string> = {
    'RULES.md': read('kit/RULES.md'),
    'SDK.md': read('designer/SDK.md').replaceAll('](../kit/RULES.md)', '](RULES.md)'),
    'example.ts': read('designer/example.ts').replaceAll("from '../", "from './"),
    'runner.ts': read('runner/solo.ts').replaceAll("from '../", "from './"),
    'runner-worker.mjs': read('runner/runner-worker.mjs'),
    'kit/execute.ts': read('runner/kit/execute.ts'),
    'kit/types.ts': read('runner/kit/types.ts'),
  }
  for (const file of [
    'game.ts',
    'judge.ts',
    'sdk.ts',
    'publish.ts',
    'check.ts',
    'baselines.ts',
    ...baselineIds.map((id) => 'benchmarks/' + id + '.ts'),
  ])
    files[file] = read(file)
  return files
}
