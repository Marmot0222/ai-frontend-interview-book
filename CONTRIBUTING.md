# 贡献指南

感谢参与《AI 前端面试宝典》。本项目优先接受能够帮助真实面试表达、具备来源边界且可构建的内容。

## 开发流程

1. 从 `main` 创建主题分支，例如 `feat/add-agent-platform`。
2. 阅读 `AGENTS.md` 与 `WRITING_GUIDE.md`，搜索是否已有同主题文章。
3. 新增或修改正文，并同步 `docs/SUMMARY.md`、VitePress 侧边栏、`ROADMAP.md` 和 `CHANGELOG.md`。
4. 执行 `pnpm install`、`pnpm docs:build`。
5. 使用 Conventional Commits 提交并创建 Pull Request。

## Pull Request 应包含

- 修改目的与读者收益；
- 新增和修改的章节；
- 事实来源与项目经验边界；
- 实际执行的检查；
- 已知限制和后续计划。

## 内容审查

审查重点为准确性、口头表达价值、项目真实性、版本边界、代码质量、链接和 Mermaid 可用性。若引用外部资料，应优先官方文档和协议规范；不要大段复制受版权保护的内容。

## 安全与隐私

严禁提交密钥、内网域名、未脱敏业务数据、客户名称和私人联系方式。真实项目只保留理解技术问题所需的抽象信息。
