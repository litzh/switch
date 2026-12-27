import { raceBots } from 'switch/run/runner/browser'
import type { Bot } from 'switch/run/duel/battle'
import type { Arena, Pair } from 'switch/run/duel/maps'

self.onmessage = ({ data }: MessageEvent<{ arena: Arena; pair: Pair<Bot> }>) => {
  try {
    self.postMessage({ match: raceBots(data.arena, data.pair) })
  } catch (error) {
    self.postMessage({ error: (error as Error).message })
  }
}
