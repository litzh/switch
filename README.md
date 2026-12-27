# Switch · 开关

Switch 是围绕开关机关设计的游戏。第一种玩法 **Run** 是横版跳跃闯关。踩下开关会翻转同色砖块，你可以借此搭桥，也可能让自己脚下的平台消失。Arena 把两条赛道连到同一组机关上，两名 AI 要在争夺终点时考虑对手的动作。

## 直接玩

使用 Node.js 24+ 和 npm，在本仓库根目录执行以下命令。

```sh
npm ci --ignore-scripts
npm run dev
```

打开终端显示的本机地址。用 ← → 移动，按 ↑、空格或 A 跳跃，按住 Shift 或 B 加速，按 R 重来。每局限时 60 秒。也可以使用屏幕按键。

- 在「关卡文件」中打开地图、通关证明或回放。在编辑器中创建关卡，通关后可导出含解法的 ZIP。
- 选择内置求解器试玩，逐帧查看它的动作，或同屏比较两条路线。
- 进入「AI 对战」选择赛场和双方策略。可导入、导出单局录像。单人回放要在单人页面打开。

游戏、制图和录像都可以在本地运行。`npm run build:web` 把可部署的静态站生成到 `apps/web/dist/`。

## 在命令行运行 AI

先执行 `npm run build`。仓库中的 `npm run play --` 等价于安装包的 `switch-game run`。省略 `--out` 时结果写到标准输出，指定时只创建新文件。

```sh
npm run play -- solve --map 1 --solver sprint --out solo.json
npm run play -- replay solo.json
npm run play -- batch --map 1 --map 2 --solver sprint --solver beam --jobs 2 --out trials.json
npm run play -- duel --arena harbor --player Racer --player Saboteur --out duel.json
npm run play -- tournament --seed 0 --seed 1 --out league.json
npm run play -- sdk --out sdk.ts
```

`solve` 和 `duel` 生成的单局文件可以直接在网页中打开。`batch` 输出逐局结果，`tournament` 输出积分表和对局记录。三名内置 AI 在三个赛场进行双循环，每个种子共 18 局。地图和解法也可用 `validate`、`verify` 检查。完整参数见 `npm run play -- --help`。

**本机 Runner 只运行自己信任的代码。** 运行外部提交时，宿主负责进程隔离、资源限制和清理。Switch 提供对局协议、执行接口和判定，评测平台独立管理评测集、正式调度、评分和发布。

## 开发

项目名和包名是 `switch`。根入口提供 `run` 命名空间，`switch/run` 包含横版规则，`switch/ui` 提供可嵌入的 React 组件。后续无跳跃的平面迷宫可以作为独立玩法接入。当前版本只包含 Run。

- [玩法规则](src/run/kit/RULES.md)和[制图 SDK](src/run/designer/SDK.md)
- [接入指南](docs/integration.md)和[批量模拟示例](examples/batch.mjs)
- [独立网页](apps/web/main.tsx)和[Arena 页面](apps/web/Arena.tsx)

```sh
npm run check
npm test
npx playwright install chromium
npm run test:web
npm pack
```

已有 Chrome 或 Chromium 时，可设置环境变量 `CHROMIUM_BIN` 指向可执行文件，省略浏览器安装步骤。`npm pack` 生成带编译产物、类型、样式和离线资源的本地包。仓库保留了从 [LLMBench](https://github.com/litzh/llmbench) 迁出的游戏文件历史。
