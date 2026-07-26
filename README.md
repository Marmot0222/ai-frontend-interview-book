# AI 前端面试宝典

> 结合真实 AI 项目、技术原理、源码分析、系统设计与表达训练的前端面试长期知识库。

[![Docs CI](https://github.com/Marmot0222/ai-frontend-interview-book/actions/workflows/docs.yml/badge.svg)](https://github.com/Marmot0222/ai-frontend-interview-book/actions/workflows/docs.yml)

## 项目定位

本书面向 2～5 年经验的前端工程师。它不是只给结论的八股题库，而是帮助读者回答三个问题：技术为什么这样选、真实项目中如何落地、面试时怎样在不夸大职责的前提下讲清价值。

内容以政务 AI 超级助理、警务智能体平台、数智警务工作台、AI 博客和可配置 AI 对话流等真实项目为背景，覆盖 AI 应用前端、Vue、React、JavaScript、TypeScript、浏览器、网络、工程化、性能和系统设计。

## 为什么创建

AI 前端岗位既考察传统前端基本功，也会继续追问流式协议、检索过程、异构内容渲染、知识图谱、智能体和工程稳定性。网上资料常把定义、项目经验和推测混在一起，本书因此强调：

- 口头答案与原理分析分开；
- 个人贡献与团队成果分开；
- 官方事实、源码结论、行业实践、项目经验和合理推断分开；
- 正常路径与失败、取消、竞态、安全等边界情况一起讨论。

## 适合谁

- 具有 1～5 年经验，正在准备中高级面试的前端开发者；
- Vue 或 React 开发者；
- 希望转向 AI 应用前端的开发者；
- 参与过大模型、RAG、智能体、知识库或知识图谱项目的开发者。

## 内容体系

| 卷 | 主题 | 当前状态 |
| --- | --- | --- |
| 第一卷 | 项目深挖与面试表达 | 进行中：政务 AI、警务智能体与数智工作台首批专题已完成 |
| 第二卷 | AI 应用开发 | 已建立知识地图 |
| 第三～四卷 | Vue、React | 已建立知识地图 |
| 第五卷 | JavaScript、TypeScript | 已建立知识地图 |
| 第六～十卷 | 浏览器、网络、工程化、性能、系统设计 | 已建立知识地图 |
| 第十一～十四卷 | 算法、HR、模拟面试 | 已建立知识地图 |

完整导航见 [书籍目录](docs/SUMMARY.md)，实施进度见 [ROADMAP](ROADMAP.md)。

## 书籍特色

- 每篇核心文章包含 30 秒回答、完整回答和项目化表达；
- 解释面试官考察意图、方案对比和技术边界；
- 提供继续追问及参考答案、错误回答、分档评分和复习清单；
- 代码示例强调类型、取消、错误处理和可测试性；
- 不伪造 QPS、节点量、耗时、用户量或业务收益。

## 快速开始

环境要求：Node.js 20 或更高版本、pnpm。

```bash
pnpm install
pnpm docs:dev
```

构建与预览：

```bash
pnpm docs:build
pnpm docs:preview
```

## 目录说明

```text
docs/.vitepress/   VitePress 配置和主题
docs/guide/        阅读方法与回答框架
docs/project/      真实项目深挖
docs/ai/           AI 应用开发
docs/{topic}/      各前端专题卷
AGENTS.md          AI 协作强制规则
WRITING_GUIDE.md   写作与可信度规范
CONTRIBUTING.md    贡献流程
ROADMAP.md         分卷路线图
CHANGELOG.md       开发记录
```

此前生成的项目定制题库已整理为 [项目面试题库](docs/project/interview-question-bank.md)，可用于快速模拟；核心文章提供更深入的体系化解释。

## 写作原则

1. 不编造项目经历，不把团队成果包装成个人成果。
2. 版本相关结论注明适用范围，避免过时的绝对判断。
3. 面试回答适合口头表达，原理区再展开细节。
4. 项目数据缺失时使用定性描述，或标记“需结合实际项目数据补充”。
5. 每次新增文章同步目录、侧边栏、路线图与变更记录。

详细规则见 [WRITING_GUIDE.md](WRITING_GUIDE.md) 和 [AGENTS.md](AGENTS.md)。

## 路线图与贡献

近期优先完成第一卷的 AI 博客与可配置 AI 对话流，再进入 AI 应用核心知识。欢迎通过 Issue 或 Pull Request 贡献。提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，并运行 `pnpm docs:build`。

## 许可证

文档内容采用 [CC BY-NC-SA 4.0](LICENSE) 许可。示例代码仅供学习和面试准备参考，不承诺适用于生产环境。

## 免责声明

本项目不代表任何任职公司、客户或项目方的官方观点。文中项目细节经过抽象，不应提交密钥、内网地址、真实业务数据或其他敏感信息。面试答案需要结合候选人自己的真实经历调整。
