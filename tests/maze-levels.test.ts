import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verify } from '../src/maze/game.ts'
import { levels } from '../src/maze/levels.ts'

const paths = [
  'DDDDDDRRRRRRUULLUULRRRRRDDRRLLUUUURR',
  'RRRRRRRRUUULLLLDDDLLUUULL',
  'URRDULUUU',
  'DRRUULUUU',
  'RRRRRRRRRRUUUUDDDDLLLDDLLLLLUUUUUURRRRLRRR',
  'LLLDDDDDDDDRRRRRRUUUURRRRRRRRRRUUUULLLDDRDDDDDDLLLUUUUUUUU',
  'RRRRRRDDLLLLLL',
  'UULLLLRLRRUUDUDDLLRRRRUURRDDDDRRUUUURRUULLRLRLRRUURRRRRRUUUULLLLLLDD',
]

test('内置迷宫默认不限步，原有参考路线均可通关', () => {
  assert.equal(paths.length, levels.length)
  for (const [i, maze] of levels.entries()) {
    assert.equal(maze.limit, undefined)
    const result = verify(maze, paths[i])
    assert.ok(result.ok, `${maze.name} · ${result.message}`)
  }
})

test('双生门的两条路线在蓝开关处只有双色开关各自的状态不同，互换路线均失败', () => {
  const upper = verify(levels[2], paths[2]).states[4]
  const lower = verify(levels[2], paths[3]).states[4]
  const { phases: upperPhases, ...upperState } = upper
  const { phases: lowerPhases, ...lowerState } = lower
  assert.deepEqual(upperState, lowerState)
  assert.notDeepEqual(upperPhases, lowerPhases)
  assert.equal(verify(levels[2], paths[3]).ok, false)
  assert.equal(verify(levels[3], paths[2]).ok, false)
})
