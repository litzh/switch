import { useEffect, useState } from 'react'
import AnalysisWorker from './analysis.worker.ts?worker&inline'
import { run, type Query, type Response } from './tasks.ts'

export function startTask(query: Query, receive: (response: Response) => void, fail: () => void) {
  let worker: Worker | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  let received = false
  function cancel() {
    stopped = true
    worker?.terminate()
    clearTimeout(timer)
  }
  function deliver(response: Response) {
    if (stopped) return
    received = true
    if (response.type !== 'progress') cancel()
    receive(response)
  }
  function fallback() {
    worker?.terminate()
    if (stopped) return
    if (received) {
      cancel()
      fail()
      return
    }
    const work = run(query)
    function tick() {
      const start = performance.now()
      try {
        while (!stopped) {
          const response = work.next()
          if (response.done) return
          if (response.value) deliver(response.value)
          if (performance.now() - start > 12 && !stopped) {
            timer = setTimeout(tick, 0)
            return
          }
        }
      } catch {
        cancel()
        fail()
      }
    }
    timer = setTimeout(tick, 0)
  }
  try {
    worker = new AnalysisWorker()
    worker.onmessage = (event: MessageEvent<Response>) => deliver(event.data)
    worker.onerror = (e) => {
      e.preventDefault()
      fallback()
    }
    worker.postMessage(query)
  } catch {
    fallback()
  }
  return cancel
}

// 查询对象由调用处按地图和快照缓存。移动、重置和切关后只显示当前快照的结果。
export function useTask(query: Query | undefined, delay = 0) {
  const [completed, setCompleted] = useState<{
    query: Query
    result: Response | { type: 'error' }
  }>()
  useEffect(() => {
    if (!query) return
    let cancel: (() => void) | undefined
    const timer = setTimeout(() => {
      cancel = startTask(
        query,
        (result) => setCompleted({ query, result }),
        () => setCompleted({ query, result: { type: 'error' } }),
      )
    }, delay)
    return () => {
      clearTimeout(timer)
      cancel?.()
    }
  }, [query, delay])
  return completed && completed.query === query ? completed.result : undefined
}
