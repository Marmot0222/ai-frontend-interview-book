# 警务智能体平台

## 本章目标

从 Vue 2 大型业务平台出发，解释 AI 对话、RAG 知识库、智能体配置、MCP、A2A、公文、权限、地图和图表如何在同一前端系统中协作。

## 已完成文章

- [项目概览与面试表达](./project-overview.md)：平台边界、个人职责、关键数据流与渐进演进；
- [Vue 2 多形态流式对话](./vue2-streaming-chat.md)：协议适配、请求隔离、响应式更新与测试；
- [RAG 知识库前端设计](./rag-knowledge-base.md)：目录、上传、解析、切片、权限、版本与引用；
- [MCP 与 A2A 智能体接入](./mcp-a2a-agent-integration.md)：能力发现、任务、心跳、安全与可观测性；
- [AI 异构消息渲染](./heterogeneous-message-rendering.md)：MessagePart、Registry、生命周期与降级；
- [Vue 2 渐进式重构](./vue2-progressive-refactoring.md)：安全网、边界治理、迁移、构建与回滚。

## 计划覆盖

- Vue 2 中的 SSE 会话、取消和响应式更新；
- 知识库目录、上传、切片、解析状态和组织权限；
- Markdown、Mermaid、ECharts、Mapbox GL 等异构消息；
- MCP 工具管理、A2A 智能体注册与健康检查；
- 老项目渐进式重构和 Webpack 性能治理。

## 真实项目关联与写作清单

内容以实际参与的知识库、公文、聊天展示和后台联调为主；平台级能力使用“参与”口径。六篇文章分别覆盖项目表达、流式交互、知识库、智能体协议、异构渲染和工程演进。

**当前状态：** M2 六篇核心文章已完成。
