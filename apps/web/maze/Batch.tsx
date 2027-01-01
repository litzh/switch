import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  Archive,
  Bot,
  Check,
  Dices,
  Download,
  ListFilter,
  Pencil,
  Play,
  Save,
  SlidersHorizontal,
  Square,
} from 'lucide-react'
import { strToU8, zipSync } from 'fflate'
import {
  prompt,
  tiers,
  type Difficulty,
  type Maze,
  type Generated,
  type Deadlocks,
} from 'switch/maze'
import { AnalysisPanel } from './AnalysisPanel.tsx'
import { Board } from './Board.tsx'
import { Dialog, download, numberTag } from './common.tsx'
import { startTask } from './useTask.ts'
import type { BatchOptions } from './tasks.ts'

type BatchProps = {
  active: boolean
  saved: Maze[]
  add: (mazes: Maze[], mode?: '游玩' | '地图编辑' | 'LLM 测试') => void
}
const defaults = { count: 8, seed: Math.floor(Math.random() * 1_000_000) }

const criteria = [
  ['ratioMin', '死局占比 ≥ (%)'],
  ['ratioMax', '死局占比 ≤ (%)'],
  ['dead', '死局状态总数 ≥'],
  ['trapped', '完全被困状态 ≥'],
  ['entrances', '死局入口 ≥'],
  ['hidden', '隐蔽入口 ≥'],
  ['earliest', '最早死局 ≤ (步)'],
  ['depth', '最大隐蔽深度 ≥ (步)'],
  ['critical', '关键决策 ≥'],
  ['routeHidden', '隐蔽决策 ≥'],
  ['routeDepth', '参考路线深度 ≥ (步)'],
  ['mobile', '可移动死局状态 ≥'],
] as const
type Thresholds = Partial<Record<(typeof criteria)[number][0], string>>

function matches(d: Deadlocks | null, values: Thresholds) {
  return criteria.every(([key]) => {
    if (!values[key]) return true
    if (!d) return false
    const n = Number(values[key])
    if (key === 'ratioMin') return (100 * d.dead) / d.reachable >= n
    if (key === 'ratioMax') return (100 * d.dead) / d.reachable <= n
    if (key === 'earliest') return d.earliest !== null && d.earliest <= n
    if (key === 'mobile') return d.dead - d.trapped >= n
    return d[key] >= n
  })
}

function pack(items: Generated[], selection: Generated[], questions: boolean) {
  const files: Record<string, Uint8Array> = {}
  items.forEach((item, i) => {
    if (!selection.includes(item)) return
    const { maze } = item
    const name = 'maze-' + numberTag(i + 1)
    if (questions) files[name + '.txt'] = strToU8(prompt(maze))
    else files[name + '.json'] = strToU8(JSON.stringify(maze, null, 2))
  })
  download(
    questions ? 'switch-maze-questions.zip' : 'switch-maze-maps.zip',
    new Blob([new Uint8Array(zipSync(files))], { type: 'application/zip' }),
  )
}

export function Batch({ active, saved, add }: BatchProps) {
  const [options, setOptions] = useState<BatchOptions>(defaults)
  const [count, setCount] = useState(String(defaults.count))
  const [seed, setSeed] = useState('')
  const [target, setTarget] = useState<Difficulty>()
  const [release, setRelease] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [thresholds, setThresholds] = useState<Thresholds>({})
  const filterCount = Object.values(thresholds).filter(Boolean).length
  const [items, setItems] = useState<Generated[]>([])
  const [selected, select] = useState<Generated>()
  const [filter, setFilter] = useState('')
  const [min, setMin] = useState('')
  const [repeat, setRepeat] = useState('')
  const [attempts, setAttempts] = useState(0)
  const [status, setStatus] = useState<'running' | 'complete' | 'cancelled' | 'error'>('running')
  const cancel = useRef<() => void>(undefined)
  useEffect(() => {
    cancel.current = startTask(
      { type: 'batch', options },
      (res) => {
        if (res.type === 'progress') {
          const item = res.item
          if (item) setItems((list) => [...list, item])
          setAttempts(res.attempts)
        }
        if (res.type === 'complete') {
          setAttempts(res.attempts)
          setStatus('complete')
        }
      },
      () => setStatus('error'),
    )
    return () => cancel.current?.()
  }, [options])
  if (!active) return null

  const list = items.filter(
    (row) =>
      (!filter || row.difficulty === filter) &&
      row.analysis.moves.length >= Number(min) &&
      row.analysis.repeats >= Number(repeat) &&
      matches(row.analysis.deadlocks, thresholds),
  )
  const current = selected && list.includes(selected) ? selected : list[0]
  const running = status === 'running'
  const key = (m: Maze) => m.rows.join('/')
  const stored = new Set(saved.filter((m) => m.limit === undefined).map(key))
  const allSaved = list.length > 0 && list.every((row) => stored.has(key(row.maze)))
  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setItems([])
    select(undefined)
    setAttempts(0)
    setFilter('')
    setMin('')
    setRepeat('')
    setThresholds({})
    setStatus('running')
    setOptions({
      count: Number(count),
      seed: seed ? Number(seed) : Math.floor(Math.random() * 1_000_000),
      difficulty: target,
      release,
    })
  }
  return (
    <div className="batch">
      <div className="toolbar editing">
        <h1>批量生成</h1>
        <div className="actions">
          <button
            className="btn"
            disabled={!list.length || running}
            onClick={() => pack(items, list, false)}
          >
            <Archive />
            导出地图包
          </button>
          <button
            className="btn"
            disabled={!list.length || running}
            onClick={() => pack(items, list, true)}
          >
            <Download />
            导出题目包
          </button>
        </div>
      </div>
      <form className="batch-form" onSubmit={start}>
        <label>
          数量
          <input
            type="number"
            min={1}
            max={50}
            required
            value={count}
            onChange={(e) => setCount(e.target.value)}
            disabled={running}
          />
        </label>
        <label>
          种子
          <input
            type="number"
            min={0}
            max={4294967295}
            placeholder="随机"
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            disabled={running}
          />
        </label>
        <div className="target">
          <span>目标难度</span>
          <div className="choices">
            {[undefined, ...tiers].map((t) => (
              <button
                type="button"
                key={t ?? 'all'}
                aria-pressed={target === t}
                disabled={running}
                onClick={() => setTarget(t)}
              >
                {t ?? '混合'}
              </button>
            ))}
          </div>
        </div>
        <label className="release-option">
          <input
            type="checkbox"
            checked={release}
            onChange={(e) => setRelease(e.target.checked)}
            disabled={running}
          />
          包含松发开关
        </label>
        {running ? (
          <button
            type="button"
            className="btn"
            onClick={() => {
              cancel.current?.()
              setStatus('cancelled')
            }}
          >
            <Square />
            停止生成
          </button>
        ) : (
          <button type="submit" className="btn primary">
            <Dices />
            生成一批
          </button>
        )}
      </form>
      <div className="workspace">
        <div className="map-area">
          {current ? (
            <Board maze={current.maze} />
          ) : (
            <div className="stage empty">
              {running
                ? '正在生成并验证…'
                : items.length
                  ? '没有符合筛选条件的地图'
                  : '尚未生成可解地图'}
            </div>
          )}
          {current && <AnalysisPanel analysis={current.analysis} maze={current.maze} />}
          {current && (
            <div className="actions use-map">
              <button className="btn" onClick={() => add([current.maze], '游玩')}>
                <Play />
                试玩
              </button>
              <button className="btn" onClick={() => add([current.maze], '地图编辑')}>
                <Pencil />
                编辑
              </button>
              <button className="btn" onClick={() => add([current.maze], 'LLM 测试')}>
                <Bot />
                LLM 测试
              </button>
            </div>
          )}
        </div>
        <aside className="panel results">
          <section>
            <div className="row">
              <h3>
                <ListFilter />
                筛选结果
              </h3>
              <b className="hint">
                {list.length} / {items.length} 张
              </b>
            </div>
            <div className="filters">
              <select
                aria-label="筛选难度"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">全部难度</option>
                {tiers.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <input
                type="number"
                aria-label="最少步数"
                title="最短路线至少要走多少步"
                min={0}
                placeholder="步数 ≥"
                value={min}
                onChange={(e) => setMin(e.target.value)}
              />
              <input
                type="number"
                aria-label="最少重踩双色开关数"
                title="参考路线中至少有几枚双色开关被重复踩到"
                min={0}
                placeholder="重踩 ≥"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
              />
            </div>
            <div className="row result-status">
              <p className="meta" role="status">
                {running
                  ? '已生成 ' + items.length + ' / ' + options.count + ' 张'
                  : status === 'error'
                    ? '本批出错'
                    : status === 'cancelled'
                      ? '已停止'
                      : items.length < options.count
                        ? '达到尝试上限'
                        : '生成完成'}{' '}
                · 种子 {options.seed}
              </p>
              <button className="link" onClick={() => setShowFilters(true)}>
                <SlidersHorizontal />
                死局筛选{filterCount > 0 && ' · ' + filterCount}
              </button>
            </div>
            {showFilters && (
              <Dialog title="死局筛选" close={() => setShowFilters(false)}>
                <p>
                  留空表示不限。隐蔽入口指走错后仍能移动的死局入口。深度按从入口到最远可达格的最短步数计算。
                </p>
                <div className="trap-fields">
                  {criteria.map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        type="number"
                        min="0"
                        max={key.startsWith('ratio') ? 100 : undefined}
                        step={key.startsWith('ratio') ? 'any' : 1}
                        placeholder="不限"
                        value={thresholds[key] ?? ''}
                        onChange={(e) => setThresholds({ ...thresholds, [key]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
                <p>决策数和参考路线深度只看一条最短路线。其余指标统计全图。</p>
                <div className="actions">
                  <button className="btn" onClick={() => setThresholds({})}>
                    清空条件
                  </button>
                  <button className="btn primary" onClick={() => setShowFilters(false)}>
                    查看 {list.length} 张地图
                  </button>
                </div>
              </Dialog>
            )}
          </section>
          <div className="result-list" aria-label="已生成的地图">
            {list.map((item) => (
              <button
                key={key(item.maze)}
                aria-pressed={current === item}
                onClick={() => select(item)}
              >
                <b>{numberTag(items.indexOf(item) + 1)}</b>
                <span className="tier" data-tier={item.difficulty}>
                  {item.difficulty}
                </span>
                <span>{item.analysis.moves.length} 步</span>
                <span>
                  {item.analysis.deadlocks?.dead
                    ? '深度 ' + item.analysis.deadlocks.depth
                    : '无死局'}
                </span>
                {stored.has(key(item.maze)) && <Check />}
              </button>
            ))}
          </div>
          <section>
            <button
              className="btn primary"
              disabled={!list.length || running || allSaved}
              onClick={() => add(list.map((row) => row.maze))}
            >
              {allSaved ? (
                <>
                  <Check />
                  已保存
                </>
              ) : (
                <>
                  <Save />
                  保存筛选结果
                </>
              )}
            </button>
            <p className="meta">
              已尝试 {attempts}{' '}
              张。导出保留原编号，每题一份文本。试玩、编辑或测试会自动保存所选地图。
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}
