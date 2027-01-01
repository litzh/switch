import { createContext, useContext, useRef, type CSSProperties } from 'react'
import { ALL_SWITCHES, RELEASES, solid, type Direction, type Maze, type State } from 'switch/maze'
import './release.css'
import './perspective.css'

export const RaisedView = createContext(true)

const ink = '#181930'
const colors: Record<string, [string, string, string, string]> = {
  R: ['红', '#ff5e74', '#b32950', '#ffadb1'],
  B: ['蓝', '#459bff', '#235ac6', '#8fe0ff'],
  Y: ['黄', '#ffca41', '#c47a1d', '#fff19c'],
}

export function tileName(tile: string, mask = 0, second = false) {
  const fixed: Record<string, string> = { '#': '实墙', '.': '空地', S: '起点', G: '终点' }
  if (fixed[tile]) return fixed[tile]
  const cycle = ALL_SWITCHES[tile]
  if (cycle) {
    const a = colors[cycle[0]][0]
    const b = cycle.length > 1 ? colors[cycle[1]][0] : ''
    const order = b ? (second ? b + '→' + a : a + '→' + b) : a + '色'
    return order + (RELEASES[tile] ? '松发开关' : '踏入开关')
  }
  return colors[tile.toUpperCase()][0] + (solid(tile, mask) ? '色实墙' : '色虚墙')
}

function Robot() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <ellipse
        className="foot-shadow"
        cx="32"
        cy="56"
        rx="22"
        ry="5"
        fill="#0c0b1c"
        opacity=".65"
      />
      <g stroke={ink} strokeWidth="2.5">
        <rect x="17" y="44" width="12" height="13" rx="4" fill="#d2d1f8" />
        <rect x="35" y="44" width="12" height="13" rx="4" fill="#d2d1f8" />
        <path d="M32 18V9" stroke="#d5cfff" strokeWidth="4" />
        <circle cx="32" cy="8" r="5" fill="#baff73" />
        <rect x="3" y="26" width="58" height="15" rx="6" fill="#ab99ff" />
        <rect x="8" y="14" width="48" height="36" rx="14" fill="#d3d2ff" />
      </g>
      <rect x="10" y="15" width="44" height="29" rx="12" fill="white" />
      <rect x="14" y="21" width="36" height="21" rx="9" fill="#232346" />
      <path
        d="M19 26q3-3 10-3"
        fill="none"
        stroke="#484a76"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <g fill="#89ffd5" className="eyes">
        <rect x="22" y="27" width="5.5" height="9" rx="2.7" />
        <rect x="36.5" y="27" width="5.5" height="9" rx="2.7" />
      </g>
    </svg>
  )
}

function Flag() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <ellipse cx="28" cy="54" rx="19" ry="5" fill="#59ffc1" opacity=".28" />
      <ellipse cx="28" cy="53" rx="13" ry="3" fill="#70f7bf" />
      <path d="M23 52V10" fill="none" stroke="#e3fff3" strokeWidth="4" strokeLinecap="round" />
      <path fill="#2cdc9b" d="M24 13h21l-5 6h15l-7 9 7 9H33v-7h-9Z" />
      <path fill="#99ffcc" d="M24 12h19v18H24Z" />
      <path fill="#159668" d="M33 30h10l-10 7Z" />
      <path
        fill="#caffd8"
        d="m11 26 1.6 4.5L17 32l-4.4 1.5L11 38l-1.6-4.5L5 32l4.4-1.5ZM49 6l1.3 3.7L54 11l-3.7 1.3L49 16l-1.3-3.7L44 11l3.7-1.3Z"
      />
    </svg>
  )
}

function NextColor({ color }: { color: string }) {
  return (
    <>
      <circle cx="49" cy="45" r="10" fill={colors[color][1]} stroke={ink} strokeWidth="3" />
      <path
        d="M45 42q3-4 7-1"
        stroke={colors[color][3]}
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </>
  )
}

type TileProps = { tile: string; mask?: number; second?: boolean; pressed?: boolean }
export function Tile({ tile, mask = 0, second = false, pressed = false }: TileProps) {
  if (tile === 'S') return <Robot />
  if (tile === 'G') return <Flag />
  if (tile === '#') return <span className="brick" />
  if (tile === '.') return <span className="ground" />
  const cycle = ALL_SWITCHES[tile]
  const color = cycle ? cycle[second ? 1 : 0] : tile.toUpperCase()
  const [, fill, shadow, light] = colors[color]
  const next = cycle?.[second ? 0 : 1]
  if (RELEASES[tile]) {
    const top = pressed ? 40 : 6
    const height = pressed ? 16 : 33
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <rect x="4" y="47" width="56" height="14" rx="6" fill="#101123" />
        <rect x="6" y="48" width="52" height="8" rx="4" fill="#8c8eb2" />
        <rect x="17" y="37" width="30" height="12" rx="3" fill="#575874" />
        <rect x="7" y={top + 6} width="50" height={height} rx="8" fill={shadow} />
        <rect
          x="7"
          y={top}
          width="50"
          height={height}
          rx="8"
          fill={fill}
          stroke={light}
          strokeWidth="2"
        />
        <path
          d={pressed ? 'M17 52 25 44 33 52h-5l-3-3-3 3Z' : 'M32 11 18 25h9v9h10v-9h9Z'}
          fill={color === 'Y' ? '#805016' : 'white'}
        />
        {next && (
          <g transform="translate(1 5)">
            <NextColor color={next} />
          </g>
        )}
      </svg>
    )
  }
  if (cycle)
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <ellipse cx="32" cy="39" rx="27" ry="22" fill="#101123" />
        <rect x="7" y="15" width="50" height="39" rx="19" fill="#575874" />
        <rect x="7" y="12" width="50" height="38" rx="19" fill="#8c8eb2" />
        <ellipse cx="32" cy="30" rx="22" ry="17.5" fill={ink} />
        <rect x="13" y="11" width="38" height="34" rx="16" fill={shadow} />
        <ellipse cx="32" cy="26" rx="19" ry="15.5" fill={fill} stroke={light} strokeWidth="2" />
        {next ? (
          <>
            <path
              d="M24 27a8 8 0 0 1 14-6l2 2m-6 0h6v-6m0 8a8 8 0 0 1-14 6l-2-2m6 0h-6v6"
              stroke={color === 'Y' ? '#805016' : '#fff'}
              fill="none"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <NextColor color={next} />
          </>
        ) : (
          <path d="M35 14 22 28h8l-2 10 14-15h-9Z" fill={color === 'Y' ? '#955010' : 'white'} />
        )}
      </svg>
    )
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {solid(tile, mask) ? (
        <>
          <rect x="3" y="6" width="58" height="55" rx="10" fill={shadow} />
          <rect x="3" y="2" width="58" height="52" rx="10" fill={fill} />
          <path d="M6 29 31 4h12L6 41ZM22 52 59 15v6L28 52Z" opacity=".14" fill="white" />
          <rect
            x="5"
            y="4"
            width="54"
            height="47"
            rx="8"
            stroke={light}
            strokeWidth="2"
            fill="none"
          />
          <path
            d="M11 13q0-3 4-3h8"
            stroke="#fff"
            opacity=".68"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
        </>
      ) : (
        <rect
          x="5"
          y="5"
          width="54"
          height="54"
          rx="9"
          stroke={fill}
          strokeWidth="3"
          strokeDasharray="7 6"
          strokeLinecap="round"
          fill={fill}
          fillOpacity=".13"
        />
      )}
    </svg>
  )
}

export function Legend() {
  return (
    <div className="legend switch-legend">
      {[
        ['S', '玩家'],
        ['G', '终点'],
        ['R', '实体墙'],
        ['b', '虚影墙'],
        ['3', '单色踏入', '踏入时触发'],
        ['6', '双色踏入', '踏入时触发，右下角小圆点表示下一色'],
        ['I', '单色松发', '成功离开时触发'],
        ['L', '双色松发', '成功离开时触发，右下角小圆点表示下一色'],
      ].map(([tile, label, title]) => (
        <span key={tile} title={title}>
          <i>
            <Tile tile={tile} />
          </i>
          {label}
        </span>
      ))}
    </div>
  )
}

type BoardProps = {
  maze: Maze
  state?: State
  move?: (direction: Direction) => void
  paint?: (x: number, y: number, erase: boolean, start: boolean) => void
  trail?: State[]
  misplaced?: ReadonlySet<number>
}

// 正交投影只压缩地面的纵轴。立面向上延伸，棋盘顶部留出角色站上砖块的空间。
const rowScale = 0.84
const headroom = 0.58

function ColorBrick({ color, active }: { color: string; active: boolean }) {
  const [, fill, shadow, light] = colors[color]
  return (
    <span
      className="color-brick"
      data-solid={active}
      style={
        {
          '--face': fill,
          '--shade': shadow,
          '--edge': light,
        } as CSSProperties
      }
    >
      <span className="footprint" />
      <span className="block-side" />
      <span className="block-top" />
    </span>
  )
}

export function Board({ maze, state, move, paint, trail, misplaced }: BoardProps) {
  const start = useRef<{
    x: number
    y: number
    erase: boolean
    cell: { x: number; y: number }
  } | null>(null)
  const w = maze.rows[0].length
  const h = maze.rows.length
  const raised = useContext(RaisedView) && !paint
  const depth = raised ? rowScale : 1
  const space = raised ? headroom : 0
  const mask = state?.mask ?? 0
  const underfoot = state ? maze.rows[state.y][state.x] : ''
  const standing = colors[underfoot.toUpperCase()] && solid(underfoot, mask)
  const release = RELEASES[underfoot]
  const pending = state && release?.[state.phases.has(state.y * w + state.x) ? 1 : 0]
  // 前景墙会遮挡地面靠下的部分，预留空间让砖面和开关颜色仍可见。
  function foreground(x: number, y: number) {
    const front = maze.rows[y + 1]?.[x]
    if (!raised || !front || !solid(front, mask)) return
    return front === '#' ? 'wall' : 'brick'
  }
  function point(e: React.PointerEvent) {
    const bounds = e.currentTarget.getBoundingClientRect()
    return {
      x: Math.floor(((e.clientX - bounds.left) * w) / bounds.width),
      y: Math.floor(((e.clientY - bounds.top) * h) / bounds.height),
    }
  }
  return (
    <div className="stage">
      <div className="field">
        <div
          className={'board' + (paint ? ' painting' : raised ? ' raised' : '')}
          role="group"
          aria-label="迷宫"
          style={{
            gridTemplateColumns: 'repeat(' + w + ', 1fr)',
            aspectRatio: w + '/' + h * depth,
            width: 'min(100cqw,' + (100 * w) / ((h + space) * depth) + 'cqh,' + w * 80 + 'px)',
            transform: raised ? 'translateY(' + (50 * space) / h + '%)' : undefined,
          }}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if ((!paint && !move) || !e.isPrimary) return
            e.currentTarget.setPointerCapture(e.pointerId)
            // 立面可能伸入上一行。指针捕获后拿不到原目标，按下时先记下所属格子。
            const hit =
              raised && e.target instanceof Element ? e.target.closest<HTMLElement>('.cell') : null
            const { x, y } = hit ? { x: Number(hit.dataset.x), y: Number(hit.dataset.y) } : point(e)
            start.current = { x: e.clientX, y: e.clientY, erase: e.button === 2, cell: { x, y } }
            paint?.(x, y, e.button === 2, true)
          }}
          onPointerMove={(e) => {
            const drag = start.current
            if (!drag || !paint || !e.isPrimary) return
            const { x, y } = point(e)
            if (x < 0 || y < 0 || x >= w || y >= h) return
            // 快速划过多格时补齐中间的画笔轨迹，一笔只记录一次撤销。
            const from = drag.cell
            const dx = x - from.x
            const dy = y - from.y
            const count = Math.max(Math.abs(dx), Math.abs(dy))
            for (let i = 1; i <= count; i++) {
              paint(
                Math.round(from.x + (dx * i) / count),
                Math.round(from.y + (dy * i) / count),
                drag.erase,
                false,
              )
            }
            drag.cell = { x, y }
          }}
          onLostPointerCapture={() => (start.current = null)}
          onPointerUp={(e) => {
            if (!start.current || !move || !state || !e.isPrimary) return
            const dx = e.clientX - start.current.x
            const dy = e.clientY - start.current.y
            const { x, y } = start.current.cell
            if (Math.max(Math.abs(dx), Math.abs(dy)) > 15) {
              move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U')
            } else if (Math.abs(x - state.x) + Math.abs(y - state.y) === 1) {
              move(x > state.x ? 'R' : x < state.x ? 'L' : y > state.y ? 'D' : 'U')
            }
          }}
        >
          {maze.rows.map((row, y) =>
            [...row].map((tile, x) => {
              const key = y * w + x
              const second = state?.phases.has(key)
              const issue = misplaced?.has(key)
              const color = tile.toUpperCase()
              const name = tileName(tile, state?.mask, second) + (issue ? '（建议调整摆位）' : '')
              return (
                <div
                  key={key}
                  role="img"
                  data-x={x}
                  data-y={y}
                  className={'cell' + (tile === 'G' ? ' exit' : '') + (issue ? ' misplaced' : '')}
                  data-front={tile === '#' ? undefined : foreground(x, y)}
                  title={name}
                  aria-label={name + '，第 ' + (y + 1) + ' 行第 ' + (x + 1) + ' 列'}
                >
                  {raised && colors[color] ? (
                    <ColorBrick color={color} active={solid(tile, mask)} />
                  ) : tile === 'S' && state ? (
                    <span className="spawn" />
                  ) : (
                    <Tile
                      tile={tile}
                      mask={state?.mask}
                      second={second}
                      pressed={state?.x === x && state.y === y}
                    />
                  )}
                </div>
              )
            }),
          )}
          {trail && (
            <svg
              className="trail"
              viewBox={'0 0 ' + w * 10 + ' ' + h * 10}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <polyline
                points={trail.map((p) => p.x * 10 + 5 + ',' + (p.y * 10 + 5)).join(' ')}
                fill="none"
                stroke="#fff"
                strokeWidth=".85"
                strokeDasharray="1 1.6"
                strokeLinecap="round"
              />
            </svg>
          )}
          {state && (
            <div
              role="img"
              className={standing ? 'player on-brick' : pending ? 'player on-release' : 'player'}
              data-front={foreground(state.x, state.y)}
              aria-label={
                `玩家在第 ${state.y + 1} 行第 ${state.x + 1} 列` +
                (standing ? '，站在' + colors[underfoot.toUpperCase()][0] + '色砖块上' : '') +
                (pending ? '，离开时翻转' + colors[pending][0] + '色墙' : '')
              }
              style={{
                width: 100 / w + '%',
                height: 100 / h + '%',
                transform: 'translate(' + state.x * 100 + '%,' + state.y * 100 + '%)',
              }}
            >
              <Robot />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
