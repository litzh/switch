import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initial, prompt, solid, step, validate, verify, type Maze } from '../src/maze/game.ts'

const simple: Maze = { name: '直达', rows: ['S.G', '###', '...'], limit: 2 }

test('允许无边框地图，拒绝形状、格子、步数和起终点错误', () => {
  assert.deepEqual(validate(simple), [])
  const rows = ['S.G' + '.'.repeat(29), ...Array(31).fill('.'.repeat(32))]
  assert.deepEqual(validate({ ...simple, limit: 9999, rows }), [])
  for (const invalid of [
    null,
    42,
    {},
    { ...simple, name: ' ' },
    ...[0, 1.5, 10000, '12'].map((limit) => ({ ...simple, limit })),
    ...[
      null,
      [],
      ['S.G', '...'],
      ['SG', '..', '..'],
      ['S.G', 1, '...'],
      ['S.G', '...', '..'],
      ['S.G', '...', '.?.'],
      ['S.S', '...', '..G'],
      ['S.G', '...', 'G..'],
      ['...', '...', '...'],
      ['S.G', ...Array(32).fill('...')],
      rows.map((row) => row + '.'),
    ].map((rows) => ({ ...simple, rows })),
  ]) {
    assert.ok(validate(invalid).length)
  }
  const invalid = { ...simple, limit: 0 }
  assert.throws(() => initial(invalid))
  assert.throws(() => prompt(invalid))
  assert.equal(verify(invalid, 'RR').ok, false)
})

test('全局墙按通道翻转，三种单色和六种有序双色开关各自循环', () => {
  for (let mask = 0; mask < 8; mask++) {
    assert.equal(solid('#', mask), true)
    for (const tile of 'SG.123456789') assert.equal(solid(tile, mask), false)
    for (const [bit, upper] of [...'RBY'].entries()) {
      assert.equal(solid(upper, mask), !(mask & (1 << bit)))
      assert.equal(solid(upper.toLowerCase(), mask), Boolean(mask & (1 << bit)))
    }
  }
  const cycles = [
    [1, 1],
    [2, 2],
    [4, 4],
    [1, 4],
    [4, 1],
    [1, 2],
    [2, 1],
    [2, 4],
    [4, 2],
  ]
  for (const [i, [a, b]] of cycles.entries()) {
    const maze = { ...simple, rows: ['###', `S${i + 1}G`, '###'], limit: 8 }
    const { states, ok } = verify(maze, 'RLRLRLRR')
    assert.equal(ok, true)
    assert.deepEqual(
      states.map((s) => s.mask),
      [0, a, a, a ^ b, a ^ b, b, b, 0, 0],
    )
    assert.deepEqual([...states[1].phases], i < 3 ? [] : [4])
    assert.equal(states.at(-1)!.phases.size, 0)
  }
})

test('相邻同类开关按格子记忆，回溯后可以从原状态继续', () => {
  const maze = { ...simple, rows: ['####', 'S44G', '####'], limit: 5 }
  const { states, ok } = verify(maze, 'RRLRR')
  assert.equal(ok, true)
  assert.deepEqual(
    states.map((s) => s.mask),
    [0, 1, 0, 4, 0, 0],
  )
  assert.deepEqual(
    states.map((s) => [...s.phases]),
    [[], [5], [5, 6], [6], [], []],
  )
  const branch = step(maze, states[2], 'R')
  assert.equal(branch.status, 'won')
  assert.deepEqual([...branch.phases], [5, 6])
})

test('手动撞墙和越界不消耗步数，序列验证会在非法步骤前停止', () => {
  const start = initial(simple)
  for (const move of ['L', 'U', 'D'] as const) {
    assert.equal(step(simple, start, move), start)
    const result = verify(simple, move + 'RR')
    assert.equal(result.ok, false)
    assert.equal(result.errorStep, 1)
    assert.match(result.message, move === 'D' ? /撞墙/ : /越界/)
    assert.deepEqual(result.states, [start])
  }
  const maze = { ...simple, rows: ['S1rG', '####', '....'], limit: 4 }
  const blocked = verify(maze, 'RRR')
  assert.equal(blocked.errorStep, 2)
  assert.match(blocked.message, /第 1 行第 3 列，r/)
  assert.equal(verify({ ...maze, rows: ['S1RG', '####', '....'] }, 'RRR').ok, true)
})

test('最后一步到达也有效，耗尽、未完成、终点后有多余输入都失败', () => {
  const success = verify(simple, 'RR')
  assert.equal(success.ok, true)
  const end = success.states.at(-1)!
  assert.equal(end.status, 'won')
  assert.equal(step(simple, end, 'L'), end)
  assert.equal(verify(simple, 'R').ok, false)
  const lost = verify(simple, 'RL')
  assert.equal(lost.ok, false)
  const last = lost.states.at(-1)!
  assert.equal(last.status, 'lost')
  assert.equal(step(simple, last, 'R'), last)
  for (const extra of ['RLRR', 'RRR']) {
    const result = verify(simple, extra)
    assert.equal(result.ok, false)
    assert.equal(result.errorStep, 3)
    assert.equal(result.states.length, 3)
  }
})

test('允许大小写、空白和单个纯文本代码块，拒绝解释、标点和超长回答', () => {
  for (const text of ['r R\n', '\n```text\r\nr\tr\r\n```', '```\nRR\n```']) {
    const result = verify(simple, text)
    assert.equal(result.ok, true)
    assert.equal(result.moves, 'RR')
  }
  for (const invalid of ['', '  ', '答案 RR', 'R,R', 'RR!', 'R2', ' '.repeat(65536) + 'RR']) {
    assert.equal(verify(simple, invalid).ok, false)
  }
  assert.equal(verify(simple, 'R?R').errorStep, 2)
})

test('题目包含原图、限制、按键与开关规则，不传递名称或附加答案', () => {
  const custom = { ...simple, name: '隐藏提示', solution: '隐藏答案' }
  const text = prompt(custom)
  assert.ok(text.includes(simple.rows.join('\n')))
  for (const value of ['尽量减少步数', 'U 上', '4=R→Y', '9=Y→B', '独立', '禁止'])
    assert.ok(text.includes(value))
  assert.doesNotMatch(text, /隐藏|最优|最短|\d+\s*步/)
  assert.equal(text, prompt({ name: '另一个名字', rows: simple.rows }))
})
