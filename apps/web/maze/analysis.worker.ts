import { run, type Query } from './tasks.ts'

self.onmessage = (event: MessageEvent<Query>) => {
  for (const response of run(event.data)) {
    if (response) self.postMessage(response)
  }
}
