import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpFromLine,
  Bot,
  Download,
  Paintbrush,
  Play,
  Plus,
  Scaling,
  TriangleAlert,
  Undo2,
  Upload,
  Zap,
} from 'lucide-react'
import { layoutIssues, RELEASES, SWITCHES, validate, type Maze } from 'switch/maze'
import { Board, Tile, tileName } from './Board.tsx'
import { Dialog, download } from './common.tsx'
import { AnalysisPanel } from './AnalysisPanel.tsx'
import { useTask } from './useTask.ts'

const modes = [
  ['踏入', Zap, '成功进入开关格时触发'],
  ['松发', ArrowUpFromLine, '成功离开开关格时触发'],
] as const
const switchTools = { 踏入: Object.keys(SWITCHES), 松发: Object.keys(RELEASES) }

export function Editor({
  maze,
  change,
  save,
}: {
  maze: Maze
  change: (m: Maze) => void
  save: (to: '游玩' | 'LLM 测试') => void
}) {
  const [tool, setTool] = useState('#')
  const [mode, setMode] = useState<keyof typeof switchTools>('踏入')
  const switches = switchTools[mode]
  const [history, setHistory] = useState<Maze[]>([])
  const [size, setSize] = useState<'新建地图' | '调整尺寸'>()
  const file = useRef<HTMLInputElement>(null)
  const current = useRef(maze)
  const errors = validate(maze)
  const query = useMemo(
    () => (errors.length ? undefined : { type: 'inspect' as const, maze }),
    [maze, errors.length],
  )
  const result = useTask(query, 220)
  const w = maze.rows[0].length
  const h = maze.rows.length
  const issues = layoutIssues(maze)
  const misplaced = new Set(issues.map(({ x, y }) => y * w + x))

  function modify(next: Maze, record = true) {
    const before = current.current
    if (record) setHistory((list) => [...list.slice(-99), before])
    current.current = next
    change(next)
  }
  function undo() {
    if (!history.length) return
    modify(history.at(-1)!, false)
    setHistory(history.slice(0, -1))
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (size || e.target instanceof HTMLInputElement) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undo()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  function paint(x: number, y: number, erase: boolean, start: boolean) {
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const before = current.current
    const tile = erase ? '.' : tool
    const unique = tile === 'S' || tile === 'G'
    if (unique && !start) return
    if (before.rows[y][x] === tile && !start) return
    const rows = unique ? before.rows.map((r) => r.replace(tile, '.')) : before.rows.slice()
    rows[y] = rows[y].slice(0, x) + tile + rows[y].slice(x + 1)
    modify({ ...before, rows }, start)
  }
  function resize(width: number, height: number) {
    const blank = size === '新建地图'
    const rows = Array.from({ length: height }, (_, y) =>
      blank ? '.'.repeat(width) : (maze.rows[y] ?? '').slice(0, width).padEnd(width, '.'),
    )
    if (blank) {
      rows[0] = 'S' + rows[0].slice(1)
      rows[height - 1] = rows[height - 1].slice(0, -1) + 'G'
    }
    modify(blank ? { name: '我的迷宫', rows } : { ...maze, rows })
    setSize(undefined)
  }
  async function load(attachment: File) {
    try {
      if (attachment.size > 128 * 1024) throw new Error('地图文件不能超过 128 KiB')
      const value = JSON.parse(await attachment.text())
      const errors = validate(value)
      if (errors.length) throw new Error(errors.join('，'))
      const { name, rows, limit } = value
      modify({ name, rows, limit })
    } catch (e) {
      window.alert(e instanceof SyntaxError ? '无法读取地图 JSON' : String(e))
    }
  }
  function toolGroup(label: string, tiles: string[]) {
    return (
      <div className="group">
        <span>{label}</span>
        <div className="tools">
          {tiles.map((tile) => (
            <button
              key={tile}
              title={tileName(tile) + ' (' + tile + ')'}
              aria-label={tileName(tile)}
              aria-pressed={tool === tile}
              onClick={() => setTool(tile)}
            >
              <Tile tile={tile} />
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <>
      <div className="toolbar editing">
        <div className="actions">
          <button className="btn" onClick={() => setSize('新建地图')}>
            <Plus />
            新建地图
          </button>
          <button
            className="btn"
            title="调整尺寸"
            aria-label="调整尺寸"
            onClick={() => setSize('调整尺寸')}
          >
            <Scaling />
            {w} × {h}
          </button>
          <button className="btn" aria-label="撤销编辑" disabled={!history.length} onClick={undo}>
            <Undo2 />
            撤销
          </button>
        </div>
        <div className="actions">
          <button className="btn" onClick={() => file.current?.click()}>
            <Upload />
            导入地图
          </button>
          <input
            hidden
            ref={file}
            aria-label="导入地图文件"
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void load(f)
              e.target.value = ''
            }}
          />
          <button
            className="btn"
            disabled={!!errors.length}
            onClick={() => download(maze.name + '.json', JSON.stringify(maze, null, 2))}
          >
            <Download />
            导出地图
          </button>
        </div>
      </div>
      <div className="workspace">
        <div className="map-area">
          <Board maze={maze} paint={paint} misplaced={misplaced} />
          {issues.length > 0 && (
            <div className="layout-advice" role="status">
              <TriangleAlert />
              <div>
                <strong>
                  双色开关摆位建议 · 第 {issues[0].y + 1} 行第 {issues[0].x + 1} 列
                  {issues.length > 1 && `等 ${issues.length} 处`}
                </strong>
                上下左右除永久墙外，建议只留 1 格，或留 2
                格且都是该开关控制的色墙。两面墙可同色，虚实均可。
              </div>
            </div>
          )}
          {query &&
            (result?.type === 'analysis' ? (
              <AnalysisPanel analysis={result.value} maze={maze} />
            ) : (
              <p className="tip">{result?.type === 'error' ? '无法完成分析' : '正在分析地图…'}</p>
            ))}
        </div>
        <aside className="panel editor">
          <section className="settings">
            <label>
              地图名称
              <input
                value={maze.name}
                maxLength={48}
                onChange={(e) => modify({ ...maze, name: e.target.value })}
              />
            </label>
            <label>
              手动限步
              <input
                type="number"
                min={1}
                max={9999}
                placeholder="不限步"
                value={maze.limit ?? ''}
                onChange={(e) =>
                  modify({
                    ...maze,
                    limit: e.target.value === '' ? undefined : Number(e.target.value),
                  })
                }
              />
            </label>
          </section>
          <section>
            <div className="row">
              <h3>
                <Paintbrush />
                画笔
              </h3>
              <b className="hint">{tileName(tool)}</b>
            </div>
            {toolGroup('基础', [...'#.SG'])}
            {toolGroup('色墙', [...'RBYrby'])}
            <div className="group">
              <span>开关</span>
              <div className="choices switch-mode" role="group" aria-label="开关触发时机">
                {modes.map(([name, Icon, title]) => (
                  <button
                    key={name}
                    title={title}
                    aria-pressed={mode === name}
                    onClick={() => {
                      const index = switches.indexOf(tool)
                      if (index >= 0) setTool(switchTools[name][index])
                      setMode(name)
                    }}
                  >
                    <Icon />
                    {name}
                  </button>
                ))}
              </div>
            </div>
            {toolGroup('单色', switches.slice(0, 3))}
            {toolGroup('双色', switches.slice(3))}
          </section>
          <section>
            {errors.length > 0 && (
              <p className="error" role="alert">
                {errors.join('，')}
              </p>
            )}
            <div className="actions">
              <button
                className="btn primary"
                disabled={!!errors.length}
                onClick={() => save('游玩')}
              >
                <Play />
                保存并试玩
              </button>
              <button className="btn" disabled={!!errors.length} onClick={() => save('LLM 测试')}>
                <Bot />
                保存并出题
              </button>
            </div>
            <p>拖动绘制，右键擦除。手动限步留空即不限步，LLM 测试始终不限步。</p>
          </section>
        </aside>
      </div>
      {size && (
        <Dialog title={size} close={() => setSize(undefined)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              resize(Number(data.get('width')), Number(data.get('height')))
            }}
          >
            <div className="settings">
              <label>
                宽度
                <input type="number" name="width" defaultValue={w} required min={3} max={32} />
              </label>
              <label>
                高度
                <input type="number" name="height" defaultValue={h} required min={3} max={32} />
              </label>
            </div>
            <p>
              宽高均为 3 至 32 格。
              {size === '调整尺寸'
                ? '缩小会裁去右侧和底部超出范围的格子。'
                : '新建后可撤销以恢复当前地图。'}
            </p>
            <button type="submit" className="btn primary">
              确定
            </button>
          </form>
        </Dialog>
      )}
    </>
  )
}
