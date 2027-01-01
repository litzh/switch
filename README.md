# Switch · 开关

Switch 是围绕开关机关设计的游戏。**Maze** 是平面迷宫，玩家需要记住每枚双色开关的触发顺序。**Run** 是横版跳跃闯关。踩下开关会翻转同色砖块，你可以借此搭桥，也可能让自己脚下的平台消失。Arena 把两条赛道连到同一组机关上，两名 AI 要在争夺终点时考虑对手的动作。

## 直接玩

使用 Node.js 24+ 和 npm，在本仓库根目录执行以下命令。

```sh
npm ci --ignore-scripts
npm run dev
```

### Maze 平面迷宫

在终端显示的本机地址后加上 `/maze/`。点关卡名可从八张内置地图和本机保存的自定义关卡中选择。第 03、04 关仅一格墙的初始状态不同，适合对照测试。第 07 关「松发渡桥」可练习松发时机，第 08 关「深巷迷途」是专家题。

- **游玩**　用方向键、WASD、屏幕按钮或轻扫棋盘移动。Z 撤销，R 重置。默认不限步，死局提示可关闭。数字开关在踏入时触发，字母 H 至 P 在成功离开时触发。每枚双色开关独立轮换。
- **地图编辑**　拖动画笔，右键擦除。编辑器提示双色开关的摆位，自动检查可解性。打开「分析详情」可查看最短路线和死局统计，回放走错后仍能继续移动的岔路。自定义地图保存在当前浏览器，可导出 JSON 备份。
- **批量生成**　v3 默认混合生成 8 张，可选入门、进阶、困难、专家四档，也可加入松发开关。按难度、最短步数、重踩数和死局指标筛选后，可分别打包导出地图和单题。新版种子不能复现旧版批次，旧地图 JSON 仍可导入。
- **LLM 测试**　每次只把一份题目文本发给禁用工具的新会话。题面不含最短步数或参考答案。粘贴移动序列即可评分和回放。合法通关保底 70 分，最短解得 100 分。

运行 `npm run build:maze` 可生成单文件离线版 `apps/web/dist/Switch-Maze.html`。详细规则和程序接口见 [Maze 接入说明](docs/maze.md)。

### Run 横版闯关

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

项目名和包名是 `switch`。根入口提供 `maze` 和 `run` 命名空间，分别对应 `switch/maze` 和 `switch/run`。两个玩法独立构建网页入口。`switch/ui` 提供可嵌入的 Run 组件。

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
