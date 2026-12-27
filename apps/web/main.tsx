import { createRoot } from 'react-dom/client'
import { Swords } from 'lucide-react'
import { RunGame } from 'switch/ui'
import 'switch/ui/run.css'
import 'switch/ui/arena.css'
import { Arena } from './Arena.tsx'
import './style.css'

const mode = new URLSearchParams(location.search).get('mode')
createRoot(document.getElementById('app')!).render(
  mode === 'arena' ? (
    <Arena />
  ) : (
    <RunGame
      initial={{ manual: true }}
      toolbar={
        <a className="arena-link" href="?mode=arena" aria-label="AI 对战" title="AI 对战">
          <Swords />
          <span>AI 对战</span>
        </a>
      }
    />
  ),
)
