import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deadlocks } from '../src/maze/deadlocks.ts'
import { verify, type Maze } from '../src/maze/game.ts'
import { firstDeadStep, solve } from '../src/maze/solver.ts'

function map(...rows: string[]): Maze {
  return { name: '测试', rows }
}

test('忽略限步，不展开终点，已找到解仍须完整枚举才能报告零死局', () => {
  const maze = { ...map('SG4', '.#.', '.#.'), limit: 1 }
  const original = structuredClone(maze)
  for (const budget of [0, 1, 3, NaN]) assert.equal(deadlocks(maze, 'R', budget), null)
  assert.deepEqual(deadlocks(maze, 'R', 4), {
    reachable: 4,
    dead: 0,
    trapped: 0,
    entrances: 0,
    hidden: 0,
    earliest: null,
    depth: 0,
    critical: 0,
    routeHidden: 0,
    routeDepth: 0,
  })
  assert.deepEqual(maze, original)
})

test('无解时起点即死局，保留同色同位置的不同相位，死区内的移动不算入口', () => {
  const maze = map('4S4', '###', '#G#')
  const result = deadlocks(maze, '')!
  assert.equal(result.reachable, 24)
  assert.equal(result.dead, result.reachable)
  assert.equal(result.trapped, 0)
  assert.equal(result.earliest, 0)
  assert.equal(result.entrances, 0)
  assert.equal(result.example, undefined)
  assert.equal(deadlocks(map('S#G', '###', '###'), '')!.trapped, 1)
})

test('两个方向立即被困只算一个决策点，深度为零也有见证', () => {
  const result = deadlocks(map('#1#', 'SrG', '#1#'), 'RR')!
  assert.equal(result.entrances, 2)
  assert.equal(result.trapped, 2)
  assert.equal(result.hidden, 0)
  assert.equal(result.critical, 1)
  assert.equal(result.routeHidden, 0)
  assert.equal(result.depth, 0)
  assert.deepEqual(result.example, { prefix: 'RU', continuation: '' })
  assert.deepEqual(result.routeExample, result.example)
})

test('两条边通向同一死局仍算两个入口，最短解没有岔入该死局的决策点', () => {
  const result = deadlocks(map('##r1', 'Sr.r', 'G###'), 'D')!
  assert.equal(result.entrances, 2)
  assert.equal(result.dead, 1)
  assert.equal(result.earliest, 4)
  assert.equal(result.critical, 0)
  assert.equal(result.routeExample, undefined)
})

test('全图和最短解分别取最深死区，反复踩开关切换状态不会增加格子深度', () => {
  const maze = map('##y2#####', '##4######', '#SrG#####', '#r#######', '#4y.....#')
  const route = solve(maze).moves
  const result = deadlocks(maze, route)!
  assert.equal(result.reachable, 19)
  assert.equal(result.dead, 15)
  assert.equal(result.trapped, 3)
  assert.equal(result.entrances, 2)
  assert.equal(result.hidden, 2)
  assert.equal(result.earliest, 2)
  assert.equal(result.critical, 1)
  assert.equal(result.routeHidden, 1)
  assert.equal(result.depth, 6)
  assert.equal(result.routeDepth, 2)
  assert.deepEqual(result.example, { prefix: 'DD', continuation: 'RRRRRR' })
  assert.deepEqual(result.routeExample, { prefix: 'RU', continuation: 'UR' })
  for (const { prefix, continuation } of [result.example, result.routeExample]) {
    const moves = prefix + continuation
    const trace = verify(maze, moves)
    assert.equal(trace.states.length, moves.length + 1)
    assert.equal(firstDeadStep(maze, trace.states), prefix.length)
  }
})

test('同一点可进入两个隐蔽死局，只算一个隐蔽决策点', () => {
  const maze = map('##y2#####', '##4######', '#SrG#####', '##4######', '##y.....#')
  const result = deadlocks(maze, 'RR')!
  assert.equal(result.hidden, 2)
  assert.equal(result.routeHidden, 1)
  assert.equal(result.routeDepth, 6)
})

test('合流时沿传入的最短解生成岔路前缀', () => {
  const maze = map('##y2', '##4#', '#.rG', 'S..#')
  assert.equal(solve(maze).moves, 'RURR')
  assert.ok(verify(maze, 'RRUR').ok)
  const result = deadlocks(maze, 'RRUR')!
  assert.deepEqual(result.example, { prefix: 'RURU', continuation: 'UR' })
  assert.deepEqual(result.routeExample, { prefix: 'RRUU', continuation: 'UR' })
})

test('踩上松发开关时就已无解，仍可离开并走出刚变成实体的落脚格', () => {
  const maze = map('GrS.rH', '######', '######')
  const result = deadlocks(maze, 'LL')!
  assert.equal(result.earliest, 3)
  assert.equal(result.hidden, 1)
  assert.equal(result.depth, 3)
  assert.deepEqual(result.example, { prefix: 'RRR', continuation: 'LLL' })
  const states = verify(maze, 'RRRLLL').states
  assert.equal(states[3].mask, 0)
  assert.equal(states[4].mask, 1)
  assert.equal(states[6].x, states[0].x)
  assert.equal(firstDeadStep(maze, states), 3)
})
