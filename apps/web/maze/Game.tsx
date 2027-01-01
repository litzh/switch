import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CircleAlert,
  Footprints,
  Layers,
  RotateCcw,
  Route,
  Trophy,
  Undo2,
} from 'lucide-react'
import { initial, step, type Direction, type Maze, type State } from 'switch/maze'
import { Board, Legend, Tile } from './Board.tsx'
import { CopyButton, tone } from './common.tsx'
import { useTask } from './useTask.ts'

const hints = {
  trapped: '已被困住，四周无路可走',
  dead: '已进入死局，终点不可达',
  'over-limit': '仍有路可走，但剩余步数不足',
  unknown: '搜索达到上限，暂时无法判断',
  ok: '',
}

const keys: Record<string, Direction> = {
  ArrowUp: 'U',
  w: 'U',
  ArrowDown: 'D',
  s: 'D',
  ArrowLeft: 'L',
  a: 'L',
  ArrowRight: 'R',
  d: 'R',
}
const controls = [
  ['U', ArrowUp, '向上'],
  ['L', ArrowLeft, '向左'],
  ['D', ArrowDown, '向下'],
  ['R', ArrowRight, '向右'],
] as const

export function WallStatus({ mask }: { mask: number }) {
  return (
    <section>
      <h3>
        <Layers />
        色墙状态
      </h3>
      <div className="channels">
        {['R', 'B', 'Y'].map((tile, i) => (
          <span key={tile} title={['红', '蓝', '黄'][i] + '色大写墙，小写墙状态相反'}>
            <i>
              <Tile tile={tile} mask={mask} />
            </i>
            <b>{tile}</b>
            {mask & (1 << i) ? '虚影' : '实体'}
          </span>
        ))}
      </div>
    </section>
  )
}

export type Play = { states: State[]; moves: string }
export const startPlay = (maze: Maze): Play => ({ states: [initial(maze)], moves: '' })

type GameProps = {
  maze: Maze
  play: Play
  setPlay: (p: Play) => void
  sound: boolean
  deadlockHints: boolean
  toggleDeadlockHints: () => void
  title: ReactNode
  next?: () => void
  finish: () => void
}
export function Game({
  maze,
  play,
  setPlay,
  sound,
  deadlockHints,
  toggleDeadlockHints,
  title,
  next,
  finish,
}: GameProps) {
  const { states, moves } = play
  const state = states.at(-1)!
  const [pressed, setPressed] = useState<Direction>()
  const [blocked, setBlocked] = useState(false)
  const history = useRef<HTMLDivElement>(null)
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined)
  const won = state.status === 'won'
  const ended = state.status !== 'playing'
  const shouldCheck = won || (!ended && (deadlockHints || maze.limit !== undefined))
  const query = useMemo(
    () => (shouldCheck ? { type: 'check' as const, maze, state } : undefined),
    [maze, state, shouldCheck],
  )
  const result = useTask(query, won ? 0 : 55)
  const hint =
    result?.type === 'hint' && (deadlockHints || result.value === 'over-limit')
      ? hints[result.value]
      : result?.type === 'error' && !ended && deadlockHints
        ? '暂时无法判断当前局面'
        : ''

  function move(d: Direction) {
    if (ended) return
    const updated = step(maze, state, d)
    setPressed(d)
    setBlocked(updated === state)
    clearTimeout(timeout.current)
    timeout.current = setTimeout(() => {
      setPressed(undefined)
      setBlocked(false)
    }, 170)
    if (updated !== state) {
      setPlay({ states: [...states, updated], moves: moves + d })
      if (updated.status === 'won') finish()
    }
    if (sound)
      tone(
        updated === state
          ? 'block'
          : updated.status === 'won'
            ? 'won'
            : state.mask !== updated.mask
              ? 'toggle'
              : 'step',
      )
  }
  function undo() {
    if (moves) setPlay({ states: states.slice(0, -1), moves: moves.slice(0, -1) })
  }
  function reset() {
    setPlay(startPlay(maze))
  }
  useEffect(() => () => clearTimeout(timeout.current), [])
  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight
  }, [moves])
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        document.querySelector('dialog[open]') ||
        e.isComposing
      )
        return
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (keys[key]) {
        e.preventDefault()
        move(keys[key])
      }
      if (key === 'z' || key === 'Backspace') {
        e.preventDefault()
        undo()
      }
      if (key === 'r') reset()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <>
      <div className="toolbar">
        {title}
        <div className="actions">
          <button
            className="btn"
            aria-label="撤销"
            title="撤销 (Z)"
            disabled={!moves}
            onClick={undo}
          >
            <Undo2 />
            撤销
          </button>
          <button className="btn" aria-label="重置" title="重置 (R)" onClick={reset}>
            <RotateCcw />
            重置
          </button>
        </div>
      </div>
      <div className="workspace">
        <div className={'map-area' + (blocked ? ' blocked' : '')}>
          <Board maze={maze} state={state} move={move} />
          {hint ? (
            <div className="warning" role="status">
              <CircleAlert />
              {hint}
              {moves && result?.type === 'hint' && result.value !== 'unknown' && (
                <button onClick={undo}>退回一步</button>
              )}
            </div>
          ) : (
            <Legend />
          )}
        </div>
        <aside className="panel play-panel">
          <section className="counter">
            <div className="row">
              <h3>
                <Footprints />
                移动步数
              </h3>
              <div className="score">
                <b data-testid="steps">{state.steps}</b>
                {maze.limit ? ' / ' + maze.limit : <span className="free">不限步</span>}
              </div>
            </div>
            {maze.limit && (
              <div className="meter">
                <div style={{ width: (100 * state.steps) / maze.limit + '%' }} />
              </div>
            )}
            <button
              className="deadlock-toggle"
              role="switch"
              aria-checked={deadlockHints}
              title="终点不再可达时提醒"
              onClick={toggleDeadlockHints}
            >
              <CircleAlert />
              死局提示
              <span aria-hidden="true" />
            </button>
          </section>
          <WallStatus mask={state.mask} />
          <section className="history">
            <div className="row">
              <h3>
                <Route />
                移动记录
              </h3>
              <CopyButton iconOnly label="复制记录" text={moves} />
            </div>
            <div ref={history} className="log" aria-live="polite">
              {moves || <span>还没有移动记录</span>}
            </div>
          </section>
          {ended ? (
            <section className="outcome" role="status">
              <Trophy />
              <h2>{won ? '关卡完成' : '步数已用完'}</h2>
              <div className="total">
                {!won ? (
                  '0 分'
                ) : result?.type === 'win' && result.score !== null ? (
                  <>
                    <strong>{result.score} 分</strong>
                    <span>最短 {result.optimal} 步</span>
                  </>
                ) : result ? (
                  '已获 70 分，效率分待定'
                ) : (
                  '计分中…'
                )}
              </div>
              {won && next ? (
                <button className="btn primary" onClick={next}>
                  下一关
                  <ArrowRight />
                </button>
              ) : (
                <button className="btn primary" onClick={reset}>
                  <RotateCcw />
                  重新挑战
                </button>
              )}
            </section>
          ) : (
            <section className="controls">
              <div className="dpad">
                {controls.map(([key, Icon, label]) => (
                  <button
                    key={key}
                    className={pressed === key ? 'pressed' : ''}
                    onClick={() => move(key)}
                    aria-label={label}
                  >
                    <Icon />
                  </button>
                ))}
              </div>
              <p>
                使用方向键或 <kbd>WASD</kbd> 移动
              </p>
            </section>
          )}
        </aside>
      </div>
    </>
  )
}
