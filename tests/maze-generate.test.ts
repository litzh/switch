import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyze, layoutIssues } from '../src/maze/analysis.ts'
import {
  ALL_SWITCHES,
  RELEASES,
  SWITCHES,
  step,
  validate,
  verify,
  type Maze,
  type State,
} from '../src/maze/game.ts'
import { difficulty, generate } from '../src/maze/generate.ts'
import { diagnose, firstDeadStep, solve } from '../src/maze/solver.ts'

const tiers = ['入门', '进阶', '困难', '专家'] as const

test('同种子重现候选顺序，限制尝试次数时保留跳过的记录', () => {
  const options = { seed: 0, count: 12, release: true }
  const attempts = [...generate(options)]
  assert.deepEqual([...generate(options)], attempts)
  assert.deepEqual([...generate({ ...options, maxAttempts: 5 })], attempts.slice(0, 5))
  assert.deepEqual([...generate({ ...options, maxAttempts: 0 })], [])
  const batch = attempts.filter((item) => item !== null)
  assert.equal(batch.length, 12)
  assert.equal(new Set(batch.map(({ maze }) => maze.rows.join('/'))).size, batch.length)
  assert.deepEqual(
    batch.map((item) => item.difficulty),
    Array(3).fill(tiers).flat(),
  )
  const defaults = { seed: 0, count: 4 }
  assert.deepEqual([...generate(defaults)], [...generate({ ...defaults, release: false })])
})

function expectUnsolvable(maze: Maze, codes: RegExp, replace: (code: string) => string) {
  const rows = maze.rows.map((row) => row.replace(codes, replace))
  assert.equal(solve({ ...maze, rows }).status, 'unsolvable', maze.name)
}

// 按实际触发顺序记下双色格，连续触发同一格只保留一次。
function interleaved(maze: Maze, states: State[]) {
  const visits: number[] = []
  function record({ x, y }: State, switches: Record<string, string>) {
    if (switches[maze.rows[y][x]]?.length !== 2) return
    const pos = y * maze.rows[0].length + x
    if (visits.at(-1) !== pos) visits.push(pos)
  }
  for (let i = 1; i < states.length; i++) {
    record(states[i - 1], RELEASES)
    record(states[i], SWITCHES)
  }
  return new Set(visits).size < visits.length
}

for (const release of [false, true]) {
  for (const tier of tiers) {
    const mode = release ? '含松发' : '仅踏入'
    test(`${tier} · ${mode} · 批量复核最短解、开关摆位与必要性、死局分支`, () => {
      const attempts = [...generate({ seed: 42, count: 50, difficulty: tier, release })]
      const batch = attempts.filter((item) => item !== null)
      assert.equal(batch.length, 50)
      for (const { maze, analysis, difficulty: label } of batch) {
        assert.ok(!('limit' in maze))
        assert.equal(label, tier)
        assert.equal(analysis.status, 'solved')
        assert.equal(difficulty(analysis), tier)
        assert.deepEqual(analyze(maze), analysis, maze.name)
        assert.deepEqual(layoutIssues(maze), [], maze.name)
        const { ok, states } = verify(maze, analysis.moves)
        assert.ok(ok, maze.name)
        assert.equal(
          maze.rows.some((row) => /[H-P]/.test(row)),
          release,
        )
        expectUnsolvable(maze, /[1-9H-P]/g, () => '.')
        if (release) {
          // 移除松发开关或改为同色踏入开关，均应无法通关。
          expectUnsolvable(maze, /[H-P]/g, () => '.')
          expectUnsolvable(maze, /[H-P]/g, (tile) => String('HIJKLMNOP'.indexOf(tile) + 1))
        }
        const traps = analysis.deadlocks
        assert.ok(traps, maze.name)
        if (tier === '入门') continue
        assert.ok(traps.routeHidden > 0, maze.name)
        assert.ok(analysis.repeats > 0, maze.name)
        // 所有双色开关固定为第一色，保留踏入或松发时机。
        expectUnsolvable(maze, /[4-9K-P]/g, (tile) => {
          const singles = RELEASES[tile] ? 'HIJ' : '123'
          return singles['RBY'.indexOf(ALL_SWITCHES[tile][0])]
        })
        if (tier === '进阶') continue
        assert.ok(analysis.repeats >= 2, maze.name)
        assert.ok(interleaved(maze, states), maze.name)
        if (tier === '困难') continue

        assert.ok(analysis.moves.length >= 40, maze.name)
        assert.ok(traps.routeHidden >= 2, maze.name)
        assert.ok(traps.routeDepth >= 10, maze.name)
        assert.ok(traps.routeExample, maze.name)
        const { prefix, continuation } = traps.routeExample
        assert.ok(analysis.moves.startsWith(prefix.slice(0, -1)))
        assert.notEqual(prefix.at(-1), analysis.moves[prefix.length - 1])
        assert.equal(continuation.length, traps.routeDepth)
        const trace = verify(maze, prefix + continuation)
        assert.equal(trace.states.length, prefix.length + continuation.length + 1, maze.name)
        assert.equal(firstDeadStep(maze, trace.states), prefix.length, maze.name)
      }
    })
  }
}

test('从专家题代表路线逐步尝试岔路，独立复核能误入隐蔽死局的决策点数', () => {
  for (const release of [false, true]) {
    const attempts = generate({ seed: 0, count: 1, difficulty: '专家', release })
    const item = [...attempts].find((entry) => entry !== null)
    assert.ok(item)
    const { maze, analysis } = item
    const { states } = verify(maze, analysis.moves)
    const directions = ['U', 'D', 'L', 'R'] as const
    const decisions = states.filter((state) =>
      directions.some((move) => {
        const next = step(maze, state, move)
        return next !== state && diagnose(maze, next) === 'dead'
      }),
    )
    assert.ok(decisions.length >= 2)
    assert.equal(decisions.length, analysis.deadlocks?.routeHidden)
  }
})

test('双色格可在尽头或仅邻两面受控墙，墙可转角、同色或初始可通行，单色格不限', () => {
  for (const rows of [
    ['4.#', '##K', 'S.G'],
    ['S#G', '#r#', 'Y4#'],
    ['S#G', 'bMB', '###'],
    ['S1G', '.H.', '...'],
  ]) {
    assert.deepEqual(layoutIssues({ name: '允许', rows }), [], rows.join('/'))
  }
})

test('孤立、通向无关颜色或空地、连接三四格的双色开关只提示坐标，不阻止旧图游玩', () => {
  for (const rows of [
    ['S#G', '#K#', '###'],
    ['S#G', 'r4b', '###'],
    ['S#G', 'R4.', '###'],
    ['S#G', 'rKY', '#R#'],
    ['#Y#', 'rKR', '#r#', 'S.G'],
  ]) {
    assert.deepEqual(layoutIssues({ name: '建议', rows }), [{ x: 1, y: 1 }], rows.join('/'))
  }
  const maze = { name: '旧图', rows: ['S4G', '###', '.K.'] }
  assert.deepEqual(layoutIssues(maze), [
    { x: 1, y: 0 },
    { x: 1, y: 2 },
  ])
  assert.deepEqual(validate(maze), [])
  assert.ok(verify(maze, 'RR').ok)
})

test('批量参数须为有效范围内的整数，允许最大的无符号种子', () => {
  const opts = { seed: 0xffffffff, count: 1 }
  assert.equal([...generate(opts)].filter(Boolean).length, 1)
  for (const change of [
    { seed: -1 },
    { seed: 2 ** 32 },
    { count: 1.5 },
    { maxAttempts: Infinity },
  ]) {
    assert.throws(() => [...generate({ ...opts, ...change })], RangeError)
  }
})
