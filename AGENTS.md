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

- 统一仓库为 [chen978000/city_game_gta](https://github.com/chen978000/city_game_gta)，集成分支为 `main`。网页端在 `H5-Mobile/` 开发，游戏源码和构建工具分别在其 `src/` 和 `tools/` 下。根目录有同名旧文件，网页任务不要同步修改两套源码。
- 项目和产品经理维护[开发计划](开发计划.md)与[任务看板](docs/tasks/README.md)，负责排优先级、分工、验收与协调合并。两位开发 AI 分别按 A、B 任务单实现和自测。先读看板，按任务号确认范围和基线。
- 每人使用独立工作区和任务分支。开工、交付前核对 `git status -sb` 与 `origin/main`，保留他人改动。只提交任务涉及的文件，通过 PR 交付，不强推或直接在共享工作区切分支。
- 网页测试从源码构建到独立的 `H5-Mobile/dist/` 子目录。不要提交生成的网页包、本地平台配置、凭据或测试存档。上传、提审按用户授权分别执行。
