import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('../apps/web/maze/', import.meta.url))
const destination = resolve(process.argv[2] ?? join(root, '../dist/Switch-Maze.html'))

// Keep both modules self-contained. Vite turns ?worker&inline into a Blob worker.
const output = { format: 'es', codeSplitting: false }
const bundle = await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  worker: { format: 'es', rolldownOptions: { output } },
  build: {
    write: false,
    assetsInlineLimit: () => true,
    cssCodeSplit: false,
    modulePreload: false,
    rolldownOptions: { input: join(root, 'main.tsx'), output },
  },
})

const entry = bundle.output.find((file) => file.type === 'chunk' && file.isEntry)
const style = bundle.output.find((file) => file.type === 'asset' && file.fileName.endsWith('.css'))
if (!entry || !style || bundle.output.length !== 2) {
  const files = bundle.output.map((file) => file.fileName).join(', ')
  throw new Error('Expected a standalone Maze module and CSS. Got ' + files)
}
const imports = [...entry.imports, ...entry.dynamicImports]
if (imports.length) {
  throw new Error('Unexpected external imports in the offline Maze module: ' + imports.join(', '))
}

const css = Buffer.from(style.source)
  .toString('utf8')
  .replace(/<\/(style)/gi, '<\\/$1')
const js = entry.code.replace(/<\/(script)/gi, '<\\/$1')
const icon = await readFile(join(root, 'mark.svg'), 'base64')
const template = await readFile(join(root, 'index.html'), 'utf8')
const page = template
  .replace('./mark.svg', 'data:image/svg+xml;base64,' + icon)
  .replace('<script type="module" src="./main.tsx"></script>', '')
if (
  /\b(?:src|href)\s*=(?!\s*["']data:)/i.test(page) ||
  /@import\b|url\((?!\s*["']?(?:data:|#))/i.test(css)
) {
  throw new Error('Unexpected external asset in the offline Maze HTML or CSS')
}

// Use callbacks so $ sequences in the compiled code stay literal.
const html = page
  .replace('</head>', () => `<style>${css}</style>\n  </head>`)
  .replace('</body>', () => `<script type="module">${js}</script>\n  </body>`)

await mkdir(dirname(destination), { recursive: true })
await writeFile(destination, html)
console.log(`Switch Maze · ${destination} (${Buffer.byteLength(html)} bytes)`)
