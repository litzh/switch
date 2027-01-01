import { SWITCHES, RELEASES, ALL_SWITCHES, type Maze } from './game.ts'
import { analyze, layoutIssues, type MazeAnalysis } from './analysis.ts'
import type { Analysis } from './solver.ts'

export const tiers = ['入门', '进阶', '困难', '专家'] as const
export type Difficulty = (typeof tiers)[number]
export type Generated = { maze: Maze; analysis: MazeAnalysis; difficulty: Difficulty }

export function difficulty(a: Analysis | MazeAnalysis): Difficulty {
  const traps = 'deadlocks' in a ? a.deadlocks : null
  if (
    traps &&
    traps.routeDepth >= 10 &&
    traps.routeHidden >= 2 &&
    a.repeats >= 2 &&
    a.moves.length >= 40
  )
    return '专家'
  if (
    a.repeats >= 2 &&
    a.moves.length >= 28 &&
    (traps?.routeHidden || (a.visited >= 400 && a.collisions >= 20))
  )
    return '困难'
  if (a.moves.length >= 20 || a.visited >= 240 || a.repeats >= 2 || traps?.hidden) return '进阶'
  return '入门'
}

type Random = (n: number) => number
function random(seed: number): Random {
  // Mulberry32，所有随机选择都由本批次的种子驱动。
  return (n) => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), seed | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * n)
  }
}

const releaseCodes = Object.fromEntries(
  Object.entries(RELEASES).map(([code, colors]) => [colors, code]),
)
const codes = Object.fromEntries(Object.entries(SWITCHES).map(([code, colors]) => [colors, code]))

// 每个朝向都按颜色首次出现的次序重新命名，双色开关保留触发顺序。
function canonical(rows: string[]): string {
  const keys: string[] = []
  for (let turn = 0; turn < 4; turn++) {
    for (const view of [rows, rows.slice().reverse()]) {
      let palette = ''
      function color(c: string) {
        if (!palette.includes(c)) palette += c
        return 'RBY'[palette.indexOf(c)]
      }
      const key = view.join('/').replace(/[RBYrby1-9H-P]/g, (c) => {
        if (ALL_SWITCHES[c])
          return (RELEASES[c] ? releaseCodes : codes)[Array.from(ALL_SWITCHES[c], color).join('')]
        const alias = color(c.toUpperCase())
        return c === c.toUpperCase() ? alias : alias.toLowerCase()
      })
      keys.push(key)
    }
    rows = Array.from(rows[0], (_, i) =>
      rows
        .map((row) => row[i])
        .reverse()
        .join(''),
    )
  }
  return keys.sort()[0]
}

function shuffled<T>(values: T[], rand: Random) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = rand(i + 1)
    ;[values[i], values[j]] = [values[j], values[i]]
  }
  return values
}

type Lock = { fork: number; at: number; check: number; paired: boolean }
type Fork = { hub: number; first: number; second?: number }

// 在奇数行列放置房间，在相邻房间的中点放置通道、门或开关。
// 随机生长主路，预留侧室。只在同一段里开回路，避免从侧面绕过机关。
function floorPlan(
  w: number,
  h: number,
  length: number,
  locks: Lock[],
  rand: Random,
  release: boolean,
) {
  const dirs = [-w, w, -1, 1]
  for (let attempt = 0; attempt < 60; attempt++) {
    const cells = Array<string>(w * h).fill('#')
    const start = (1 + 2 * rand((h - 1) / 2)) * w + 1 + 2 * rand((w - 1) / 2)
    const route = [start]
    const forks: Fork[] = []
    const regions = new Map<number, number>()
    let zone = 0
    const next = (p: number) =>
      shuffled(
        dirs
          .map((d) => p + 2 * d)
          .filter((q) => cells[q] === '#' && q % w !== 0 && q % w !== w - 1),
        rand,
      )
    function extend(p: number) {
      const q = next(p)[0]
      if (q === undefined) return
      cells[(p + q) / 2] = cells[q] = '.'
      return q
    }
    cells[start] = 'S'
    regions.set(start, zone)
    for (let i = 0; i < length; i++) {
      const p = route[i]
      const lock = locks.find((s) => s.fork === i)
      if (lock) {
        let hub = extend(p)
        if (hub === undefined) break
        if (rand(3) === 0) hub = extend(hub) ?? hub
        if (lock.paired) {
          const first = extend(hub)
          const second = extend(hub)
          if (first === undefined || second === undefined) break
          forks.push({ hub, first, second })
        } else forks.push({ hub, first: hub })
      }
      const q = extend(p)
      if (q === undefined) break
      route.push(q)
      if (
        locks.some((s) => s.at === i || s.check === i) ||
        (!locks.length && [0, 1, 2, length - 1].includes(i)) ||
        (release && i >= length - 2)
      )
        zone++
      regions.set(q, zone)
    }
    if (route.length <= length) continue
    cells[route[length]] = 'G'
    // 房间的所有支路均继承原节点所在区段。预留的机关侧室不参加扩张。
    if (release && locks.length) regions.delete(route[length - 2])
    const frontier = route.slice(0, -1).filter((p) => regions.has(p))
    while (frontier.length) {
      const i = rand(frontier.length),
        p = frontier[i]
      const q = extend(p)
      if (q === undefined) frontier.splice(i, 1)
      else {
        regions.set(q, regions.get(p)!)
        frontier.push(q)
      }
    }
    for (const [p, z] of regions)
      for (const d of [1, w]) {
        const q = p + 2 * d
        if (z === regions.get(q) && cells[p + d] === '#' && rand(5) === 0) cells[p + d] = '.'
      }
    return { cells, route, forks }
  }
}

function candidate(tier: number, rand: Random, release: boolean): string[] | null {
  const expert = tier === 3
  const w = 9 + tier * 2 + 2 * rand(3),
    h = 9 + tier * 2 + 2 * rand(3)
  const locks: Lock[] = []
  let tail = 0
  for (let i = 0; i < (expert ? 2 : tier ? 1 : 0); i++) {
    const at = tail + 1 + rand(i ? 2 : 3)
    const check = at + (expert && i === 0 ? 6 + rand(2) : 2 + rand(tier === 1 ? 2 : 4))
    // 在门口安排岔路，走过头的那一步就可能无法挽回。
    // 松发版有额外的决策点，也可把岔路提前，要求折返找开关。
    const fork = release && rand(2) ? tail + rand(at - tail + 1) : at
    locks.push({ fork, at, check, paired: tier >= 2 && (i === 0 || rand(2) === 0) })
    tail = check + 1
  }
  const length = tier === 0 ? 5 + rand(4) : tail + 1 + rand(2) + (release ? 2 : 0)
  const plan = floorPlan(w, h, length, locks, rand, release)
  if (!plan) return null
  const { cells, route, forks } = plan
  const edge = (index: number) => (route[index] + route[index + 1]) / 2
  const palette = () => shuffled(['R', 'B', 'Y'], rand)
  const flip = new Set<string>()
  const wall = (c: string, open: boolean) => (flip.has(c) === open ? c : c.toLowerCase())
  const toggle = (c: string) => (flip.has(c) ? flip.delete(c) : flip.add(c))
  if (tier === 0) {
    // 入门保留单色教学。两道门间不设岔路捷径。
    const [a, b] = palette()
    cells[edge(0)] = (release ? releaseCodes : codes)[a]
    cells[route[1]] = release ? a.toLowerCase() : '.'
    cells[edge(1)] = a
    cells[edge(2)] = codes[b]
    cells[edge(length - 1)] = b
  }
  for (const [i, lock] of locks.entries()) {
    const { at, check } = lock
    const { hub, first, second } = forks[i]
    const [a, b, c] = palette()
    // 进入 a→b 时 a 在身后封闭。若从 b 返回，第二次触发又会封闭 b。
    // 远端的 c 门要求过门前就完成准备，错过仍可探索门前整片区域。
    cells[route[at]] = wall(a, true)
    cells[edge(at)] = codes[a + b]
    cells[route[at + 1]] = wall(b, true)
    cells[edge(check)] = wall(c, false)
    if (second !== undefined) {
      // 先用 x 开侧室，再触发深处的 c，最后返回第一枚开关复原两侧墙。
      // 交换第一枚的触发顺序，开门和复原所需的次数也随之改变。
      const [x, y] = rand(2) ? [a, b] : [b, a]
      cells[first] = codes[rand(2) ? x + y : y + x]
      cells[(hub + second) / 2] = wall(x, false)
      cells[second] = (release && rand(2) ? releaseCodes : codes)[y + c]
    } else {
      cells[first] = codes[(rand(2) ? a : b) + c]
    }
    // 部分长通道在折返处另设 b 门。即使已经无解，仍可以操作这道门。
    if (tier >= 2 && check - at >= 4 && rand(2)) {
      cells[edge(at + 1 + rand(check - at - 2))] = codes[b]
      cells[edge(check - 1)] = wall(b, false)
      toggle(b)
    }
    toggle(a)
    toggle(c)
  }
  if (release && tier > 0) {
    // 先按旧墙穿过，再让出口变实、下一格打开；踏入开关会过早关门。
    const [a, b] = palette()
    const i = length - 2
    cells[edge(i - 1)] = wall(b, true)
    cells[route[i]] = releaseCodes[a + b]
    cells[edge(i)] = wall(a, true)
    cells[route[i + 1]] = wall(a, false)
  }
  return Array.from({ length: h }, (_, i) => cells.slice(i * w, (i + 1) * w).join(''))
}

export function* generate(options: {
  seed: number
  count: number
  difficulty?: Difficulty
  maxAttempts?: number
  release?: boolean
}): Generator<Generated | null> {
  const { seed, count, maxAttempts = count * 20 } = options
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new RangeError('种子应为 0 至 4294967295 的整数')
  if (
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Number.isSafeInteger(maxAttempts) ||
    maxAttempts < 0
  )
    throw new RangeError('数量和最大尝试次数应为非负整数')
  if (options.difficulty !== undefined && !tiers.includes(options.difficulty))
    throw new RangeError('难度应为入门、进阶、困难或专家')
  const rand = random(seed)
  const seen = new Set<string>()
  for (let attempt = 0; attempt < maxAttempts && seen.size < count; attempt++) {
    const target = options.difficulty ?? tiers[seen.size % tiers.length]
    const tier = tiers.indexOf(target)
    const rows = candidate(tier, rand, options.release ?? false)
    if (rows) {
      const maze = {
        name: `${options.difficulty ?? '混合'} ${seed} · ${seen.size + 1}${options.release ? ' · 松发' : ''}`,
        rows,
      }
      if (layoutIssues(maze).length) {
        yield null
        continue
      }
      const analysis = analyze(maze, 25_000)
      if (
        analysis.status === 'solved' &&
        analysis.moves.length >= 8 &&
        analysis.repeats >= Math.min(tier, 2) &&
        analysis.deadlocks &&
        (tier === 0 || analysis.deadlocks.routeHidden > 0) &&
        difficulty(analysis) === target
      ) {
        const key = canonical(rows)
        if (!seen.has(key)) {
          seen.add(key)
          yield { maze, analysis, difficulty: target }
          continue
        }
      }
    }
    yield null
  }
}
