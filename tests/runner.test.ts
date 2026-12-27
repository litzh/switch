import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { arena } from 'switch/run/duel/maps'
import { replay } from 'switch/run/duel/battle'
import { levels } from 'switch/run/levels'
import { baselineSource, gameSource } from 'switch/run/resources'
import {
  check,
  localDuelExecutor,
  localSolverExecutor,
  raceBots,
  runDuel,
  runSolver,
  runBatch,
  runTournament,
  standings,
} from 'switch/run/runner'

const sprint = { id: 'sprint', source: baselineSource('sprint'), baselineGame: gameSource() }
const empty = { id: 'empty', source: 'export function solve() { return [] }' }
const dash = arena('dash', '短跑', 0, '', [
  ...Array(7).fill('................'),
  '.S.T........G...',
  '################',
  '################',
])
function bot(id: string, key: number) {
  return {
    id,
    source: `
      import { TURN } from './sdk.ts'
      let last = -1
      export function init(map, {seed}) { last = 0 }
      export function act(state) {
        if (last !== state.frame) throw Error('非连续帧')
        last += TURN
        return Array(TURN).fill(${key})
      }`,
  }
}

test('批量模拟按地图和求解器顺序返回，宿主执行器可托管进程', async () => {
  const directories: string[] = []
  const progress: number[] = []
  const results = await runBatch({
    maps: [levels[0], levels[0]],
    solvers: [sprint, empty],
    concurrency: 2,
    executor(job, run) {
      directories.push(job.cwd)
      return localSolverExecutor(job, run)
    },
    onProgress(done, total, game) {
      assert.equal(total, 4)
      assert.equal(game.solver, [sprint, empty][game.solverIndex].id)
      progress.push(done)
    },
  })
  assert.deepEqual(progress, [1, 2, 3, 4])
  assert.equal(new Set(directories).size, 4)
  assert.ok(directories.every((dir) => !existsSync(dir)))
  assert.deepEqual(
    results.map((r) => [r.mapIndex, r.solver, r.status]),
    [
      [0, 'sprint', 'ok'],
      [0, 'empty', 'unsolved'],
      [1, 'sprint', 'ok'],
      [1, 'empty', 'unsolved'],
    ],
  )
  assert.deepEqual(results[0].proof, results[2].proof)
  assert.equal(
    results[0].frames,
    results[0].proof!.moves.reduce((sum, [n]) => sum + n, 0),
  )
})

test('默认求解器没有模拟器访问权，运行失败不会得到通关证明', async () => {
  const run = (source: string) => runSolver(source, levels[0], { timeoutMs: 3000 })
  assert.equal((await run(sprint.source)).status, 'error')
  for (const source of [
    'export function solve(){return [[1,2]]}',
    'export function solve(){return [[1,3]]}',
    'export function solve(){return {frames:1}}',
  ]) {
    const result = await run(source)
    assert.equal(result.status, 'invalid')
    assert.equal(result.proof, undefined)
  }
})

test('宿主取消批次后，结束运行中的进程、清理工作区并停止分发', async () => {
  const controller = new AbortController()
  const directories: string[] = []
  await assert.rejects(
    runBatch({
      maps: levels,
      solvers: [{ id: 'spin', source: 'export function solve(){while(true){}}' }],
      signal: controller.signal,
      executor(job, run) {
        directories.push(job.cwd)
        const result = localSolverExecutor(job, run)
        controller.abort(Error('测试取消'))
        return result
      },
    }),
    /测试取消/,
  )
  assert.equal(directories.length, 1)
  assert.ok(!existsSync(directories[0]))
})

test('任意两个独立 AI 可对战，按键记录可重演，每场关闭双方执行环境', async () => {
  let closed = 0
  const game = await runDuel({
    arena: dash,
    players: [bot('east', 10), bot('wait', 0)],
    seed: 42,
    executor(job) {
      return {
        ...localDuelExecutor(job),
        cleanup: async () => {
          closed++
        },
      }
    },
  })
  assert.equal(closed, 2)
  assert.deepEqual(game.match.bots, ['east', 'wait'])
  assert.deepEqual(
    game.stats.map((s) => s.result),
    ['win', 'loss'],
  )
  const race = replay(dash, game.match)
  assert.equal(race.end.frame, game.stats[0].frames)
  assert.equal(race.end.result, 0)
  const builtins = raceBots(dash, ['Racer', 'Saboteur'], { turnMs: 150 })
  assert.notEqual(replay(dash, builtins).end.result, null)
})

test('对战策略首轮检查、非法输入和对方启动失败时的进程清理', async () => {
  assert.deepEqual((await check(bot('valid', 10).source, dash)).keys, Array(6).fill(10))
  await assert.rejects(check(bot('invalid', 3).source, dash), /按键/)
  let starts = 0
  let stopped = false
  await assert.rejects(
    runDuel({
      arena: dash,
      players: [bot('a', 10), bot('b', 0)],
      executor(job) {
        if (++starts === 2) throw Error('无法启动')
        return {
          ...localDuelExecutor(job),
          cleanup: async () => {
            stopped = true
          },
        }
      },
    }),
    /无法启动/,
  )
  assert.equal(stopped, true)
})

test('循环赛与挑战赛支持多种子、换边、进度通知和积分汇总', async () => {
  const players = [bot('a', 10), bot('b', 10), bot('c', 10)]
  const common = { arenas: [dash], players, concurrency: 2 }
  const roundRobin = await runTournament({ ...common, swapSides: false })
  assert.deepEqual(
    roundRobin.map((g) => g.match.bots),
    [
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'c'],
    ],
  )
  const notifications: number[] = []
  const games = await runTournament({
    ...common,
    format: 'challenge',
    seeds: [3, 4],
    onProgress(done, total) {
      assert.equal(total, 8)
      notifications.push(done)
    },
  })
  assert.deepEqual(notifications, [1, 2, 3, 4, 5, 6, 7, 8])
  assert.deepEqual(
    games.map((g) => [g.seed, ...g.match.bots]),
    [
      [3, 'a', 'b'],
      [3, 'b', 'a'],
      [4, 'a', 'b'],
      [4, 'b', 'a'],
      [3, 'a', 'c'],
      [3, 'c', 'a'],
      [4, 'a', 'c'],
      [4, 'c', 'a'],
    ],
  )
  assert.deepEqual(standings(games)[0], { id: 'a', wins: 4, draws: 0, losses: 4, points: 12 })
  await assert.rejects(runTournament({ ...common, seeds: [-1] }), /种子/)
  await assert.rejects(runTournament({ ...common, players: [players[0], players[0]] }), /编号/)
  await assert.rejects(runTournament({ ...common, concurrency: 0 }), /并发/)
})
