# 接入 Switch

使用 Node.js 24+ 和 ESM。在 Switch 目录执行 `npm ci --ignore-scripts` 和 `npm pack`，然后在使用方执行 `npm install /path/to/switch-0.1.0.tgz`。React 组件使用 React 19.2 和 React DOM 19.2。若直接锁定 GitHub 源码归档，在安装后通过 `import { ensureBuilt } from 'switch/build'` 调用一次 `ensureBuilt()`，需要宿主提供 TypeScript 5.9、Vite 及 Node.js、React 类型。已打包的版本可直接使用。

## 游戏与回放

```ts
import { run } from 'switch'
import { levels } from 'switch/run/levels'

const world = run.compile(levels[0])
const firstFrame = run.step(world, run.initial(world), run.RIGHT | run.RUN)
```

`switch/run/sdk` 提供 `MapBuilder`、`Game`、快照和预览，`switch/run/judge` 根据规则逐帧验证通关证明。`switch/run/duel` 提供赛场、共享开关和同时结算的双人模拟。

`switch/run/replay` 的 `createSoloReplay(map, proof)` 与 `createDuelReplay(arena, match)` 都会复验输入。保存其 JSON 即可转移到另一台机器。`parseReplay(value)` 校验 `formatVersion`、`game`、`engineVersion`、`mode`，从关卡与按键重新计算过程。旧版 `{ map, solution }` 和 `{ arena, match }` 仍可读。录像只含重演所需的数据，不执行策略代码。

## 运行策略

- 单人程序导出 `solve(map, { timeMs })`，返回按序排列的 `[帧数, 按键位掩码]` 数组。没有路线时返回空数组。内置求解器为 `sprint`、`beam`、`explore`。在源码仓库中运行 `node examples/batch.mjs` 可查看两张图的结果。
- 双人策略是单个 TypeScript 文件，只能从 `./sdk.ts` 导入。用 `switch-game run sdk --out sdk.ts` 生成类型和模拟器。导出 `init(map, config)` 和 `act(state, budget)`，每次决策提交接下来 6 帧的按键。内置玩家为 Racer、Saboteur 和 Tactician。
- `switch/run/runner` 提供 `runSolver`、`runDuel`、`runBatch`、`runTournament`、`standings`。批量调用支持 `concurrency`、`signal` 和 `onProgress`。回调按完成顺序执行，返回数组保持赛程顺序。对战可选全循环或首位玩家挑战其他人的 `challenge` 赛制。
- `switch/run/runner/browser` 在浏览器执行内置策略。`switch/run/resources` 仅用于 Node.js，提供 `getSolverFiles()`、`getDesignerFiles()`、`duelExample` 和 `getDuelSdk()` 等资源。求解器包与制图 SDK 分开生成。

## 嵌入网页

```tsx
import { RunGame } from 'switch/ui'
import 'switch/ui/run.css'

export function Play() {
  return <RunGame initial={{ manual: true }} onComplete={replay => console.log(replay)} />
}
```

`challenges` 接收宿主提供的 `{ id, map, solution? }[]`，可通过 `onLevelChange` 同步页面地址。`RunReplay` 和 `MapEditor` 可单独使用。轨迹详情引入 `switch/ui/trace.css`。双人组件 `Stage`、`Viewer` 从 `switch/ui/arena` 导入，并加载 `switch/ui/arena.css`。Vite 开发时可将 `switch` 加到 `optimizeDeps.exclude`，保留相对 Worker 地址。

## 外部评测

宿主将可信地图、策略源码和执行器传给 Runner。`SolverExecutor` 接收临时目录、启动参数和取消信号，并把子进程交给协议处理函数。`DuelExecutor` 为每个玩家提供独立进程和清理回调。执行器负责隔离策略、限制资源和终止底层容器。内置的本机执行器仅适用于可信代码。批次分配、评测集版本、匿名化、正式成绩与归档由宿主维护。
