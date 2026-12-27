export const TIME_LIMIT = 30_000
export const baselines = {
  sprint: '定向冲刺',
  beam: '距离束搜',
  explore: '多路探索',
}
export type Baseline = keyof typeof baselines
export const baselineIds = Object.keys(baselines) as Baseline[]

// In an isolated solver workspace only the built-ins can access this SDK path.
export function stageBaseline(source: string) {
  return source.replaceAll("'../game.ts'", "'../sdk/game.ts'")
}
