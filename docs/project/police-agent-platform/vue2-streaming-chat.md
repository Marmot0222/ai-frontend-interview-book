# Vue 2 中如何治理多形态流式对话

> 难度：★★★★★
>
> 重要程度：★★★★★
>
> 建议回答时间：2～3 分钟

## 面试场景与考察意图

这道题常从“Vue 2 怎么接 SSE”开始，随后追问停止生成、切换会话、响应式更新、工作流事件、Markdown 安全和重复内容。面试官真正想确认的是：候选人是否能把多套历史接口收敛为稳定的数据流，而不是只会调用 `fetchEventSource`。

## 30 秒回答

> 项目使用 Vue 2 和 `@microsoft/fetch-event-source` 发起 POST 流式请求，调用方持有 AbortController。我的治理思路是把网络事件、领域状态和组件渲染分开：适配层统一解析文本、工作流节点、引用、完成和错误事件；状态层按 conversationId、requestId、messageId 幂等更新；Vue 2 通过 `$set` 或替换稳定对象触发更新，并对文本增量批量提交。用户停止、切会话和组件销毁时 abort，但旧回调写入前仍要校验请求身份。

## 2 分钟标准回答

历史平台中不同 AI 能力可能有不同事件名和返回结构，例如普通文本、Agent 中间步骤、工作流节点与最终结果。若每个 API 函数直接累加字符串，再把完整数组回调给页面，短期能工作，但会产生三类问题：协议分支重复、每个 token 引起深层更新、会话和请求身份依赖“数组最后一项”。

我会先保留现有接口，在外面增加适配层。适配层负责 JSON 解析、事件白名单、终态判断和错误分类，再输出统一领域事件。状态容器按会话保存消息，每条生成绑定 requestId 和 messageId；事件只有三个标识都匹配才允许更新。文本 delta 进入缓冲区，按动画帧或短间隔提交；引用和工作流节点按稳定 ID upsert。

Vue 2 对数组索引和新增属性的响应式支持有限，所以不直接修改任意深层字段。可以预先声明消息结构，使用 `Vue.set`/`this.$set` 更新指定项，或者创建新消息对象替换旧对象。重点是控制更新边界，而不是每个 token 都 `cloneDeep` 整个消息列表。

停止生成时调用 abort，并把消息显式标记为 stopped；AbortError 不显示成系统故障。切会话和销毁组件也执行清理。由于 abort 前排队的回调仍可能运行，reducer/更新函数必须再次检查 requestId。若后端任务独立于连接，还需要任务取消接口，不能声称浏览器断流必然停止推理。

## 结合真实项目怎么回答

> `[项目经验]` 警务智能体平台存在普通问答、智能体、工作流和其他业务流式接口，使用 POST SSE 客户端并由调用方传入 AbortController。页面支持停止生成，并用 Vue 2 的 `$set` 等方式更新消息。我的项目表达应聚焦参与的聊天展示、公文和知识库相关流式交互，不把所有流接口或整个平台状态架构说成个人独立设计。

## 现状中可以观察到什么

`[源码结论]` 从仓库可以确认：

- 多个 API 模块使用 `fetchEventSource`；
- 请求以 POST 发送，并传入 AbortSignal；
- 不同接口分别处理文本、工作流节点、引用和完成事件；
- 部分调用会累加完整文本或传回完整内容列表；
- 页面持有 controller，并在停止时调用 abort；
- Vue 2 页面使用 `$set` 或对象/数组替换更新消息。

这些事实能支撑“为什么需要统一适配层”的分析，但不能直接写成“已经完成全面重构”。后文实现是 `[行业实践]` 与 `[合理推断]` 的演进示例。

## 推荐分层

~~~mermaid
flowchart LR
  N["SSE 字节与原始事件"] --> A["协议适配层"]
  A --> E["统一领域事件"]
  E --> R["会话消息 reducer"]
  R --> V["Vue 2 响应式状态"]
  V --> C["文本、引用、工具、图表组件"]
  X["AbortController 与请求注册表"] --> N
  X --> R
~~~

### 协议适配层

只处理传输和协议：鉴权、状态码、JSON 解析、事件映射、正常结束与异常 EOF。它不知道某个 Vue 组件如何展示。

### 领域状态层

处理会话隔离、事件去重、终态、消息片段和重试。它接收统一事件，不读取原始服务端字段。

### 视图层

按 part 类型选择组件，管理滚动、可访问性和命令式实例。视图不在 `onmessage` 中拼业务对象。

## 消息和事件模型

下面使用 TypeScript 表达边界。即使旧项目主体是 JavaScript，也可以先用 JSDoc 或独立类型包逐步约束，不要求一次迁移全部文件。

~~~ts
type MessageStatus =
  | 'connecting'
  | 'streaming'
  | 'completed'
  | 'stopped'
  | 'failed'

type MessagePart =
  | { id: string; type: 'text'; text: string }
  | { id: string; type: 'citation'; title: string; documentId: string }
  | { id: string; type: 'workflow'; nodeId: string; label: string; status: 'running' | 'success' | 'failed' }
  | { id: string; type: 'error'; message: string }

interface ChatMessage {
  id: string
  requestId: string
  conversationId: string
  role: 'user' | 'assistant'
  status: MessageStatus
  parts: MessagePart[]
  lastSequence: number
}

type StreamDomainEvent =
  | { type: 'text-delta'; requestId: string; messageId: string; sequence: number; text: string }
  | { type: 'citation'; requestId: string; messageId: string; sequence: number; part: Extract<MessagePart, { type: 'citation' }> }
  | { type: 'workflow-node'; requestId: string; messageId: string; sequence: number; part: Extract<MessagePart, { type: 'workflow' }> }
  | { type: 'done'; requestId: string; messageId: string; sequence: number }
  | { type: 'failed'; requestId: string; messageId: string; sequence: number; message: string }
~~~

稳定标识的作用不同：conversationId 隔离会话，requestId 隔离同一会话的生成尝试，messageId 定位消息，part id 定位局部内容。只使用“当前会话最后一条消息”无法可靠处理切换、重新生成和晚到事件。

## Vue 2 可用的请求注册表

~~~ts
interface ActiveRequest {
  conversationId: string
  messageId: string
  controller: AbortController
}

const activeRequests = new Map<string, ActiveRequest>()

export function registerRequest(
  requestId: string,
  request: ActiveRequest
): void {
  activeRequests.get(requestId)?.controller.abort()
  activeRequests.set(requestId, request)
}

export function isActiveEvent(
  event: Pick<StreamDomainEvent, 'requestId' | 'messageId'>,
  conversationId: string
): boolean {
  const active = activeRequests.get(event.requestId)
  return Boolean(
    active &&
    active.conversationId === conversationId &&
    active.messageId === event.messageId
  )
}

export function stopRequest(requestId: string): void {
  const active = activeRequests.get(requestId)
  if (!active) return
  active.controller.abort()
  activeRequests.delete(requestId)
}
~~~

在真实系统中注册表还应有结束清理、超时和路由离开策略。不要用一个全局 controller 管理所有流，否则停止一个任务会误伤其他会话。

## Vue 2 响应式更新

~~~ts
interface ChatState {
  messages: ChatMessage[]
}

function replaceMessage(
  state: ChatState,
  next: ChatMessage,
  set: (target: ChatMessage[], index: number, value: ChatMessage) => void
): void {
  const index = state.messages.findIndex((item) => item.id === next.id)
  if (index === -1) {
    state.messages.push(next)
    return
  }
  set(state.messages, index, next)
}
~~~

`set` 可以由调用处传入 `Vue.set` 或 `this.$set`。先构造新消息再替换，能让更新路径清晰。若每个 delta 都复制整条会话，仍会有性能问题，因此文本需要批处理。

## 文本增量批处理

~~~ts
interface TextBuffer {
  text: string
  frameId: number | null
}

export function createTextBatcher(
  flush: (messageId: string, text: string) => void
): (messageId: string, delta: string) => void {
  const buffers = new Map<string, TextBuffer>()

  return (messageId, delta) => {
    const buffer = buffers.get(messageId) ?? { text: '', frameId: null }
    buffer.text += delta
    buffers.set(messageId, buffer)

    if (buffer.frameId !== null) return
    buffer.frameId = requestAnimationFrame(() => {
      const current = buffers.get(messageId)
      if (!current) return
      buffers.delete(messageId)
      flush(messageId, current.text)
    })
  }
}
~~~

批处理降低 Vue watcher、虚拟 DOM diff 和 Markdown 解析频率。它不是越慢越好：刷新间隔需要兼顾打字感和主线程负载，并用真实 Profile 验证。

## 停止、完成和异常的区别

| 终止方式 | UI 状态 | 是否重试 | 处理重点 |
| --- | --- | --- | --- |
| 用户停止 | stopped | 默认不自动重试 | 保留已生成内容，忽略旧事件 |
| 正常完成事件 | completed | 不重试 | 保存会话和引用 |
| 网络异常/5xx | failed | 可按上限重试 | 保留 requestId 与错误类型 |
| 协议解析失败 | failed | 谨慎重试 | 记录脱敏事件摘要 |
| EOF 但无 done | failed/unknown | 查询最终状态 | 不能直接标记完成 |
| 401/403 | failed | 先处理身份 | 不无限重连 |

`fetchEventSource` 的 `onerror` 是否重试取决于回调行为和库版本配置。面试时不要笼统说“抛异常就自动重连”或“abort 会让后端任务一定停止”，应说明实际回调策略和服务端语义。

## 切换会话如何防串流

1. 请求创建时冻结 conversationId、requestId 和 messageId；
2. 切换会话时根据产品语义取消旧流或允许后台继续；
3. 事件进入状态前核对三个标识；
4. 状态按会话分区，不能让回调读取“当前最后一条消息”；
5. abort 后仍拒绝 inactive request 的排队回调；
6. 同一消息重试要创建新的 requestId，并区分覆盖与新版本。

## Markdown 与异构内容

生成中的 Markdown 可能有未闭合代码块、表格和 Mermaid。推荐做法是：文本按批次渲染，复杂块在闭合或 done 后初始化；原始 HTML 默认关闭，链接协议和外部资源受控；图表和地图组件只消费结构化数据，并在更新和销毁时释放实例。

不要让模型通过 Markdown 字符串直接触发前端高风险操作。工具调用、地图定位和业务按钮应使用结构化 part，并经过权限校验与用户确认。

## 测试方案

### 协议适配测试

- 正常文本、工作流、引用和完成事件；
- 非法 JSON、未知事件、缺少关键 ID；
- 重复 sequence、乱序和终态后的晚到事件；
- EOF 无完成、网络中断和服务端错误。

### Vue 状态测试

- `$set` 替换后视图能更新；
- 两个会话并行时消息不串；
- 停止后 delta 不再写入；
- 同一 part 重复到达时执行 upsert，而非重复追加；
- 高频 delta 只触发受控次数的提交。

### 生命周期测试

- 路由离开、组件销毁和重新进入；
- 重复绑定监听后能完整解除；
- Mermaid、ECharts、Mapbox 实例销毁；
- controller、timer、requestAnimationFrame 和 observer 均被清理。

## 渐进式重构顺序

1. 记录现有事件样例和页面行为，先建立回归基线；
2. 把各 API 的原始事件转换为统一领域事件；
3. 用请求注册表替代单个页面 controller；
4. 用消息 part 替代字符串和大量布尔字段；
5. 对文本更新做批处理，复杂块延迟初始化；
6. 增加 parser、reducer 和取消测试；
7. 再决定哪些模块迁移 Composition API 或 Vue 3。

## 面试官可能继续追问

1. **Vue 2 为什么需要 `$set`，哪些操作无法被旧响应式可靠侦测？**
   **参考回答：** Vue 2 初始化时转换已有属性，之后新增对象属性以及直接按数组索引赋值可能不触发预期更新。可用 `Vue.set/$set`、`splice` 或替换对象；最稳妥的是预先定义消息字段。`[官方文档]`
2. **为什么 `cloneDeep` 整个消息数组不是理想方案？**
   **参考回答：** 每个增量都深拷贝全部历史消息会让成本随消息量增长，还破坏引用稳定性并触发大范围渲染。应按 messageId 定位正在生成的消息，仅替换必要层级并批量提交。`[行业实践]`
3. **requestId、messageId 和 conversationId 为什么都需要？**
   **参考回答：** conversationId 隔离会话，messageId 定位一条消息，requestId 区分同一会话中的不同生成尝试。三者共同防止重试、并发和晚到事件写错位置。`[行业实践]`
4. **用户 abort 后为什么还要检查请求身份？**
   **参考回答：** abort 无法撤回已经排入任务队列的回调，某些服务端任务也可能继续。每次写状态前校验当前 requestId，才能挡住 abort 后晚到的旧事件。`[行业实践]`
5. **`fetchEventSource` 与原生 EventSource 有什么区别？**
   **参考回答：** 此类 fetch 封装通常支持 POST、headers、body、AbortSignal 和自定义重试；原生 EventSource 提供浏览器管理的 GET SSE 连接。具体行为要以所用库版本文档为准。`[官方文档]`
6. **工作流事件和文本 delta 如何进入同一消息模型？**
   **参考回答：** Message 保存身份与生命周期，内部用类型化 part 表示 text、workflow、reference、tool 等片段；reducer 按事件类型更新对应 part。这样统一消息顺序，同时保留不同合并语义。`[行业实践]`
7. **Markdown 为什么不能每个 token 都完整重算？**
   **参考回答：** 完整解析、高亮和 DOM diff 的成本会随累计文本增长，逐 token 执行容易形成重复工作。应缓冲增量、低频刷新，并在代码块闭合或终态后执行昂贵增强。`[行业实践]`
8. **如何区分正常完成、主动停止和异常 EOF？**
   **参考回答：** 正常完成来自显式 done，主动停止来自本地 abort 意图，未见 done 的流结束记为异常 EOF。三种终态分别决定文案、是否重试和是否保留部分结果。`[协议规范]`
9. **怎样用 mock 流稳定复现乱序与断线？**
   **参考回答：** mock server 使用固定事件脚本和虚拟时间，控制分块、延迟、重复、乱序、半个 UTF-8 字符和无 done 断线；测试断言状态迁移而不是依赖真实网络速度。`[行业实践]`
10. **老项目为何不直接重写为 Vue 3？**
    **参考回答：** 整体重写同时改变框架、业务和协议，回归面大且难以持续交付。除非旧系统无法演进且有完整测试、冻结窗口和资源保障，否则先治理边界再渐进迁移通常更稳。`[行业实践]`

## 常见错误回答

- “Vue 2 不响应就 `this.$forceUpdate()`”：掩盖状态边界，难以测试和维护。
- “每个 token 到达都深拷贝消息列表”：响应了，但把 CPU 和 GC 压力放大。
- “切会话时清空数组就不会串”：旧回调仍可能写入，历史状态也被错误丢弃。
- “abort 后所有逻辑都会立即结束”：排队回调和独立后端任务不受这个结论保证。
- “所有返回都拼进 Markdown”：工具、图表和业务动作失去结构、安全与生命周期边界。

## 回答评分

### 40 分

只知道 `fetchEventSource` 和 AbortController，无法解释消息更新过程。

### 60 分

能说出 Vue 2 的 `$set`、停止生成和基本错误处理。

### 80 分

能说明协议适配、四级稳定 ID、消息 part、批量渲染、会话隔离和组件清理。

### 90～95 分

还能讨论异常 EOF、事件幂等、库的重试语义、可控流测试、渐进式重构与服务端取消边界。

## 面试官视角

高质量回答不会把 `$set` 当作核心亮点，而会把它放在完整数据流里。能准确说出“网络层取消、领域层拒绝旧事件、视图层进入 stopped、服务端任务取消”四个层次，说明候选人理解的不是打字机效果，而是可靠的流式产品。

## 知识来源与可信度

- `[源码结论]`：仓库中多个 POST 流使用 `@microsoft/fetch-event-source`、AbortController 和 Vue 2 `$set`，事件结构存在差异。
- `[项目经验]`：聊天展示、公文和知识库相关流式交互属于已确认参与范围。
- `[官方文档]`：AbortController、Vue 2 响应式限制与浏览器调度 API 的行为应以对应版本文档为准。
- `[行业实践]`：领域事件、请求注册表、消息 part 和批处理是常见治理方式。
- `[合理推断]`：本文重构顺序是基于源码现状的建议，不表示项目已全部落地。

## 本题复习清单

- [ ] 能从原始事件讲到最终组件渲染。
- [ ] 能解释 Vue 2 `$set` 的作用与局限。
- [ ] 能区分停止、完成、失败和异常 EOF。
- [ ] 能说明四种稳定 ID 各自解决什么问题。
- [ ] 能写出请求注册、旧事件拒绝和清理的核心逻辑。
- [ ] 能给出至少五个流式 UI 测试场景。
- [ ] 能清楚区分已实现事实与演进建议。
