import { TIME_LIMIT, type Baseline } from '../baselines.ts'
import { solve as sprint } from '../benchmarks/sprint.ts'
import { solve as beam } from '../benchmarks/beam.ts'
import { solve as explore } from '../benchmarks/explore.ts'
import type { Level } from '../game.ts'

const solvers = { sprint, beam, explore }
self.onmessage = ({ data }: MessageEvent<{ id: Baseline; map: Level }>) => {
  try {
    self.postMessage(solvers[data.id](data.map, { timeMs: TIME_LIMIT }))
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : '求解器异常退出' })
  }
}
self.postMessage('ready')
