<!-- BEGIN 233 (auto-managed) -->
## 233 Agent Toolchain (project-scoped)

This project has the 233 agent toolchain installed (H5 zip upload and game create).

1. Read the full skill first: .233-agent/233-skill.md
2. Run ./.233-agent/233 check at the start of each task
3. After install, or if check prints grant=missing, run ./.233-agent/233 auth

If files are missing, reinstall from the project root:

curl -fsSL https://wstatic-01-ali.233leyuan.com/common/skills/creator/releases/0.2.38/install.sh | bash
<!-- END 233 -->

## 项目测试偏好

按用户要求，后续跳过电脑离线版测试，包括打开 Play.html 和运行 test:offline。手机端验证使用 H5 网页或相应的平台包。

## 网页端协作

- [统一仓库](https://github.com/chen978000/city_game_gta)目前只用 `main`。网页端在 `H5-Mobile/` 开发，游戏源码和构建工具分别在其 `src/` 和 `tools/` 下。根目录有同名旧文件，网页任务不要同步修改两套源码。
- 用户负责分发任务。项目和产品经理只维护[开发计划](开发计划.md)、执行检验并记录[验收结果](docs/tasks/README.md)。计划中的候选功能不代表已派发。开发者按用户分配的范围实现和自测。
- 开工和交付前用 `git status -sb`、`git fetch origin` 核对主线。工作区干净且仅落后时用 `git pull --ff-only origin main`。遇到他人改动或历史分叉时先核对差异，保留双方工作。只提交本次涉及的文件，不强推。
- 网页测试从源码构建到独立的 `H5-Mobile/dist/` 子目录。不要提交生成的网页包、本地平台配置、凭据或测试存档。上传、提审按用户授权分别执行。
- 每个网页端功能和修复都按[移动端性能检查](docs/mobile-performance.md)对比改动前后的帧率、卡顿和内存。保留全屏操作和原有玩法。手机循环加载已基本解决，日常做回归检查，复现后再恢复专项排查。提交时分开写模拟结果、真机结果和未测项。
