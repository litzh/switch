#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { basename } from 'node:path'
import { check, readInput, run, save } from '../run/check.ts'
import { baselineIds, type Baseline } from '../run/baselines.ts'
import { levels } from '../run/levels.ts'
import { arenas } from '../run/duel/maps.ts'
import { bots, type Bot } from '../run/duel/battle.ts'
import { baselineSource, gameSource, getDuelSdk, getOpponentSource } from '../run/resources.ts'
import { readSolver, runBatch, runTournament, standings } from '../run/runner/index.ts'
import { createDuelReplay, createSoloReplay, parseReplay } from '../run/replay.ts'

const usage = `Switch · Run
  switch-game run validate <map.json> [--preview map.svg]
  switch-game run verify <map.json> <solution.json> [--trace frames.json]
  switch-game run solve [--map 1|map.json] [--solver sprint|solver.ts] [--out replay.json]
  switch-game run batch [--map 1 ...] [--solver beam ...] [--jobs 1] [--out results.json]
  switch-game run duel [--arena bridges] [--player Racer --player agent.ts] [--seed 0] [--out replay.json]
  switch-game run tournament [--arena harbor ...] [--player Racer ...] [--seed 0 ...] [--jobs 1] [--out results.json]
  switch-game run replay <replay.json>
  switch-game run sdk [--out sdk.ts]

本地运行仅用于可信策略。单人地图编号 1～4。求解器有 ${baselineIds.join('、')}。
赛场有 ${arenas.map((a) => a.id).join('、')}。对手有 ${bots.join('、')}。输出路径必须是新文件。`

// Preserve distinct names when multiple submissions are called agent.ts.
function unique<T extends { id: string }>(entries: T[]) {
  const used = new Set<string>()
  return entries.map((entry) => {
    let id = entry.id
    for (let n = 2; used.has(id); n++) id = entry.id + '-' + n
    used.add(id)
    return { ...entry, id }
  })
}
function solver(id: string) {
  return baselineIds.includes(id as Baseline)
    ? { id, source: baselineSource(id as Baseline), baselineGame: gameSource() }
    : { id: basename(id), source: readSolver(id) }
}
function player(id: string) {
  return bots.includes(id as Bot)
    ? { id, source: getOpponentSource(id as Bot) }
    : { id: basename(id), source: readSolver(id) }
}

async function main([game, cmd, ...args]: string[]) {
  if (!game || game === '--help' || (game === 'run' && (!cmd || cmd === '--help')))
    return console.log(usage)
  if (game !== 'run') throw Error(usage)
  if (cmd === 'validate' || cmd === 'verify') return run(() => check([cmd, ...args]))
  if (cmd === 'replay') {
    if (args.length !== 1) throw Error(usage)
    const data = parseReplay(readInput(args[0], 2048))
    return console.log(
      JSON.stringify({
        valid: true,
        mode: data.mode,
        map: data.mode === 'solo' ? data.replay.mapId : data.arena.id,
      }),
    )
  }
  const many = { type: 'string', multiple: true } as const
  const file = { type: 'string' } as const
  const opts = {
    out: file,
    jobs: file,
    solver: many,
    map: many,
    player: many,
    arena: many,
    seed: many,
  }
  const allowed: Record<string, string[]> = {
    solve: ['solver', 'map'],
    batch: ['solver', 'map', 'jobs'],
    duel: ['player', 'arena', 'seed'],
    tournament: ['player', 'arena', 'seed', 'jobs'],
    sdk: [],
  }
  if (!Object.hasOwn(allowed, cmd)) throw Error(usage)
  const { values } = parseArgs({ args, options: opts })
  if (Object.keys(values).some((k) => k !== 'out' && !allowed[cmd].includes(k))) throw Error(usage)
  const { out } = values
  const concurrency = Number(values.jobs ?? 1)
  const emit = (data: unknown) =>
    out ? save(out, data) : console.log(typeof data === 'string' ? data : JSON.stringify(data))
  if (cmd === 'sdk') return emit(getDuelSdk())
  if (cmd === 'solve' || cmd === 'batch') {
    const single = cmd === 'solve'
    const maps =
      values.map?.map((key) => (/^[1-4]$/.test(key) ? levels[Number(key) - 1] : readInput(key))) ??
      (single ? [levels[0]] : levels)
    const solvers = unique((values.solver ?? (single ? ['sprint'] : baselineIds)).map(solver))
    if (single && (maps.length !== 1 || solvers.length !== 1)) throw Error(usage)
    const results = await runBatch({ maps, solvers, concurrency })
    if (!single) return emit(results)
    const game = results[0]
    if (!game.proof) {
      process.exitCode = 1
      return console.log(JSON.stringify(game))
    }
    return emit(createSoloReplay(maps[0], game.proof))
  }
  const single = cmd === 'duel'
  const fields =
    values.arena?.map((id) => {
      const field = arenas.find((a) => a.id === id)
      if (!field) throw Error('未知赛场 ' + id)
      return field
    }) ?? (single ? [arenas[0]] : arenas)
  const players = unique((values.player ?? (single ? bots.slice(0, 2) : bots)).map(player))
  const seeds = values.seed?.map(Number) ?? [0]
  if (single && (players.length !== 2 || fields.length !== 1 || seeds.length !== 1))
    throw Error(usage)
  const games = await runTournament({
    arenas: fields,
    players,
    seeds,
    swapSides: !single,
    concurrency,
  })
  if (single) return emit(createDuelReplay(fields[0], games[0].match))
  emit({ standings: standings(games), games })
}
main(process.argv.slice(2)).catch((error: Error) => {
  console.error(error.message)
  process.exitCode = 1
})
