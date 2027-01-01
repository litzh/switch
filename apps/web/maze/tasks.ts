import {
  diagnose,
  generate,
  grade,
  scoreWin,
  analyze,
  type Maze,
  type State,
  type Difficulty,
  type Generated,
} from 'switch/maze'

export type BatchOptions = {
  seed: number
  count: number
  difficulty?: Difficulty
  release?: boolean
}
export type Query =
  | { type: 'check'; maze: Maze; state: State }
  | { type: 'inspect'; maze: Maze }
  | { type: 'grade'; maze: Maze; answer: string }
  | { type: 'batch'; options: BatchOptions }
export type Progress = { type: 'progress'; attempts: number; item?: Generated }
export type Response =
  | ReturnType<typeof compute>
  | Progress
  | { type: 'complete'; attempts: number }

function compute(query: Exclude<Query, { type: 'batch' }>) {
  switch (query.type) {
    case 'check':
      return query.state.status === 'won'
        ? { type: 'win' as const, ...scoreWin(query.maze, query.state.steps) }
        : { type: 'hint' as const, value: diagnose(query.maze, query.state) }
    case 'inspect':
      return { type: 'analysis' as const, value: analyze(query.maze) }
    case 'grade':
      return { type: 'review' as const, value: grade(query.maze, query.answer) }
  }
}

// 生成器每轮交还控制权，离线环境禁用 Worker 时也可取消整批。
export function* run(query: Query): Generator<Response | undefined> {
  if (query.type !== 'batch') {
    yield compute(query)
    return
  }
  let attempts = 0
  for (const item of generate(query.options)) {
    attempts++
    if (item || attempts % 25 === 0) yield { type: 'progress', attempts, item: item ?? undefined }
    else yield undefined
  }
  yield { type: 'complete', attempts }
}
