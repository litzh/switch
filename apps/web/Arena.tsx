import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Download, Play, Square, Swords, Upload } from 'lucide-react'
import { bots, replay, start, type Bot, type Match } from 'switch/run/duel/battle'
import { arenas, type Arena as ArenaMap, type Pair } from 'switch/run/duel/maps'
import { createDuelReplay, parseReplay } from 'switch/run/replay'
import { Stage, Viewer, label, tactics } from 'switch/ui/arena'

type RecordEntry = { arena: ArenaMap; match: Match<string> }

function save({ arena, match }: RecordEntry) {
  const data = createDuelReplay(arena, match)
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'switch-run-duel-' + arena.id + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Arena() {
  const [map, setMap] = useState(arenas[0])
  const [pair, setPair] = useState<Pair<Bot>>(['Racer', 'Tactician'])
  const [matches, setMatches] = useState<RecordEntry[]>([])
  const [index, setIndex] = useState(-1)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<Worker | null>(null)
  const current = matches[index]
  const race = useMemo(() => current && replay(current.arena, current.match), [current])
  const preview = useMemo(() => ({ arena: map, history: [start(map)], events: [] }), [map])

  useEffect(() => () => active.current?.terminate(), [])
  function stop() {
    active.current?.terminate()
    active.current = null
    setRunning(false)
  }
  function add(entry: RecordEntry) {
    setMatches((previous) => [...previous, entry])
    setIndex(matches.length)
    setError('')
  }
  function play() {
    setError('')
    setRunning(true)
    try {
      const worker = new Worker(new URL('./arena.worker.ts', import.meta.url), { type: 'module' })
      active.current = worker
      worker.onerror = () => {
        if (active.current !== worker) return
        stop()
        setError('无法启动对战，请刷新后重试。')
      }
      worker.onmessage = ({ data }: MessageEvent<{ match: Match } | { error: string }>) => {
        if (active.current !== worker) return
        stop()
        if ('error' in data) setError(data.error)
        else add({ arena: map, match: data.match })
      }
      worker.postMessage({ arena: map, pair })
    } catch (err) {
      stop()
      setError((err as Error).message)
    }
  }
  async function load(file: File) {
    setError('')
    try {
      if (file.size > 2 * 1024 * 1024) throw Error('回放文件不应超过 2 MiB')
      const entry = parseReplay(JSON.parse(await file.text()))
      if (entry.mode !== 'duel') throw Error('请在单人关卡的「关卡文件」中导入这份回放。')
      add(entry)
    } catch (err) {
      setError(err instanceof SyntaxError ? '无法读取回放文件' : (err as Error).message)
    }
  }
  return (
    <div className="switch-arena">
      <header>
        <div className="shell top">
          <a className="brand" href="?mode=arena">
            <span>
              <Swords />
            </span>{' '}
            Switch · Run <b>ARENA</b>
          </a>
          <a className="back" href="./">
            <ArrowLeft />
            单人闯关
          </a>
        </div>
      </header>
      <main className="shell">
        <div className="layout">
          {race ? (
            <Viewer
              key={index}
              race={race}
              index={index}
              count={matches.length}
              skip={(delta) => setIndex((index + delta + matches.length) % matches.length)}
              autoPlay
            />
          ) : (
            <section className="watch">
              <div className="titleLine">
                <h1>{map.name}</h1>
              </div>
              <div className="stage panel">
                <Stage race={preview} frame={0} trail={false} />
              </div>
              <div className="moments panel">
                <h2>共享开关 · 双人竞速</h2>
                <p>{map.hint}</p>
                <p>
                  两名 AI 每 6 帧同时决定按键。率先触旗者获胜，阵亡后 90 帧复活。同帧到达或 60
                  秒内都未到达时平局。
                </p>
              </div>
            </section>
          )}
          <aside className="setup panel">
            <h2>
              <Swords /> AI 对战
            </h2>
            <label>
              赛场
              <select
                disabled={running}
                value={map.id}
                onChange={(e) => {
                  setMap(arenas.find((a) => a.id === e.target.value)!)
                  setIndex(-1)
                }}
              >
                {arenas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            {pair.map((bot, side) => (
              <div key={side}>
                <label className={'team' + side}>
                  P{side + 1}
                  <select
                    disabled={running}
                    value={bot}
                    onChange={(e) => {
                      const players: Pair<Bot> = [...pair]
                      players[side] = e.target.value as Bot
                      setPair(players)
                    }}
                  >
                    {bots.map((b) => (
                      <option key={b} value={b}>
                        {b} · {label[b]}
                      </option>
                    ))}
                  </select>
                </label>
                <p>{tactics[bot]}</p>
              </div>
            ))}
            <button className="run-race" onClick={running ? stop : play}>
              {running ? (
                <>
                  <Square />
                  停止模拟
                </>
              ) : (
                <>
                  <Play />
                  开始对战
                </>
              )}
            </button>
            <div className="replay-links">
              <label>
                <Upload />
                导入对战回放
                <input
                  type="file"
                  disabled={running}
                  accept=".json,application/json"
                  aria-label="导入对战回放"
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0]
                    if (file) void load(file)
                    e.currentTarget.value = ''
                  }}
                />
              </label>
              <button disabled={!current} onClick={() => save(current)}>
                <Download />
                下载回放
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
            {!!matches.length && (
              <label>
                本次记录
                <select value={index} onChange={(e) => setIndex(Number(e.target.value))}>
                  <option value={-1}>预览当前赛场</option>
                  {matches.map((m, i) => (
                    <option key={i} value={i}>
                      {i + 1}. {m.arena.name} · {m.match.bots.join(' / ')}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </aside>
        </div>
      </main>
    </div>
  )
}
