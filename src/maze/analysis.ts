import { ALL_SWITCHES, type Maze } from './game.ts'
import { solve, type Analysis } from './solver.ts'
import { deadlocks, type Deadlocks } from './deadlocks.ts'

export type MazeAnalysis = Analysis & { deadlocks: Deadlocks | null }
export function analyze(maze: Maze, maxStates = 120_000): MazeAnalysis {
  const result = solve(maze, { maxStates })
  return {
    ...result,
    deadlocks: result.status === 'unknown' ? null : deadlocks(maze, result.moves, maxStates),
  }
}

// 这是生成约束和编辑建议。旧图或手绘图仍可自由摆放。
export function layoutIssues(maze: Maze) {
  const issues: { x: number; y: number }[] = []
  const rows = maze.rows
  for (const [y, row] of rows.entries())
    for (let x = 0; x < row.length; x++) {
      const colors = ALL_SWITCHES[row[x]]
      if (colors?.length !== 2) continue
      const sides = [row[x - 1], row[x + 1], rows[y - 1]?.[x], rows[y + 1]?.[x]].filter(
        (c) => c && c !== '#',
      )
      if (sides.length === 1) continue
      if (sides.length === 2 && sides.every((c) => colors.includes(c.toUpperCase()))) continue
      issues.push({ x, y })
    }
  return issues
}
