# MCP 与 A2A 智能体接入如何设计

> 难度：★★★★★
>
> 重要程度：★★★★☆
>
> 建议回答时间：2～3 分钟

## 面试场景与考察意图

面试官常把模型上下文协议（Model Context Protocol，MCP）和智能体间协议（Agent2Agent Protocol，A2A）放在一起问：两者分别解决什么问题、平台前端展示什么、心跳是否等于可用、工具调用为什么需要确认。考察重点是协议边界、任务状态、安全和可观测性，而不是背诵缩写。

## 30 秒回答

> MCP 更关注 AI 应用如何以统一方式发现和调用工具、资源与提示；A2A 更关注独立智能体之间如何发现能力、发送消息、跟踪任务和接收产物。平台前端通常负责服务注册、能力列表、认证配置的安全输入、连通性检查、启停和授权，以及运行时的工具调用或任务状态展示。心跳只能证明某次探测成功，不能证明认证、能力发现和真实调用全部可用；高风险操作还要做服务端鉴权、参数脱敏和用户确认。

## 2 分钟标准回答

按照 MCP 官方架构，AI 应用作为 host，通过一个或多个 client 连接 MCP server；server 可以声明 tools、resources、prompts 等能力。前端管理页可以展示 server 元信息和发现到的能力，但密钥不能长期明文保存在浏览器。运行时如果模型建议调用工具，UI 应展示工具名、脱敏参数、状态和结果摘要；写文件、发消息等副作用操作需要额外授权策略，不能把模型输出直接当执行许可。

A2A 解决的是另一个层次：一个智能体如何发现另一个智能体的身份、接口、技能和能力，再用 message 或 task 协作。官方概念包括 Agent Card、Message、Part、Task 和 Artifact；任务更新可以按协议能力通过轮询、流式连接或推送通知获得。前端需要把任务的等待、执行、需要输入、完成、失败或取消明确展示，并保留 taskId、contextId 和产物版本，不能把它降级成一段聊天字符串。

在警务智能体平台源码中，可以确认存在 MCP 内置/外部能力管理、A2A 注册、平台内/第三方来源标识、心跳触发与历史记录。我的项目表达使用“参与相关页面开发或联调”，不说“设计了 MCP/A2A 协议”或“负责智能体编排服务”。

## 结合真实项目怎么回答

> `[项目经验]` 平台业务涉及 MCP、A2A 和智能体管理。我参与相关页面或联调时，前端关注的是配置录入、能力选择、来源标识、状态反馈和错误展示。协议服务端、认证交换和智能体实际执行属于后端或平台能力，因此面试中要把“能解释协议和前端治理”与“本人设计协议实现”分开。

## 官方概念与版本边界

`[官方文档]` MCP 采用 client-host-server 架构，server 可以提供 tools、resources 和 prompts。A2A 使用 Agent Card 描述智能体身份、接口、能力、认证和技能，并用 Message、Task、Artifact 等对象表达协作。

这些协议仍在演进。正文只使用跨版本稳定概念；字段名、传输绑定和具体状态应以项目锁定版本与对应规范为准，不把“latest”页面的字段直接套到历史项目。

## MCP 与 A2A 对比

| 维度 | MCP | A2A |
| --- | --- | --- |
| 主要关系 | AI 应用/模型与工具、资源、提示 | 智能体与智能体 |
| 能力发现 | server capabilities、tools/resources/prompts | Agent Card、skills、capabilities |
| 运行单元 | 工具调用、资源读取、提示获取 | message、task、artifact |
| 常见 UI | server 管理、工具列表、调用卡片 | 智能体目录、任务时间线、产物列表 |
| 状态重点 | 发现、授权、调用、结果、错误 | 创建、执行、等待输入、完成、失败、取消 |
| 安全重点 | 工具权限、参数、数据泄露、副作用 | 智能体身份、任务授权、产物访问、推送验证 |

两者可以同时出现：主智能体通过 A2A 把任务交给专业智能体，专业智能体再通过 MCP 使用工具和资源。这只是合理组合方式，不代表所有系统都必须这样实现。

## 平台管理模型

~~~mermaid
flowchart LR
  A["平台管理员"] --> R["注册与配置"]
  R --> M["MCP Server"]
  R --> G["A2A Agent"]
  M --> T["工具、资源、提示"]
  G --> C["Agent Card 与技能"]
  U["业务用户"] --> H["主智能体"]
  H --> G
  H --> M
  M --> O["工具结果"]
  G --> K["任务状态与产物"]
  O --> V["受控前端渲染"]
  K --> V
~~~

图中“注册与配置”是平台能力，不等于浏览器直接持有外部服务密钥。敏感凭据应提交到受控服务端，前端回显掩码或是否已配置。

## 前端数据模型

~~~ts
type ConnectionStatus = 'unchecked' | 'checking' | 'healthy' | 'degraded' | 'unavailable'

interface RegisteredCapability {
  id: string
  kind: 'mcp-server' | 'a2a-agent'
  name: string
  source: 'platform' | 'external'
  enabled: boolean
  connectionStatus: ConnectionStatus
  lastCheckedAt: string | null
  capabilityVersion: string | null
}

type RuntimeItem =
  | {
      id: string
      type: 'tool-call'
      name: string
      status: 'waiting-approval' | 'running' | 'success' | 'failed' | 'cancelled'
      safeArguments: Record<string, unknown>
      resultSummary?: string
    }
  | {
      id: string
      type: 'agent-task'
      agentId: string
      taskId: string
      status: 'submitted' | 'working' | 'input-required' | 'completed' | 'failed' | 'cancelled'
      artifacts: Array<{ id: string; mediaType: string; label: string }>
    }
~~~

`safeArguments` 不是原始参数的别名，而是服务端或受信逻辑生成的脱敏视图。密码、token、文件正文和个人信息不能为了“便于排查”直接显示在调用卡片中。

## MCP 管理页应展示什么

### 注册与发现

- 名称、说明、来源和启用状态；
- 传输/协议版本与能力发现时间；
- tools、resources、prompts 的数量和可查看摘要；
- 认证是否配置，不回显完整凭据；
- 最近检查状态、耗时区间和错误分类；
- 权限范围、可用组织或角色。

### 工具调用卡片

- 工具显示名和稳定 ID；
- 调用发起方、开始时间和当前状态；
- 经过脱敏的参数摘要；
- 高风险操作的确认、拒绝和过期状态；
- 结果摘要、资源链接或可恢复错误；
- traceId 等诊断标识，不包含敏感内容。

工具调用的参数 schema 能改善表单与校验，但不能自动证明调用安全。服务端仍需按用户、租户、资源和动作鉴权。

## A2A 管理与任务展示

### Agent Card

前端可以把 Agent Card 理解为“可机器读取的智能体名片”：身份、描述、接口、能力、认证要求和技能。导入或刷新时要校验来源与 schema，并显示上次同步时间。不能因为 URL 可访问就默认它可信。

### 任务时间线

~~~mermaid
stateDiagram-v2
  [*] --> submitted
  submitted --> working
  working --> input_required
  input_required --> working: user_message
  working --> completed
  working --> failed
  submitted --> cancelled
  working --> cancelled
  completed --> [*]
  failed --> [*]
  cancelled --> [*]
~~~

这是用于前端表达的归一化状态机。具体协议状态以接入版本为准。任务进入终态后不应被普通增量事件倒退；同一 artifact 的增量通过稳定 ID 和序号合并。

### 更新获取方式

`[官方文档]` A2A 支持按能力使用轮询、流式更新或推送通知。前端通常只直接消费浏览器可访问的查询或流；Webhook 推送由服务端接收、验证并写入任务状态，再由前端查询或订阅，不能把浏览器页面当稳定 Webhook 接收端。

## 心跳为什么不等于可用

源码中存在手动心跳和历史记录，这能说明平台关注连通状态。面试回答要进一步分层：

1. 网络可达：域名解析、连接和 TLS 是否正常；
2. 协议握手：返回是否符合预期协议；
3. 身份认证：当前凭据是否有效；
4. 能力发现：工具或 Agent Card 是否可解析；
5. 最小调用：只读、低风险能力能否成功；
6. 业务可用：依赖服务、权限和实际任务是否正常。

一次心跳只覆盖其中一部分。UI 应显示“最近一次检查结果”，而不是永久绿色在线。错误要区分超时、认证失败、协议不兼容、能力为空和调用失败。

## 安全设计

### 凭据

- 浏览器不长期保存服务密钥；
- 编辑时使用“已配置”或掩码，不返回原值；
- 更新凭据和更新普通元数据分开授权；
- 日志、错误和心跳响应统一脱敏。

### 工具副作用

- 工具按只读、可逆写入、高风险操作分级；
- 高风险调用要求明确用户确认和服务端二次鉴权；
- 确认绑定 toolCallId、参数哈希和过期时间；
- 拒绝、取消和超时是显式状态；
- 模型文本不能直接触发 DOM、文件或外部系统副作用。

### 外部智能体

- 校验 Agent Card 来源、协议版本和认证方案；
- 不盲目信任第三方描述、技能名和产物内容；
- 产物按不可信输入处理，链接、HTML 和文件均需安全策略；
- 跨租户任务和产物访问由服务端鉴权；
- Push/Webhook 需要签名、重放防护和来源验证。

## 错误处理与可观测性

管理侧记录注册 ID、能力版本、检查时间、状态、错误分类和脱敏响应摘要。运行侧记录 conversationId、taskId/toolCallId、agentId/serverId、阶段、耗时、终止原因和 traceId。

不要记录完整参数、密钥、文件内容和敏感产物。若要展示原始响应，必须按角色控制、脱敏并限制长度；“调试方便”不能成为公开敏感报文的理由。

## 测试方案

### 管理页

- 新增、编辑、删除、启停和重复提交；
- 凭据掩码、更新与取消；
- 平台内/第三方来源回显；
- 心跳成功、超时、认证失败和非法响应；
- 能力列表刷新与旧版本兼容。

### 运行时

- 工具调用等待确认、批准、拒绝、过期与失败；
- A2A task 状态乱序、重复和终态保护；
- artifact 分片合并与重复去重；
- 流断开后查询最终任务状态；
- 用户取消与服务端确认取消；
- 第三方产物含危险 HTML、链接或文件。

## 方案对比

| 问题 | 简化做法 | 稳健做法 |
| --- | --- | --- |
| 可用性 | 心跳成功就标绿色 | 分层检查 + 最近检测时间 + 错误分类 |
| 凭据 | 表单回显原值 | 服务端保存、前端掩码、独立更新权限 |
| 工具调用 | 收到事件立即执行 | 风险分级、参数脱敏、确认与二次鉴权 |
| A2A 结果 | 拼成聊天文本 | task/message/artifact 结构化展示 |
| 流断开 | 直接失败或完成 | 恢复订阅或查询最终 task 状态 |
| 第三方内容 | 默认信任 | 来源校验、内容净化、权限和审计 |

## 面试官可能继续追问

1. MCP 的 host、client、server 分别是什么？
2. tools、resources、prompts 有什么差异？
3. MCP 与普通 REST 工具注册有什么不同？
4. Agent Card 里前端最关心哪些信息？
5. A2A 的 Message、Task 和 Artifact 如何区分？
6. 为什么 Webhook 不应由浏览器直接接收？
7. 心跳成功为何仍可能真实调用失败？
8. 高风险工具确认如何防止参数被确认后替换？
9. 流断开后如何恢复长任务状态？
10. MCP 与 A2A 为什么不是互相替代关系？

## 常见错误回答

- “MCP 就是给模型调接口”：忽略资源、提示、能力发现和 host/client/server 边界。
- “A2A 就是多个机器人互相聊天”：忽略 Agent Card、任务生命周期和产物。
- “心跳正常就说明服务可用”：只证明某次探测的一部分链路。
- “密钥输入框用 password 类型就安全”：值仍可能被回传、缓存、记录或泄漏。
- “模型选择了工具就可以执行”：模型建议不等于用户授权和服务端鉴权。

## 回答评分

### 40 分

只能说 MCP 调工具、A2A 连智能体。

### 60 分

能区分两者目标，知道工具列表、Agent Card 和任务状态。

### 80 分

能结合平台说明注册、能力发现、心跳、工具确认、任务与产物展示，并说清前后端边界。

### 90～95 分

还能讨论协议版本、恢复机制、参数哈希、凭据掩码、Webhook 验证、终态幂等和可控测试。

## 面试官视角

优秀回答会先用一句话区分“智能体用能力”和“智能体间协作”，再落到前端的管理态与运行态。能够主动说出心跳的局限、工具副作用确认和第三方产物不可信，通常比堆协议名词更有说服力。

## 知识来源与可信度

- `[官方文档]`：[MCP Architecture](https://modelcontextprotocol.io/docs/learn/architecture) 用于 host/client/server 与核心能力边界；[A2A Key Concepts](https://a2a-protocol.org/latest/topics/key-concepts/) 用于 Agent Card、Message、Task、Artifact 和更新机制。
- `[源码结论]`：项目存在 MCP 内置/外部管理、A2A 注册、来源标识、心跳触发与历史记录。
- `[项目经验]`：MCP/A2A 属于平台业务范围，个人使用“参与页面开发或联调”口径。
- `[行业实践]`：凭据掩码、风险分级、参数确认和可观测性是常见治理方式。
- `[合理推断]`：统一运行时模型和分层健康检查是演进建议，不表述为项目已全部实现。

## 本题复习清单

- [ ] 能用一句话区分 MCP 与 A2A。
- [ ] 能解释 MCP 的 host、client、server 和三类核心能力。
- [ ] 能解释 Agent Card、Message、Task、Artifact。
- [ ] 能说出心跳不等于可用的至少四层原因。
- [ ] 能设计工具调用确认和参数脱敏。
- [ ] 能区分源码存在、本人参与和协议官方能力。
