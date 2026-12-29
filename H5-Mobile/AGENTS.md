<!-- BEGIN 233 (auto-managed) -->
## 233 Agent Toolchain (project-scoped)

This project has the 233 agent toolchain installed (H5 zip upload and game create).

1. Read the full skill first: .233-agent/233-skill.md
2. Run ./.233-agent/233 check at the start of each task
3. After install, or if check prints grant=missing, run ./.233-agent/233 auth

If files are missing, reinstall from the project root:

curl -fsSL https://wstatic-01-ali.233leyuan.com/common/skills/creator/releases/0.2.38/install.sh | bash
<!-- END 233 -->

## 移动网页开发

遵循[仓库协作规则](../AGENTS.md)，开工前查看[当前任务和验收标准](../docs/tasks/README.md)。以本目录的 `src/`、`tools/` 和 `VERSION` 为准。仅验证移动 H5 或对应平台包，跳过电脑离线版，不打开 `Play.html`，不运行 `test:offline`。保留全屏触控区域和原有玩法。
