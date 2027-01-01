import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ALL_SWITCHES,
  RELEASES,
  SWITCHES,
  initial,
  prompt,
  solid,
  step,
  validate,
  verify,
  type Maze,
  type State,
} from '../src/maze/game.ts'
import { grade } from '../src/maze/grade.ts'
import { diagnose, firstDeadStep, solve } from '../src/maze/solver.ts'

function corridor(row: string): Maze {
  const wall = '#'.repeat(row.length)
  return { name: '走廊', rows: [row, wall, wall] }
}

test('九种松发开关与数字一一对应，进入不触发，离开时按格轮换', () => {
  assert.equal(Object.keys(SWITCHES).join(''), '123456789')
  assert.equal(Object.keys(RELEASES).join(''), 'HIJKLMNOP')
  assert.deepEqual(ALL_SWITCHES, { ...SWITCHES, ...RELEASES })
  for (const [i, tile] of [...'HIJKLMNOP'].entries()) {
    const cycle = SWITCHES[i + 1]
    assert.equal(RELEASES[tile], cycle)
    for (let mask = 0; mask < 8; mask++) assert.equal(solid(tile, mask), false)
    const maze = corridor(`S${tile}G`)
    const a = 1 << 'RBY'.indexOf(cycle[0])
    const b = cycle.length === 1 ? a : 1 << 'RBY'.indexOf(cycle[1])
    const { states, ok } = verify(maze, 'RLRLRLRR')
    assert.ok(ok)
    assert.deepEqual(
      states.map((s) => s.mask),
      [0, 0, a, a, a ^ b, a ^ b, b, b, 0],
    )
    const second = cycle.length === 2 ? [1] : []
    assert.deepEqual(
      states.map((s) => [...s.phases]),
      [[], [], second, second, [], [], second, second, []],
    )
  }
  for (const tile of 'hkpQ') assert.ok(validate(corridor(`S${tile}G`)).length)
})

test('越界、撞墙和结束后不松发，恰好在最后一步到达终点仍结算松发', () => {
  const maze = corridor('SKRG')
  const onSwitch = step(maze, initial(maze), 'R')
  for (const move of ['U', 'D', 'R'] as const) assert.equal(step(maze, onSwitch, move), onSwitch)
  assert.equal(verify(maze, 'RR').errorStep, 2)
  assert.equal(solve(maze).moves, 'RLRRR')
  const limited = { ...corridor('SKG'), limit: 1 }
  const lost = verify(limited, 'R').states[1]
  assert.equal(lost.status, 'lost')
  assert.equal(step(limited, lost, 'R'), lost)
  assert.equal(diagnose(limited, lost), 'over-limit')
  assert.equal(grade(limited, 'RR').score, 100)
  const exact = { ...limited, limit: 2 }
  const end = verify(exact, 'RR').states[2]
  assert.equal(end.status, 'won')
  assert.equal(end.mask, 1)
  assert.deepEqual([...end.phases], [1])
  assert.equal(step(exact, end, 'L'), end)
})

test('按移动前的墙判定，脚下的墙变实后能离开，不能直接返回', () => {
  for (const [row, moves] of [
    ['SHr.G', 'RRRR'],
    ['SHR.G', 'RLRRRR'],
  ]) {
    const maze = corridor(row)
    const { states, ok } = verify(maze, moves)
    assert.ok(ok)
    const wall = states.at(-3)!
    assert.ok(solid(row[wall.x], wall.mask))
    const after = states.at(-2)!
    assert.equal(step(maze, after, 'L'), after)
    assert.equal(solve(maze).moves, moves)
    assert.equal(solve(maze, { from: wall }).moves, 'RR')
  }
})

test('相邻同符号各自松发，与普通开关同一步翻转同色时两格都切换到下一种颜色', () => {
  const pair = verify(corridor('SKKG'), 'RRLRR').states
  assert.deepEqual(
    pair.map((s) => s.mask),
    [0, 0, 1, 0, 4, 0],
  )
  assert.deepEqual(
    pair.map((s) => [...s.phases]),
    [[], [], [1], [1, 2], [2], []],
  )
  const both = verify(corridor('SK4G'), 'RRLRR').states
  assert.deepEqual(
    both.map((s) => s.mask),
    [0, 0, 0, 0, 0, 0],
  )
  assert.deepEqual(
    both.map((s) => [...s.phases]),
    [[], [], [1, 2], [1, 2], [], []],
  )
})

test('第 33 枚双色开关在松发时仍与第 1 枚普通开关独立', () => {
  const rows = ['S4', 'R#' + 'K'.repeat(30), '.#4', '.', '.K.rG']
  const maze = { name: '跨位', rows: rows.map((row) => row.padEnd(32, '#')) }
  const result = solve(maze)
  assert.equal(result.moves, 'RLDDDDRRRR')
  const { states, ok } = verify(maze, result.moves)
  assert.ok(ok)
  assert.equal(solve(maze, { from: states[7] }).moves, 'RRR')
  assert.deepEqual([...states[8].phases], [1, 129])
})

test('中途续解保留两个开关的相位，重复次数只计本段实际触发至少两次的双色格', () => {
  const maze = corridor('SK4KRG')
  const moves = 'RRRLRRR'
  const { states, ok } = verify(maze, moves)
  assert.ok(ok)
  const repeats = [2, 2, 1, 1, 0, 0, 0, 0]
  for (const from of states) {
    const result = solve(maze, { from })
    assert.equal(result.moves, moves.slice(from.steps))
    assert.equal(result.paths, 1)
    assert.equal(result.repeats, repeats[from.steps])
  }
  const dead = corridor('GrS.rKy.')
  const trace = verify(dead, 'RRRRLRL').states
  assert.equal(firstDeadStep(dead, trace), 3)
  assert.equal(diagnose(dead, trace[3]), 'dead')
  assert.equal(diagnose(dead, trace[7]), 'trapped')
})

// 小图逐层枚举，同层合流保留所有路线，用实际 step 校验优化搜索。
function enumerate(maze: Maze) {
  const seen = new Set<string>()
  const key = (s: State) => [s.x, s.y, s.mask, ...[...s.phases].sort()].join(',')
  let layer = [{ state: initial(maze), moves: '' }]
  while (layer.length) {
    const wins = layer.filter(({ state }) => state.status === 'won')
    if (wins.length) return { moves: wins[0].moves, paths: wins.length }
    for (const { state } of layer) seen.add(key(state))
    const next: typeof layer = []
    for (const { state, moves } of layer) {
      for (const move of ['U', 'D', 'L', 'R'] as const) {
        const to = step(maze, state, move)
        if (!seen.has(key(to))) next.push({ state: to, moves: moves + move })
      }
    }
    layer = next
  }
  return { moves: '', paths: 0 }
}

test('逐一复核九种松发、九种普通开关和六种墙组合的可解性、最短路和条数', () => {
  for (const release of Object.keys(RELEASES)) {
    for (const press of Object.keys(SWITCHES)) {
      for (const wall of 'RBYrby') {
        const maze = corridor(`S${release}${press}${wall}G`)
        const expected = enumerate(maze)
        const { status, moves, paths } = solve(maze)
        assert.equal(status, expected.paths ? 'solved' : 'unsolvable', maze.rows[0])
        assert.deepEqual({ moves, paths }, expected, maze.rows[0])
      }
    }
  }
})

test('题面只在有松发开关时解释触发顺序和映射，隐藏限步、答案及难度', () => {
  const plain = prompt(corridor('S4G'))
  assert.doesNotMatch(plain, /松发|H=|K=|P=/)
  assert.match(plain, /每次进入开关格，立即翻转/)
  const maze = { ...corridor('SK4G'), name: '困难', limit: 27, solution: '隐藏答案' }
  const text = prompt(maze)
  assert.equal(text, prompt(corridor('SK4G')))
  for (const value of ['移动前', '先触发离开的松发开关', '再触发进入的普通开关', '不能再次进入'])
    assert.ok(text.includes(value))
  for (const [tile, cycle] of Object.entries(ALL_SWITCHES))
    assert.ok(text.includes(tile + '=' + [...cycle].join('→')))
  assert.doesNotMatch(text, /困难|隐藏|最短|难度|27|\d+\s*步/)
})
