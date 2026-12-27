import { execFileSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const cwd = fileURLToPath(new URL('../', import.meta.url))

// Source archives use the host's TypeScript installation. Packed installs already
// contain dist and don't need a compiler. The assets step runs last.
export function ensureBuilt(force = false) {
  if (
    !force &&
    existsSync(join(cwd, 'dist/assets/run/game.ts')) &&
    existsSync(join(cwd, 'dist/index.js'))
  )
    return
  const tsc = fileURLToPath(import.meta.resolve('typescript/bin/tsc'))
  rmSync(join(cwd, 'dist'), { recursive: true, force: true })
  for (const args of [[tsc, '-p', 'tsconfig.json'], ['tools/assets.mjs']]) {
    execFileSync(process.execPath, args, { cwd, stdio: 'inherit' })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) ensureBuilt(true)
