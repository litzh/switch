import { test } from 'node:test'
import assert from 'node:assert/strict'
import { grade, scoreWin } from '../src/maze/grade.ts'
import { levels } from '../src/maze/levels.ts'
import { prompt, verify } from '../src/maze/game.ts'

test('自由通关保底 70，效率看最短距离，只有最优解为 100', () => {
  const maze = levels[2]
  assert.deepEqual(scoreWin(maze, 9), { score: 100, optimal: 9 })
  assert.deepEqual(scoreWin(maze, 15), { score: 88, optimal: 9 })
  assert.deepEqual(scoreWin(levels[4], 42), { score: 91.43, optimal: 30 })
  assert.equal(grade(maze, 'DRRUDLRUUDULUUU').score, 88)
  assert.equal(grade(maze, 'URRDULUUU', 1).score, null)
  assert.equal(grade(maze, 'URRDULUUU').score, 100)
  assert.equal(grade(maze, 'URRDULUUUD').score, 0)
  assert.equal(grade(maze, 'U').score, 0)
  assert.equal(grade(maze, 'DRRUULU').deadStep, 6)
})

test('旧限步只在手动挑战中生效，LLM 题面与判分统一不限步', () => {
  const maze = { ...levels[2], limit: 9 }
  const longer = 'DRRUDLRUUDULUUU'
  assert.equal(prompt(maze), prompt(levels[2]))
  assert.equal(verify(maze, longer).ok, false)
  assert.equal(verify(levels[2], longer).ok, true)
  assert.equal(grade(maze, longer).score, 88)
  for (const level of levels) {
    const text = prompt(level)
    assert.doesNotMatch(text, /最优|最短|[0-9]\s*步|参考答案|难度|得分|[UDLR]{4,}/)
    assert.ok(!text.includes(level.name))
  }
})
