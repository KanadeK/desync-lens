# Desync Lens

Desync Lens 是一个零运行时依赖、引擎无关的游戏确定性回放取证工具。它把两次真实模拟运行保存为带 SHA-256 哈希链的 replay，找出首个分歧 tick 和具体 JSON 路径，自动剔除无关输入，并生成无需联网的单文件 HTML 报告。

它不是录屏工具，也不会把本来不确定的游戏“魔法般变确定”。你需要提供一个很薄的 headless 适配器；Desync Lens 负责让失败可复现、可验证、可进入 CI。

[在线查看取证报告](https://kanadek.github.io/desync-lens/) ·
[English README](README.md)

## 快速验收

需要 Node.js 20 或更高版本。

```bash
git clone https://github.com/KanadeK/desync-lens.git
cd desync-lens
npm install
npm run demo
node ./bin/desync-lens.js verify examples/generated/baseline.replay.json
node ./bin/desync-lens.js compare \
  examples/generated/baseline.replay.json \
  examples/generated/candidate.replay.json \
  --html examples/generated/report.html
```

最后一条命令应退出 `2`，因为示例中的候选实现真的含有一个冷却时间差一错误。完整 20 tick 输入在 tick 3 首次分歧；缩减器会反复运行两套适配器，最终只保留 tick 0 和 tick 3 两次开火输入。

## 核心能力

- 真实执行适配器和输入流，而不是输出固定报告。
- 对初始状态和每帧 input/state/events 建立连续 SHA-256 哈希链。
- 分开报告输入、状态、事件和帧长度差异。
- 支持 JSON Pointer 通配忽略和按路径设置绝对/相对浮点容差。
- 通过 delta debugging 得到 1-minimal 输入复现。
- 输出无 CDN、无遥测、自包含的 HTML 取证报告。
- 提供 CLI 与 GitHub Action；稳定退出码为 `0` 同步、`2` 不同步、`3` 证据损坏。

## 发布前门禁

```bash
npm test
npm run coverage
npm run demo
npm run benchmark
npm run lint
npm run secret-scan
npm run verify
npm run package
npm run release-check
```

任何一步失败时，请按
[故障与修复流程](docs/TROUBLESHOOTING.md)处理，单独重跑失败项后再重跑
`npm run verify`。本地通过不代表已经发布；公开仓库、CI、Pages、Release 资产、SHA-256 和贡献者身份都必须在线复核。

更多内容见 [英文主文档](README.md)、[适配器指南](docs/ADAPTER_GUIDE.md)、
[架构](docs/ARCHITECTURE.md)和[回放格式](docs/REPLAY_FORMAT.md)。
