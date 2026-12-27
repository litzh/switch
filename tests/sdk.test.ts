import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  Action,
  Game,
  MapBuilder,
  preview,
  verify,
  VERSION,
  UNIT,
} from 'switch/run/sdk'
import { levels } from 'switch/run/levels'
import { solutions } from 'switch/run/solutions'

test('SDK 制图、成本、移动物配置和预览使用与网站相同的规则', () => {
  assert.throws(() => new MapBuilder(64, 32))
  const builder = new MapBuilder(16, 10, '<b>name</b>')
  builder.fill(0, 8, 16, 2, '#').setSpawn(0, 7).setSpawn(1, 7).setGoal(13, 7)
  builder.set(5, 3, '<').setMotion(5, 3, 'y', 180)
  assert.equal(builder.cost(), 10)
  assert.throws(() => builder.setMotion(2, 3, 'x', 60))
  assert.throws(() => builder.set(1, 1, '!'))
  assert.throws(() => builder.fill(4, 3, 13, 1, '.'))
  assert.equal(builder.validate().errors.length, 0)
  const level = builder.export()
  assert.equal(level.version, VERSION)
  const game = new Game(level)
  assert.equal(game.getTile(0, 7), '.')
  assert.equal(game.getTile(1, 7), 'S')
  assert.equal(game.isSolid(4, 8), true)
  assert.equal(game.getEntities()[0].top, 3 * UNIT)
  assert.equal(game.getEntities(90)[0].top, 6 * UNIT)
  assert.match(preview(level), /&lt;/)
  assert.doesNotMatch(preview(level), /<b>name/)
  builder.set(5, 3, '.')
  assert.equal(builder.export().motion, undefined)
  builder.fill(0, 0, 16, 7, '^')
  assert.equal(builder.cost(), 112)
  assert.throws(() => builder.export(), /预算/)
})

test('SDK 快照与分支互相隔离，模拟、地图绑定和校验结果一致', () => {
  const level = levels[1]
  const game = new Game(level)
  const start = game.snapshot()
  const key = game.stateKey()
  const inputs = solutions[1].flatMap(([count, input]) => Array(count).fill(input))
  const branch = game.clone()
  game.step(Action.JUMP)
  assert.equal(branch.stateKey(), key)
  assert.notEqual(game.stateKey(), key)
  game.restore(start)
  start.x = 12345
  assert.equal(game.stateKey(), key)
  assert.equal(game.simulate(inputs).status, 'won')
  for (const input of inputs) branch.step(input)
  assert.equal(branch.stateKey(), game.stateKey())
  assert.equal(game.isFinished(), true)
  assert.equal(game.isDead(), false)
  assert.equal(game.reset().frame, 0)
  const replay = game.replay(solutions[1])
  const report = verify(level, replay)
  assert.ok(report.valid)
  assert.equal(report.frames, 554)
  assert.equal(report.history.length, 555)
  assert.equal(report.switchActivations, 3)
  assert.equal(verify(levels[0], replay).valid, false)
  assert.equal(verify(levels[1], [[1, Action.RIGHT]]).failureFrame, 1)
})
