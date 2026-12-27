import assert from 'node:assert/strict'
import { test } from 'node:test'
import { run } from 'switch'
import { levels } from 'switch/run/levels'
import { solutions } from 'switch/run/solutions'
import { arenas } from 'switch/run/duel/maps'
import { createSoloReplay, createDuelReplay, parseReplay } from 'switch/run/replay'

test('Run 单人回放以地图和按键为准，支持旧地图包并拒绝错图、错玩法和错版本', () => {
  const data = createSoloReplay({ ...levels[0], referenceFrames: 1 }, solutions[0])
  assert.equal(data.replay.mapId, '930bf5590f91dda7')
  assert.equal(data.map.referenceFrames, undefined)
  assert.equal(data.game, 'run')
  assert.deepEqual(parseReplay(JSON.parse(JSON.stringify(data))), data)
  assert.deepEqual(parseReplay({ map: levels[0], solution: solutions[0] }), data)
  for (const change of [
    { game: 'maze' },
    { engineVersion: '9' },
    { formatVersion: 2 },
    { map: levels[1] },
    { mode: 'duel' },
  ])
    assert.throws(() => parseReplay({ ...data, ...change }))
})

test('双人回放保留自定义选手，从赛道重新编译碰撞数据，拒绝非法输入和未完成对局', () => {
  const data = createDuelReplay(arenas[0], {
    map: arenas[0].id,
    bots: ['Alice', 'Bob'],
    inputs: [[[run.LIMIT, 0]], [[run.LIMIT, 0]]],
  })
  const copy = structuredClone(data)
  copy.arena.lanes[0].spawn.x = -1
  assert.deepEqual(parseReplay({ arena: copy.arena, match: copy.match }), data)
  assert.deepEqual(parseReplay(JSON.parse(JSON.stringify(data))), data)
  copy.match.inputs[0][0][1] = 3
  assert.throws(() => parseReplay(copy))
  copy.match.inputs[0] = copy.match.inputs[1] = [[10, 0]]
  assert.throws(() => parseReplay(copy))
  assert.throws(() => parseReplay({ ...data, arena: { ...data.arena, theme: 1000 } }))
})
