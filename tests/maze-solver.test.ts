import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initial, verify, type Maze } from '../src/maze/game.ts'
import { levels } from '../src/maze/levels.ts'
import { diagnose, firstDeadStep, solve } from '../src/maze/solver.ts'

function map(...rows: string[]): Maze {
  return { name: '测试', rows }
}

test('原型图最短解可从起点复验，成对关卡保留分支相位', () => {
  const lengths = [34, 25, 9, 9, 30, 56]
  const counts = [1, 2, 1, 1, 1, 6]
  for (const [i, length] of lengths.entries()) {
    const maze = levels[i]
    const result = solve(maze)
    assert.equal(result.status, 'solved', maze.name)
    assert.equal(result.moves.length, length, maze.name)
    assert.equal(result.paths, counts[i], maze.name)
    assert.ok(verify(maze, result.moves).ok, maze.name)
  }
  assert.equal(solve(levels[2]).moves, 'URRDULUUU')
  assert.equal(solve(levels[3]).moves, 'DRRUULUUU')
  assert.equal(solve(levels[2]).repeats, 1)
  assert.equal(solve(levels[3]).repeats, 0)
})

test('逐一用游戏规则复核九种开关在单格走廊中打开各色门的最少触发次数', () => {
  for (const tile of '123456789') {
    for (const wall of 'RBYrby') {
      const maze = map('####', `S${tile}${wall}G`, '####')
      // 过门前只能在开关与起点间往返，四次进入后墙与开关均复原。
      const shortest = ['RRR', 'RLRRR', 'RLRLRRR', 'RLRLRLRRR'].find(
        (moves) => verify(maze, moves).ok,
      )
      const result = solve(maze)
      assert.equal(result.status, shortest ? 'solved' : 'unsolvable')
      assert.equal(result.moves, shortest ?? '')
      assert.equal(result.repeats, tile >= '4' && shortest && shortest.length > 3 ? 1 : 0)
    }
  }
})

test('同色同位置的不同相位不合并，第 33 枚开关与第 1 枚独立', () => {
  const pair = map('4S4', '###', '#G#')
  const result = solve(pair)
  // 三个可达格，每格有四种墙状态，每种恰有两种可达相位。
  assert.equal(result.status, 'unsolvable')
  assert.equal(result.visited, 24)
  assert.equal(result.collisions, 12)
  const rows = ['S4', 'R', '.#' + '4'.repeat(30), '.#4', '.', '.4rG']
  const many = map(...rows.map((row) => row.padEnd(32, '#')))
  const { moves } = solve(many)
  assert.equal(moves, 'RLDDDDDRRR')
  const trace = verify(many, moves)
  assert.ok(trace.ok)
  assert.equal(solve(many, { from: trace.states[7] }).moves, 'RRR')
})

test('按 UDLR 顺序选代表路线，合流和不同终态均累加最短路径数', () => {
  const open = map('S..', '...', '..G')
  const merged = solve(open)
  assert.equal(merged.paths, 6)
  assert.equal(merged.visited, 9)
  assert.equal(merged.moves, 'DDRR')
  const distinct = solve(map('S1#', '2G#', '###'))
  assert.equal(distinct.paths, 2)
  assert.equal(distinct.moves, 'DR')
  const row = '.'.repeat(13)
  const large = map('S' + row.slice(1), ...Array(11).fill(row), row.slice(1) + 'G')
  assert.equal(solve(large).paths, 1_000_000)
})

test('状态上限包含起点，找到终点但无法完成该层也不报告完整结果', () => {
  const maze = map('#G#', '#S.', '###')
  for (const maxStates of [0, 1, 2]) {
    const result = solve(maze, { maxStates })
    assert.equal(result.status, 'unknown')
    assert.equal(result.visited, maxStates)
    assert.equal(result.paths, 0)
    assert.equal(result.moves, '')
  }
  assert.equal(solve(maze, { maxStates: 3 }).moves, 'U')
  const dead = map('S##', '.#G', '###')
  assert.equal(diagnose(dead, initial(dead), 1), 'unknown')
  assert.equal(diagnose(dead, initial(dead), 2), 'dead')
  assert.equal(firstDeadStep(dead, [initial(dead)], 2), 0)
})

test('从当前状态继续保留开关相位，忽略步数上限，诊断单独比较剩余步数', () => {
  const maze = { ...map('S4YG', '####', '####'), limit: 2 }
  const { states } = verify(maze, 'RL')
  assert.equal(states[2].status, 'lost')
  assert.equal(solve(maze).moves, 'RLRRR')
  assert.equal(solve(maze, { from: states[2] }).moves, 'RRR')
  assert.equal(diagnose(maze, states[2]), 'over-limit')
  assert.equal(diagnose({ ...maze, limit: 5 }, states[2]), 'ok')
  assert.equal(firstDeadStep(maze, states), undefined)
  const end = verify({ ...maze, limit: 5 }, 'RLRRR').states.at(-1)!
  const done = solve(maze, { from: end, maxStates: 1 })
  assert.equal(done.status, 'solved')
  assert.equal(done.paths, 1)
  assert.equal(done.moves, '')
})

test('区分被困、可移动的死局与搜索未完成，定位第一次进入死局的步骤', () => {
  const maze = levels[2]
  const { states } = verify(maze, 'DRRUUL')
  assert.equal(diagnose(maze, states[5]), 'ok')
  assert.equal(diagnose(maze, states[6]), 'trapped')
  assert.equal(firstDeadStep(maze, states), 6)
  assert.equal(firstDeadStep(maze, states, 1), undefined)
  assert.equal(firstDeadStep(maze, []), undefined)
  assert.equal(firstDeadStep(maze, states.slice(0, 6)), undefined)
  // 第 3 步封闭红墙时已无解，第 7 步再次进入开关才会完全困住。
  const blocked = map('##########', '#GrS.r4y.#', '##########')
  const trace = verify(blocked, 'RRRRRLL').states
  assert.equal(diagnose(blocked, trace[2]), 'ok')
  assert.equal(diagnose(blocked, trace[3]), 'dead')
  assert.equal(diagnose(blocked, trace[7]), 'trapped')
  assert.equal(firstDeadStep(blocked, trace), 3)
})
