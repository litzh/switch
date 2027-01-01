import { useEffect, useState, type ReactNode } from 'react'
import {
  BadgeCheck,
  Bot,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Download,
  FileText,
  Pause,
  Play,
} from 'lucide-react'
import { initial, prompt, type Maze } from 'switch/maze'
import { Board, Legend } from './Board.tsx'
import { CopyButton, Dialog, download } from './common.tsx'
import { WallStatus } from './Game.tsx'
import { useTask } from './useTask.ts'

export function Lab({ maze, title }: { maze: Maze; title: ReactNode }) {
  const [show, setShow] = useState(false)
  const [answer, setAnswer] = useState('')
  const [query, submit] = useState<{ type: 'grade'; maze: Maze; answer: string }>()
  const response = useTask(query)
  const result = response?.type === 'review' ? response.value : undefined
  const [cursor, setCursor] = useState(0)
  const [playing, setPlaying] = useState(false)
  const text = prompt(maze)
  const end = result ? result.states.length - 1 : 0
  const state = result?.states[cursor] ?? initial(maze)
  function seek(n: number) {
    setPlaying(false)
    setCursor(n)
  }
  useEffect(() => {
    if (result) seek(result.deadStep ?? result.states.length - 1)
  }, [result])
  useEffect(() => {
    if (!playing) return
    if (cursor >= end) {
      setPlaying(false)
      return
    }
    const timer = setTimeout(() => setCursor(cursor + 1), 250)
    return () => clearTimeout(timer)
  }, [cursor, end, playing])
  return (
    <>
      <div className="toolbar">
        {title}
        <span className="hint">
          自由通关 · <b>不限步</b>
        </span>
      </div>
      <div className="workspace">
        <div className="map-area">
          <Board maze={maze} state={state} trail={result?.states.slice(0, cursor + 1)} />
          {result && end > 0 ? (
            <div className="replay">
              <button
                className="icon"
                aria-label={playing ? '暂停' : '播放'}
                onClick={() => {
                  if (!playing && cursor === end) setCursor(0)
                  setPlaying(!playing)
                }}
              >
                {playing ? <Pause /> : <Play />}
              </button>
              <button
                className="icon"
                aria-label="上一步"
                disabled={!cursor}
                onClick={() => seek(cursor - 1)}
              >
                <ChevronLeft />
              </button>
              <input
                type="range"
                aria-label="回放步数"
                min={0}
                max={end}
                value={cursor}
                onChange={(e) => seek(Number(e.target.value))}
              />
              <button
                className="icon"
                aria-label="下一步"
                disabled={cursor === end}
                onClick={() => seek(cursor + 1)}
              >
                <ChevronRight />
              </button>
              <span>
                {cursor} / {end}
              </span>
            </div>
          ) : (
            <Legend />
          )}
        </div>
        <aside className="panel lab">
          <section>
            <h3>
              <FileText />
              导出单题
            </h3>
            <p>每次在禁用工具的新会话中发一道题。题面只含初始地图和规则，不含答案或最短步数。</p>
            <div className="actions">
              <CopyButton label="复制题目" text={text} />
              <button className="btn" onClick={() => download('switch-maze.txt', text)}>
                <Download />
                下载题目
              </button>
            </div>
            <button className="link" onClick={() => setShow(true)}>
              查看题目
              <ChevronRight />
            </button>
          </section>
          <section>
            <h3>
              <Bot />
              验证回答
            </h3>
            <textarea
              rows={3}
              spellCheck={false}
              value={answer}
              aria-label="移动序列"
              placeholder="粘贴移动序列（U D L R）"
              onChange={(e) => {
                setAnswer(e.target.value)
                submit(undefined)
                seek(0)
              }}
            />
            <button
              className="btn primary"
              disabled={!!query && !response}
              onClick={() => {
                seek(0)
                submit({ type: 'grade', maze, answer })
              }}
            >
              <ClipboardCheck />
              {query && !response ? '验证中…' : '验证答案'}
            </button>
            {result && (
              <p role="status" className={result.ok ? 'ok' : 'error'}>
                {result.ok ? <BadgeCheck /> : <CircleAlert />}
                {result.message}
              </p>
            )}
            {result && (
              <div className="review-score">
                <strong>
                  {result.score === null ? '已获 70 分，效率分待定' : result.score + ' 分'}
                </strong>
                {result.optimal !== undefined && <span>最短 {result.optimal} 步</span>}
                {result.deadStep !== undefined && (
                  <button className="link" onClick={() => seek(result.deadStep!)}>
                    {result.deadStep === 0
                      ? '初始地图无解'
                      : '第 ' + result.deadStep + ' 步进入死局'}
                  </button>
                )}
              </div>
            )}
            {response?.type === 'error' && (
              <p role="alert" className="error">
                验证失败，请重新提交
              </p>
            )}
          </section>
          <WallStatus mask={state.mask} />
        </aside>
      </div>
      {show && (
        <Dialog title="LLM 题目" close={() => setShow(false)}>
          <pre>{text}</pre>
          <CopyButton label="复制题目" text={text} />
        </Dialog>
      )}
    </>
  )
}
