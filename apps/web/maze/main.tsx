import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bot,
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Dices,
  Gamepad2,
  PencilRuler,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { levels, validate, type Maze } from 'switch/maze'
import { Dialog, numberTag, tone } from './common.tsx'
import { Legend, RaisedView } from './Board.tsx'
import { Batch } from './Batch.tsx'
import { Editor } from './Editor.tsx'
import { Game, startPlay } from './Game.tsx'
import { Lab } from './Lab.tsx'
import mark from './mark.svg'
import './style.css'

const modes = [
  ['游玩', Gamepad2],
  ['地图编辑', PencilRuler],
  ['批量生成', Dices],
  ['LLM 测试', Bot],
] as const
type Mode = (typeof modes)[number][0]
const storageKey = 'switch.maze.maps.v1'
const requested = Number(new URLSearchParams(location.search).get('level'))
const first = levels[requested - 1] ?? levels[0]

function loadSaved(): Maze[] {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (Array.isArray(data)) return data.filter((m) => validate(m).length === 0)
  } catch {
    /* 在禁用本地存储的浏览器中仍然可以游玩。 */
  }
  return []
}

function App() {
  const [custom, setCustom] = useState(loadSaved)
  const [mode, setMode] = useState<Mode>('游玩')
  const [maze, setMaze] = useState(first)
  const [draft, setDraft] = useState(maze)
  const [play, setPlay] = useState(() => startPlay(maze))
  const [cleared, setCleared] = useState<Set<Maze>>(new Set())
  const [dialog, setDialog] = useState<'选择关卡' | '玩法说明'>()
  const [sound, setSound] = useState(false)
  const [raised, setRaised] = useState(true)
  const [deadlockHints, setDeadlockHints] = useState(true)
  const [batchOpen, setBatchOpen] = useState(false)
  const maps = [...levels, ...custom]
  const index = maps.indexOf(maze)
  const close = () => setDialog(undefined)
  function select(m: Maze) {
    setMaze(m)
    setDraft(m)
    setPlay(startPlay(m))
    close()
  }
  function updateCustom(next: Maze[]) {
    setCustom(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      window.alert('无法写入本机存储，本次修改仅在当前页面生效。请导出 JSON 留存。')
    }
  }
  function save(to: '游玩' | 'LLM 测试') {
    const m = { ...draft, name: draft.name.trim() }
    const replace = custom.includes(maze) && m.name === maze.name
    updateCustom(replace ? custom.map((item) => (item === maze ? m : item)) : [...custom, m])
    select(m)
    setMode(to)
  }
  function add(mazes: Maze[], to?: Mode) {
    const stored = new Map(
      custom.filter((m) => m.limit === undefined).map((m) => [m.rows.join('/'), m]),
    )
    const added = mazes.filter((m) => !stored.has(m.rows.join('/')))
    if (added.length) updateCustom([...custom, ...added])
    if (to) {
      select(stored.get(mazes[0].rows.join('/')) ?? mazes[0])
      setMode(to)
    }
  }
  function navigate(next: Mode) {
    if (next === mode) return
    if (mode === '地图编辑' && draft !== maze) {
      if (!window.confirm('离开编辑器会放弃未保存的修改。确定离开？')) return
      setDraft(maze)
    }
    if (next === '批量生成') setBatchOpen(true)
    setMode(next)
  }
  const title = (
    <div className="level">
      <button className="level-select" aria-label="选择关卡" onClick={() => setDialog('选择关卡')}>
        <span className="badge">
          {index < levels.length ? 'LEVEL ' + numberTag(index + 1) : '自定义'}
        </span>
        <h1>{maze.name}</h1>
        <ChevronDown />
      </button>
      <div className="arrows">
        <button
          className="icon"
          disabled={!index}
          aria-label="上一关"
          onClick={() => select(maps[index - 1])}
        >
          <ChevronLeft />
        </button>
        <button
          className="icon"
          disabled={index === maps.length - 1}
          aria-label="切到下一关"
          onClick={() => select(maps[index + 1])}
        >
          <ChevronRight />
        </button>
      </div>
    </div>
  )
  return (
    <>
      <header>
        <div className="wrap top">
          <div className="brand">
            <img src={mark} alt="" />
            Switch<span>Maze</span>
          </div>
          <nav>
            {modes.map(([label, Icon]) => (
              <button key={label} aria-pressed={label === mode} onClick={() => navigate(label)}>
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <div className="actions">
            {mode !== '地图编辑' && (
              <button
                className="view-toggle"
                aria-label="2.5D 视角"
                aria-pressed={raised}
                title={raised ? '切换到俯视' : '切换到 2.5D 视角'}
                onClick={() => setRaised((value) => !value)}
              >
                <Box />
                <span>2.5D</span>
              </button>
            )}
            <button
              className="icon"
              aria-label={sound ? '关闭音效' : '开启音效'}
              title={sound ? '关闭音效' : '开启音效'}
              onClick={() => {
                if (!sound) tone('toggle')
                setSound(!sound)
              }}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
            <button className="help" onClick={() => setDialog('玩法说明')}>
              <CircleHelp />
              玩法说明
            </button>
          </div>
        </div>
      </header>
      <RaisedView.Provider value={raised}>
        <main className="wrap">
          {mode === '游玩' && (
            <Game
              key={index}
              maze={maze}
              title={title}
              play={play}
              setPlay={setPlay}
              sound={sound}
              deadlockHints={deadlockHints}
              toggleDeadlockHints={() => setDeadlockHints((enabled) => !enabled)}
              finish={() => setCleared(new Set([...cleared, maze]))}
              next={maps[index + 1] && (() => select(maps[index + 1]))}
            />
          )}
          {mode === '地图编辑' && <Editor maze={draft} change={setDraft} save={save} />}
          {batchOpen && <Batch active={mode === '批量生成'} saved={custom} add={add} />}
          {mode === 'LLM 测试' && <Lab key={index} title={title} maze={maze} />}
        </main>
      </RaisedView.Provider>
      {dialog === '选择关卡' && (
        <Dialog title={dialog} close={close}>
          <div className="level-list">
            {maps.map((m, i) => (
              <div className="row" key={i}>
                <button
                  aria-current={index === i}
                  aria-label={numberTag(i + 1) + ' ' + m.name}
                  onClick={() => select(m)}
                >
                  <b>{numberTag(i + 1)}</b>
                  <strong>{m.name}</strong>
                  {cleared.has(m) && <Check />}
                  <span>
                    {m.rows[0].length} × {m.rows.length}
                    {mode === '游玩' && m.limit ? ' · 限 ' + m.limit + ' 步' : ''}
                  </span>
                </button>
                {i >= levels.length && (
                  <button
                    className="icon"
                    aria-label={'删除' + m.name}
                    onClick={() => {
                      if (!window.confirm('确认删除自定义关卡「' + m.name + '」？')) return
                      updateCustom(custom.filter((item) => item !== m))
                      if (maze === m) select(levels[0])
                    }}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            ))}
          </div>
        </Dialog>
      )}
      {dialog === '玩法说明' && (
        <Dialog title={dialog} close={close}>
          <Legend />
          <h3>到达绿旗</h3>
          <p>
            用方向键、WASD
            或屏幕按钮上下左右移动，每次一格。也可以轻扫棋盘或点击相邻格。默认不限步，抵达绿旗即可通关。按
            Z 撤销，R 重置。
          </p>
          <h3>圆形踏入，方形松发</h3>
          <p>
            实心墙挡路，虚线框可以穿过。开关触发后，同色墙一起切换虚实。面板显示大写 R、B、Y
            的状态，同色小写墙始终相反。
          </p>
          <p>
            每步先看目标格能否进入。撞墙或越界不会触发开关。移动成功后，先触发刚离开的
            <b>松发开关</b>，再触发刚进入的<b>踏入开关</b>。同色墙翻转两次会恢复原状。
          </p>
          <p>
            站在松发开关上，脚下色条显示离开时会翻转的颜色。从红色松发开关走进红色虚墙，砖块会在脚下升起。你可以从砖顶走下去，但要等它再变虚才能回来。
          </p>
          <p>
            点击顶部的立方体可切换 2.5D
            和俯视。两种视角走法相同。地图编辑始终使用俯视，方便对准格子。
          </p>
          <h3>记住双色开关</h3>
          <p>
            大按钮显示本次触发色，右下角小圆点显示下一色。每次触发后两色交换，每枚开关独立轮换。
          </p>
          <h3>死局与评分</h3>
          <p>
            即使不限步也无法到达终点，就进入了不可逆死局。可撤销到走错前再试。「死局提示」默认开启，关闭后仍会提示剩余步数不足。
          </p>
          <p>
            通关得 70 分，另加 30 × 最短步数 ÷ 实际步数。未通过得 0 分。搜索达到上限时，效率分待定。
          </p>
          <h3>编辑与批量生成</h3>
          <p>
            自动生成时，双色开关的上下左右除永久墙外只留 1 格，或留 2
            格且都是它控制的色墙。两面墙可以同色，虚实均可。手绘地图只提示摆位建议，仍能保存和导出。
          </p>
          <p>
            可选入门、进阶、困难、专家四档，也能混合生成。生成前可选择是否加入松发开关。相同设置和种子可复现同一批地图。难度由搜索数据估算。
          </p>
          <h3>读懂死局分析</h3>
          <p>
            从有解局面一步走进死局，这一步就算一个死局入口。走错后还能移动，就是隐蔽入口。从刚走错的格子出发，到最远可达格的最短步数就是隐蔽深度，绕圈不会增加深度。
          </p>
          <p>
            「分析详情」会选出一条最短解作参考路线。沿途只要能一步走进死局，就算一次关键决策。若其中有隐蔽入口，也算一次隐蔽决策。参考路线的最大隐蔽深度只统计这些失误，其他最短解可能不同。
          </p>
          <h3>测试 LLM</h3>
          <p>
            复制单题到禁用工具的新会话。粘贴模型返回的 UDLR
            序列进行验证。手动撞墙不扣步，验证时撞墙、越界或通关后还有指令都会失败。LLM
            测试统一不限步。
          </p>
        </Dialog>
      )}
    </>
  )
}

createRoot(document.getElementById('app')!).render(<App />)
