import { globSync, copyFileSync, mkdirSync, chmodSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// The source package and the packed distribution expose exactly the same offline kits.
const root = fileURLToPath(new URL('../', import.meta.url))
function copy(name, target = name) {
  const dest = join(root, 'dist', target)
  mkdirSync(dirname(dest), { recursive: true })
  copyFileSync(join(root, 'src', name), dest)
}
for (const file of globSync(['**/*.css', '**/*.mjs', '**/*.svg'], { cwd: join(root, 'src') }))
  copy(file)
for (const file of globSync(
  [
    '{game,sdk,publish,baselines,judge,check}.ts',
    'benchmarks/*.ts',
    'duel/{agents,maps,battle}.ts',
    'runner/solo.ts',
    'runner/kit/*.ts',
    'runner/runner-worker.mjs',
    'designer/{SDK.md,example.ts}',
    'kit/{RULES.md,examples/solver.ts}',
  ],
  { cwd: join(root, 'src/run') },
))
  copy('run/' + file, 'assets/run/' + file)
chmodSync(join(root, 'dist/cli/index.js'), 0o755)
