import { initial, step, type Direction, type Maze, type State } from './game.ts'

type Example = { prefix: string; continuation: string }
export type Deadlocks = {
  reachable: number
  dead: number
  trapped: number
  entrances: number
  hidden: number
  earliest: number | null
  depth: number
  critical: number
  routeHidden: number
  routeDepth: number
  example?: Example
  routeExample?: Example
}

const directions = 'UDLR'
const maxExpansions = 15_000_000

// 每个状态的四条出边依次编号为 4 * id + 方向序号，-1 表示该方向不可走。
// 只保存首次到达的父边，生成见证时才回溯动作。
function path(parent: ArrayLike<number>, from: number, to: number): string {
  const moves: string[] = []
  while (to !== from) {
    const edge = parent[to]
    moves.push(directions[edge % 4])
    to = Math.floor(edge / 4)
  }
  return moves.reverse().join('')
}

function graph(maze: Maze, budget: number) {
  const states = [initial(maze)]
  const width = maze.rows[0].length
  const parent = [-1]
  const edges: number[] = []
  const liveQueue: number[] = []

  // 为每种相位组合分配编号。只有相位变化时才需排序，确保与触发顺序无关。
  const phaseIds = new Map([['', 0]])
  const phases = [0]
  function key(s: State, phase: number) {
    return ((phase * maze.rows.length + s.y) * width + s.x) * 8 + s.mask
  }
  const ids = new Map([[key(states[0], 0), 0]])
  for (let i = 0; i < states.length; i++) {
    const state = states[i]
    if (state.status === 'won') {
      liveQueue.push(i)
      edges.push(-1, -1, -1, -1)
      continue
    }
    for (const move of directions) {
      const next = step(maze, state, move as Direction)
      if (next === state) {
        edges.push(-1)
        continue
      }
      let phase = phases[i]
      if (next.phases !== state.phases) {
        const name = [...next.phases].sort((a, b) => a - b).join(',')
        phase = phaseIds.get(name) ?? phaseIds.size
        if (phase === phaseIds.size) phaseIds.set(name, phase)
      }
      const k = key(next, phase)
      let id = ids.get(k)
      if (id === undefined) {
        if (states.length >= budget) return null
        id = states.length
        ids.set(k, id)
        states.push(next)
        phases.push(phase)
        parent.push(edges.length)
      }
      edges.push(id)
    }
  }

  // 以入边链表反向遍历，避免每个状态单独分配邻接表。
  const head = new Int32Array(states.length).fill(-1)
  const previous = new Int32Array(edges.length)
  for (let e = 0; e < edges.length; e++) {
    const to = edges[e]
    if (to < 0) continue
    previous[e] = head[to]
    head[to] = e
  }
  const live = new Uint8Array(states.length)
  for (const id of liveQueue) live[id] = 1
  for (let i = 0; i < liveQueue.length; i++) {
    for (let e = head[liveQueue[i]]; e >= 0; e = previous[e]) {
      const id = Math.floor(e / 4)
      if (live[id]) continue
      live[id] = 1
      liveQueue.push(id)
    }
  }
  return { states, edges, parent, live, dead: states.length - liveQueue.length }
}

// 忽略限步。route 传入 solve 的代表最短解，无解时传空串。
// 完整图超过 maxStates，或各入口的深度搜索合计超过 1500 万次节点展开，均返回 null。
export function deadlocks(maze: Maze, route: string, maxStates = 120_000): Deadlocks | null {
  const budget = Math.floor(maxStates)
  if (!(budget >= 1)) return null
  const g = graph({ ...maze, limit: undefined }, budget)
  if (!g) return null
  const { states, edges, parent, live, dead } = g
  const reachable = states.length
  const result: Deadlocks = {
    reachable,
    dead,
    trapped: 0,
    entrances: 0,
    hidden: 0,
    earliest: null,
    depth: 0,
    critical: 0,
    routeHidden: 0,
    routeDepth: 0,
  }
  if (!dead) return result

  const routeAt = new Map<number, number>()
  let current = 0
  for (let i = 0; i < route.length; i++) {
    routeAt.set(current, i)
    current = edges[current * 4 + directions.indexOf(route[i])]
  }
  function movable(id: number) {
    for (let d = 0; d < 4; d++) if (edges[id * 4 + d] >= 0) return true
    return false
  }

  // 入口按边计数，深度按目标状态去重。同一状态可选多个错误方向，仍只算一个决策点。
  const entries = new Map<number, { edge: number; routeEdge?: number }>()
  for (let i = 0; i < reachable; i++) {
    if (!live[i]) {
      result.earliest ??= states[i].steps
      if (!movable(i)) result.trapped++
      continue
    }
    let critical = false
    let hidden = false
    for (let edge = i * 4; edge < i * 4 + 4; edge++) {
      const id = edges[edge]
      if (id < 0 || live[id]) continue
      result.entrances++
      const canMove = movable(id)
      if (canMove) result.hidden++
      if (!entries.has(id)) entries.set(id, { edge })
      if (routeAt.has(i)) {
        entries.get(id)!.routeEdge = edge
        critical = true
        hidden ||= canMove
      }
    }
    if (critical) result.critical++
    if (hidden) result.routeHidden++
  }
  if (!entries.size) return result

  // 死局的后继必然仍是死局。每个入口独立 BFS，按状态展开，但仅首次抵达
  // 每个格子时更新最远处。用入口编号标记本轮访问，避免逐轮清空整张表。
  const width = maze.rows[0].length
  const positions = Uint16Array.from(states, (s) => s.y * width + s.x)
  const queue = new Int32Array(reachable)
  const back = new Int32Array(reachable)
  const visited = new Uint32Array(reachable)
  const cells = new Uint32Array(width * maze.rows.length)
  let remaining = maxExpansions
  for (const [root, { edge, routeEdge }] of entries) {
    const mark = root + 1
    let farthest = root
    let size = 1
    queue[0] = root
    visited[root] = mark
    for (let i = 0; i < size; i++) {
      if (--remaining < 0) return null
      const id = queue[i]
      const pos = positions[id]
      if (cells[pos] !== mark) {
        cells[pos] = mark
        farthest = id
      }
      for (let e = id * 4; e < id * 4 + 4; e++) {
        const next = edges[e]
        if (next < 0 || visited[next] === mark) continue
        visited[next] = mark
        back[next] = e
        queue[size++] = next
      }
    }
    const continuation = path(back, root, farthest)
    if (!result.example || continuation.length > result.depth) {
      const prefix = path(parent, 0, Math.floor(edge / 4)) + directions[edge % 4]
      result.example = { prefix, continuation }
      result.depth = continuation.length
    }
    if (
      routeEdge !== undefined &&
      (!result.routeExample || continuation.length > result.routeDepth)
    ) {
      const offset = routeAt.get(Math.floor(routeEdge / 4))!
      const prefix = route.slice(0, offset) + directions[routeEdge % 4]
      result.routeExample = { prefix, continuation }
      result.routeDepth = continuation.length
    }
  }
  return result
}
