import { useMemo, useState } from 'react'
import { ChartNoAxesColumn, ChevronRight, Route } from 'lucide-react'
import {
  difficulty,
  initial,
  step,
  type Deadlocks,
  type Direction,
  type Maze,
  type MazeAnalysis,
} from 'switch/maze'
import { CopyButton, Dialog } from './common.tsx'
import { Board } from './Board.tsx'

function Replay({
  maze,
  example,
  close,
}: {
  maze: Maze
  example: NonNullable<Deadlocks['example']>
  close: () => void
}) {
  const { prefix, continuation } = example
  const moves = prefix + continuation
  const at = prefix.length
  const [frame, seek] = useState(at)
  const states = useMemo(() => {
    const m = { ...maze, limit: undefined }
    const path = [initial(m)]
    for (const dir of moves) path.push(step(m, path[path.length - 1], dir as Direction))
    return path
  }, [maze, moves])
  return (
    <Dialog title="死局回放" close={close}>
      <div className="trap-replay">
        <Board maze={maze} state={states[frame]} trail={states.slice(0, frame + 1)} />
        <div className="row">
          <b data-dead={frame >= at}>
            {frame < at
              ? '仍可通关'
              : frame === at
                ? '进入死局'
                : '死局中又走了 ' + (frame - at) + ' 步'}
          </b>
          <span>
            第 {frame} / {moves.length} 步
          </span>
        </div>
        <input
          type="range"
          aria-label="死局回放步数"
          min="0"
          max={moves.length}
          value={frame}
          onChange={(e) => seek(Number(e.target.value))}
        />
        <div className="actions">
          <button className="btn" onClick={() => seek(at - 1)}>
            失误前
          </button>
          <button className="btn" onClick={() => seek(at)}>
            第 {at} 步
          </button>
          {continuation && (
            <button className="btn" onClick={() => seek(moves.length)}>
              再走 {continuation.length} 步
            </button>
          )}
        </div>
        <p>
          第 {at} 步走了 {prefix.at(-1)}，从此无法到达终点。
          {continuation ? '拖动滑块查看之后还能走多远。' : '此时已经无路可走。'}
        </p>
        <div className="row">
          <code>
            {prefix.slice(0, -1)}
            <mark>{prefix.at(-1)}</mark>
            {continuation}
          </code>
          <CopyButton label="复制死局路线" text={moves} iconOnly />
        </div>
      </div>
    </Dialog>
  )
}

function DeadlockFacts({ data, maze }: { data: Deadlocks; maze: Maze }) {
  const [replay, setReplay] = useState<Deadlocks['example']>()
  const { dead, reachable, earliest, routeExample, example } = data
  return (
    <>
      <div className="facts">
        <span>
          死局状态 / 可达状态
          <b>
            {dead.toLocaleString()} / {reachable.toLocaleString()}（
            {((100 * dead) / reachable).toFixed(1)}%）
          </b>
        </span>
        <span>
          完全被困 / 仍可移动
          <b>
            {data.trapped} / {dead - data.trapped}
          </b>
        </span>
        <span>
          死局入口 / 其中隐蔽入口
          <b>
            {data.entrances} / {data.hidden}
          </b>
        </span>
        <span>
          最早进入死局
          <b>{earliest === null ? '无' : earliest === 0 ? '起点' : '第 ' + earliest + ' 步'}</b>
        </span>
        <span>
          最大隐蔽深度<b>{data.depth} 步</b>
        </span>
        {dead < reachable && (
          <>
            <span>
              参考路线 · 关键决策 / 其中隐蔽决策
              <b>
                {data.critical} / {data.routeHidden}
              </b>
            </span>
            <span>
              参考路线 · 最大隐蔽深度<b>{data.routeDepth} 步</b>
            </span>
          </>
        )}
      </div>
      {routeExample && (
        <button className="btn primary" onClick={() => setReplay(routeExample)}>
          <Route />
          回放参考路线上的失误
        </button>
      )}
      {example && (!routeExample || data.depth > data.routeDepth) && (
        <button className="link" onClick={() => setReplay(example)}>
          回放全图最深死局
          <ChevronRight />
        </button>
      )}
      {replay && <Replay maze={maze} example={replay} close={() => setReplay(undefined)} />}
      <p>
        不计限步。从有解状态走一步变成无解，算一个死局入口。走错后还能移动，算隐蔽入口。深度按从入口到最远可达格的最短距离计算。
      </p>
      <p>
        参考路线上，能一步走入死局的位置记作关键决策。能一步走入隐蔽死局的，记作隐蔽决策。同一步有多个错误方向只计一次。
      </p>
    </>
  )
}

export function AnalysisPanel({ analysis, maze }: { analysis: MazeAnalysis; maze: Maze }) {
  const [show, setShow] = useState(false)
  const { moves, paths, visited, collisions, repeats, deadlocks: d, status } = analysis
  const solved = status === 'solved'
  const level = solved && d ? difficulty(analysis) : undefined
  const total = paths === 1_000_000 ? '100 万条及以上' : paths.toLocaleString() + ' 条'
  return (
    <>
      <div className={'insights' + (solved ? '' : ' notice')}>
        {level && (
          <span className="tier" data-tier={level}>
            {level}
          </span>
        )}
        {solved ? (
          <>
            <strong>最短 {moves.length} 步</strong>
            <span className="count">
              {!d
                ? '死局未知'
                : d.hidden
                  ? '隐蔽入口 ' + d.hidden + ' · 深度 ' + d.depth + ' 步'
                  : d.dead
                    ? '死局入口 ' + d.entrances
                    : '无死局'}
            </span>
          </>
        ) : (
          <span role="status">
            {status === 'unsolvable'
              ? '地图无解，起点无法到达终点。'
              : '已达到搜索上限，暂时无法判断是否有解。'}
            已检查 {visited.toLocaleString()} 个状态。
          </span>
        )}
        <button className="link" onClick={() => setShow(true)}>
          <ChartNoAxesColumn />
          分析详情
          <ChevronRight />
        </button>
      </div>
      {solved && maze.limit !== undefined && maze.limit < moves.length && (
        <p className="error">手动限步低于最短步数，无法在限步内通关。</p>
      )}
      {show && (
        <Dialog title="关卡分析" close={() => setShow(false)}>
          <h3>不可逆死局</h3>
          {d ? (
            <DeadlockFacts data={d} maze={maze} />
          ) : (
            <p>达到搜索上限，无法确定死局分布和难度。</p>
          )}
          <h3>最短路搜索{level && ' · ' + level}</h3>
          <div className="facts">
            {solved && (
              <>
                <span>
                  最短步数<b>{moves.length}</b>
                </span>
                <span>
                  最短路线<b>{total}</b>
                </span>
              </>
            )}
            <span>
              搜索状态<b>{visited.toLocaleString()}</b>
            </span>
            {solved && (
              <span>
                重踩的双色开关<b>{repeats} 枚</b>
              </span>
            )}
            <span>
              同位置和墙色下出现多种开关状态<b>{collisions} 处</b>
            </span>
          </div>
          {solved && (
            <>
              <p>
                难度由搜索数据估算。重踩和决策只统计下面这条最短路线。专家档至少 40 步，重踩至少 2
                枚双色开关，有至少 2 处隐蔽决策，其中一处深度至少 10 步。
              </p>
              <details>
                <summary>查看参考最短路线</summary>
                <pre>{moves}</pre>
                <CopyButton label="复制路线" text={moves} />
              </details>
            </>
          )}
        </Dialog>
      )}
    </>
  )
}
