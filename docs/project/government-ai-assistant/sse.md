# 为什么 AI 对话通常使用 SSE

> 难度：★★★★★  
> 重要程度：★★★★★  
> 建议回答时间：2～3 分钟

## 面试场景与考察意图

面试官通常不是只问“什么是 SSE”，而是在验证候选人是否真正处理过长连接、增量解析、取消、重复消费、代理缓冲和多会话竞态。只说“它能流式输出”不足以证明项目经验。

## 30 秒回答

> 服务器发送事件（Server-Sent Events，SSE）适合客户端发起请求、服务端持续单向返回事件的场景，AI 问答正好符合这个通信方向。它复用 HTTP，接入网关和鉴权通常比 WebSocket 简单。原生 EventSource 主要面向 GET，项目需要 POST 问题、上下文和鉴权信息，因此更常用 fetch 加 ReadableStream，自己解析 SSE 事件，并通过 AbortController 停止生成。真正的工程难点是增量 UTF-8 解码、事件状态机、多会话隔离、代理缓冲、重连幂等和 Markdown 降频渲染。

## 2 分钟标准回答

普通 HTTP 常等完整响应后再消费；流式 HTTP 可以在响应体尚未结束时持续读取字节。SSE 是建立在 HTTP 流之上的文本事件格式，使用 text/event-stream，每个事件可包含 event、id、retry 和多行 data，以空行结束。

AI 问答一般是一次用户请求对应一条持续的服务端输出，所以单向流比全双工 WebSocket 更贴合。轮询会产生额外请求和延迟；WebSocket 适合高频双向通信，但需要额外的连接、心跳、鉴权和网关治理。

浏览器 EventSource 帮我们完成 SSE 解析、重连和 Last-Event-ID，但标准接口只接受 URL，通常使用 GET，无法直接提交 JSON body，也不方便使用 AbortSignal。AI 请求往往包含问题、会话、模型和文件，因此项目常用 fetch POST，再从 response.body 读取 ReadableStream。这样灵活，但事件切分、重连、Last-Event-ID 和错误处理需要自己实现。

前端不能把每个 token 直接当一次完整渲染。应先将字节流按 UTF-8 增量解码，按空行切事件，再把 retrieval、delta、citation、done、error 等事件送入状态机；文本可在一帧或几十毫秒内批量提交，停止、切页和切会话时 abort，并用 requestId、messageId、sequence 去重和隔离。

## 结合真实项目怎么回答

> 在政务 AI 超级助理中，我实现的是流式检索和生成相关的前端交互，不把后端检索算法说成自己的工作。前端根据事件类型区分知识本体、知识内容、来源文件和回答增量，把检索阶段组织为可回溯证据链。每次请求绑定 requestId、会话和消息，页面切换或用户点击停止时取消；旧请求回调更新前还会校验当前请求，避免串到新会话。对话插件和个人空间复用领域事件与展示组件，而不是各写一套协议解析。

## SSE、HTTP Chunk 与普通请求

[协议规范] SSE 规定的是事件文本格式和浏览器处理语义；HTTP 分块传输或 HTTP/2 数据帧是更底层的传输方式。SSE 不等于 HTTP/1.1 的 Transfer-Encoding: chunked：HTTP/2 不使用该头，仍然可以持续传输 text/event-stream。

服务端和中间代理如果把小块缓冲到较大体积，浏览器虽然建立了连接，也可能迟迟收不到事件。因此“后端在循环中 flush”与“代理不缓冲”同样重要。

## 方案对比

| 方案 | 方向 | 优点 | 局限 | 适用场景 |
| --- | --- | --- | --- | --- |
| 普通 HTTP | 请求/单次响应 | 简单、缓存清晰 | 等完整结果，缺少过程反馈 | CRUD、短任务 |
| 轮询 | 模拟双向 | 实现直观 | 延迟与空请求开销 | 低频任务状态 |
| EventSource | 服务端到客户端 | 自动解析、重连、Last-Event-ID | 主要是 GET，header/body 受限 | 通知、公开事件流 |
| fetch 流 | 请求后持续响应 | 可 POST、自定义 header、可 abort | 解析与重连自理 | AI 问答、检索 |
| WebSocket | 全双工 | 双向、低协议开销 | 连接治理更复杂 | 协作、高频控制、实时音视频信令 |

“SSE 与普通流式 fetch”并非完全对立：fetch 是读取响应流的 API，SSE 是流内事件格式。fetch 可以承载 SSE，也可以承载 NDJSON 或自定义分隔协议。

## 事件协议建议

~~~text
id: 41
event: retrieval
data: {"requestId":"req-7","sequence":41,"stage":"source","items":[]}

id: 42
event: delta
data: {"requestId":"req-7","messageId":"msg-9","sequence":42,"text":"政策"}

id: 43
event: citation
data: {"requestId":"req-7","sequence":43,"citation":{"fileId":"f-2","page":3}}

id: 44
event: done
data: {"requestId":"req-7","messageId":"msg-9","sequence":44}

~~~

每个事件以空行结束。data 可以有多行，解析时应以换行连接。建议事件包含：

- requestId：一次生成尝试；
- messageId：最终归属的助手消息；
- sequence 或 event id：排序和幂等；
- event/type：retrieval、delta、citation、done、error、heartbeat；
- version：协议灰度和兼容；
- traceId：前后端故障串联，但不能包含敏感正文。

## 请求流程

~~~mermaid
sequenceDiagram
  participant U as 用户
  participant UI as React 前端
  participant P as API / 代理
  participant A as AI 编排服务
  U->>UI: 发送问题
  UI->>UI: 创建 requestId、messageId、AbortController
  UI->>P: POST + JSON + Accept text/event-stream
  P->>A: 转发请求并关闭响应缓冲
  A-->>UI: retrieval 事件
  UI->>UI: 更新检索阶段与证据
  A-->>UI: delta / citation 事件
  UI->>UI: 批量拼接正文并绑定引用
  alt 用户停止或页面离开
    U->>UI: 停止
    UI->>UI: controller.abort()
    UI-->>A: 连接关闭，服务端感知取消
  else 正常完成
    A-->>UI: done
    UI->>UI: 状态变为 completed
  end
~~~

## 接近可运行的 TypeScript 客户端

下面实现处理 POST、增量 UTF-8、跨 chunk 缓冲、多行 data、协议错误与取消。生产项目还应加入鉴权、schema 校验、重试策略和监控。

~~~ts
type StreamEvent =
  | { type: 'retrieval'; requestId: string; sequence: number; stage: string; items: unknown[] }
  | { type: 'delta'; requestId: string; messageId: string; sequence: number; text: string }
  | { type: 'citation'; requestId: string; sequence: number; citation: { fileId: string; page?: number } }
  | { type: 'done'; requestId: string; messageId: string; sequence: number }
  | { type: 'error'; requestId: string; sequence: number; message: string }
  | { type: 'heartbeat'; requestId: string; sequence: number }

interface AskInput {
  question: string
  conversationId: string
  requestId: string
  messageId: string
}

interface FetchStreamOptions {
  signal: AbortSignal
  onEvent: (event: StreamEvent) => void
}

function parseEventBlock(block: string): StreamEvent | null {
  let eventName = 'message'
  const dataLines: string[] = []

  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue
    const separator = line.indexOf(':')
    const field = separator === -1 ? line : line.slice(0, separator)
    let value = separator === -1 ? '' : line.slice(separator + 1)
    if (value.startsWith(' ')) value = value.slice(1)

    if (field === 'event') eventName = value
    if (field === 'data') dataLines.push(value)
  }

  if (dataLines.length === 0) return null

  let payload: unknown
  try {
    payload = JSON.parse(dataLines.join('\n'))
  } catch {
    throw new Error('流事件 data 不是合法 JSON')
  }

  if (!payload || typeof payload !== 'object') {
    throw new Error('流事件缺少对象 payload')
  }

  return { ...(payload as Omit<StreamEvent, 'type'>), type: eventName } as StreamEvent
}

export async function askByStream(
  input: AskInput,
  options: FetchStreamOptions
): Promise<void> {
  const response = await fetch('/api/ai/ask', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream'
    },
    body: JSON.stringify(input),
    signal: options.signal
  })

  if (!response.ok) {
    throw new Error('请求失败：HTTP ' + response.status)
  }
  if (!response.body) {
    throw new Error('当前环境不支持流式响应体')
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  try {
    while (true) {
      const result = await reader.read()
      if (result.done) break

      // stream: true 会保留不完整的多字节字符，等待下一个 chunk。
      buffer += decoder.decode(result.value, { stream: true })
      const blocks = buffer.split(/\r?\n\r?\n/)
      buffer = blocks.pop() ?? ''

      for (const block of blocks) {
        const event = parseEventBlock(block)
        if (event) options.onEvent(event)
      }
    }

    buffer += decoder.decode()
    if (buffer.trim()) {
      const event = parseEventBlock(buffer)
      if (event) options.onEvent(event)
    }
  } finally {
    reader.releaseLock()
  }
}
~~~

TextDecoder 的 stream: true 很关键。一个中文字符的 UTF-8 字节可能跨两个网络 chunk；每块独立 decode 可能产生替换字符。

## AbortController 与生命周期

~~~ts
const controllers = new Map<string, AbortController>()

export async function startMessage(input: AskInput): Promise<void> {
  const controller = new AbortController()
  controllers.get(input.requestId)?.abort()
  controllers.set(input.requestId, controller)

  try {
    await askByStream(input, {
      signal: controller.signal,
      onEvent(event) {
        // 旧请求即使晚到，也不能更新另一条消息。
        if (event.requestId !== input.requestId) return
        dispatch(event)
      }
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      dispatch({ type: 'stopped', requestId: input.requestId })
      return
    }
    dispatch({ type: 'transport-error', requestId: input.requestId, error })
  } finally {
    if (controllers.get(input.requestId) === controller) {
      controllers.delete(input.requestId)
    }
  }
}

export function stopMessage(requestId: string): void {
  controllers.get(requestId)?.abort()
}
~~~

React effect 的 cleanup、路由离开和会话切换都应取消相应请求。不要使用一个全局 controller 管所有会话，否则停止一条回答会误伤其他流。

## 前端状态机

~~~ts
type Status =
  | 'idle'
  | 'connecting'
  | 'retrieving'
  | 'generating'
  | 'completed'
  | 'stopped'
  | 'failed'

interface MessageState {
  requestId: string
  messageId: string
  status: Status
  text: string
  lastSequence: number
  retrieval: Record<string, unknown[]>
  citations: Array<{ fileId: string; page?: number }>
  error?: string
}

function reduceStream(state: MessageState, event: StreamEvent): MessageState {
  if (event.requestId !== state.requestId) return state
  if (event.sequence <= state.lastSequence) return state
  if (state.status === 'completed' || state.status === 'stopped') return state

  const base = { ...state, lastSequence: event.sequence }
  switch (event.type) {
    case 'retrieval':
      return {
        ...base,
        status: 'retrieving',
        retrieval: { ...state.retrieval, [event.stage]: event.items }
      }
    case 'delta':
      return { ...base, status: 'generating', text: state.text + event.text }
    case 'citation':
      return { ...base, citations: [...state.citations, event.citation] }
    case 'done':
      return { ...base, status: 'completed' }
    case 'error':
      return { ...base, status: 'failed', error: event.message }
    case 'heartbeat':
      return base
  }
}
~~~

状态机应保证终态不可倒退、重复 sequence 幂等、旧 requestId 不更新当前消息。服务端也必须对请求和恢复逻辑做幂等，前端去重不是唯一安全边界。

## Markdown 增量渲染

增量文本常出现未闭合的代码围栏、表格、链接和 Mermaid 块。如果每个 token 都完整解析 Markdown，会产生高频 CPU 与布局开销，还可能让半成品结构闪烁。

常见策略：

1. 网络层持续接收，UI 层每 16～50ms 批量提交；
2. 正在生成时允许普通 Markdown 降级，复杂 Mermaid/图表在块闭合或 done 后渲染；
3. 已完成段落可以冻结，避免整篇重复解析；
4. 超长消息采用分段和虚拟化；
5. 模型输出按不可信内容处理，禁用危险 HTML 或做白名单净化。

## 多会话并发与重复回答

消息不能只依赖“当前数组最后一项”。每条流必须绑定 conversationId、requestId 和 messageId。切换会话时可以继续后台生成或主动取消，但两种产品语义必须明确。

重复回答常见原因：

- React 18/19 开发模式 Strict Mode 暴露了 effect 中非幂等副作用；
- 发送函数既由表单 submit 又由按钮 click 触发；
- 重复注册事件监听，cleanup 使用了不同函数引用；
- 同一 ReadableStream 被两套消费逻辑处理；
- EventSource 自动重连后服务端从头发送，未使用 id 去重；
- fetch 重试复用了同一 messageId，却把快照当 delta 再拼接；
- store 订阅或页面恢复重复创建请求；
- 服务端重复发布或代理重试非幂等请求。

### 重复回答排查 Checklist

- [ ] Network 中是否真的出现两个请求？
- [ ] 每次发送是否打印唯一 requestId、messageId 和调用栈？
- [ ] 表单 submit 与按钮 click 是否同时触发？
- [ ] effect cleanup 是否移除了同一个监听函数？
- [ ] Strict Mode 下副作用是否可重复执行？
- [ ] 协议返回的是 delta 还是 full snapshot？
- [ ] 是否有 sequence/event id，前端是否幂等？
- [ ] 自动重连和手动重试是否同时开启？
- [ ] 服务端是否按 requestId 返回已有结果或拒绝重复执行？
- [ ] 完成事件是否只处理一次？

## 重连、心跳、超时与异常结束

EventSource 默认会重连，并可发送 Last-Event-ID；服务端通过 id 字段和 retry 建议恢复位置。fetch 流没有自动重连，应自行区分：

- 用户取消：不重连；
- 401/403：刷新身份或结束，不盲目重试；
- 429/5xx/网络中断：指数退避并设上限；
- 协议解析失败：记录原事件摘要，通常不重复执行高风险请求；
- 页面从后台恢复：根据产品语义拉取最终消息或从 sequence 恢复。

心跳可以使用注释行或 heartbeat 事件，避免中间设备把空闲连接关闭。客户端应同时设置“连接超时”“首事件超时”“事件空闲超时”和可选的总时长上限。连接 EOF 但没有 done 应视为异常结束，不能自动标记 completed。

## Nginx 与代理缓冲

[行业实践] SSE 路径通常需要关闭响应缓冲并延长读取超时。后端可返回 X-Accel-Buffering: no；Nginx 也可对特定 location 设置 proxy_buffering off。还要避免压缩或平台层聚合小块导致延迟。配置是否生效必须通过浏览器到生产入口的完整链路验证，而不是只在直连后端时验证。

## 错误处理与可观测性

记录 requestId、traceId、协议版本、首事件时间、首 token 时间、终止原因、最后 sequence 和解析错误。日志不记录完整问题、文件正文、token 或未脱敏工具参数。错误 UI 区分请求失败、协议失败、模型失败、用户停止和来源无权限。

## 测试思路

- 单元测试 parser：跨 chunk 中文、多行 data、CRLF、注释、尾部残留和非法 JSON；
- reducer 测试：乱序、重复、终态倒退、不同 requestId 和错误；
- Hook 测试：停止、卸载、切会话、重试和并发；
- 组件测试：Markdown 未闭合、引用晚到、空检索与错误；
- 端到端测试：使用可控 mock server 按时间发送事件，模拟缓冲、断线和恢复；
- 代理测试：从真实入口观察事件到达时间，而非只看最终内容。

## 面试官可能继续追问

1. **SSE 与 HTTP chunk 的关系是什么？**
   **参考回答：** HTTP 分块或流式响应解决字节如何逐段到达，SSE 在字节流之上规定 `event`、`data`、`id` 和空行分隔等文本事件格式。能收到 chunk 不等于已经正确解析 SSE，一个事件也可能跨多个 chunk。`[协议规范]`
2. **HTTP/2 下为什么仍可以使用 SSE？**
   **参考回答：** SSE 是应用层事件格式，不依赖 HTTP/1.1 的分块编码；HTTP/2 可在一个连接上复用多个流，所以仍能承载持续响应。需要验证的是代理缓冲、并发治理和超时，而不是把 HTTP/2 当作禁用 SSE 的理由。`[协议规范]`
3. **EventSource 为什么不适合提交复杂 POST body？**
   **参考回答：** 浏览器原生 `EventSource` 构造器以 URL 建立 GET 连接，不能像 `fetch` 那样自定义方法和 JSON body。复杂问答请求通常改用 POST `fetch` 流，并自行实现 SSE 解析、重连和取消。`[官方文档]`
4. **fetch 如何正确处理跨 chunk UTF-8 字符？**
   **参考回答：** 使用同一个 `TextDecoder` 并以 `{ stream: true }` 增量解码，让解码器保留不完整字节；结束时再调用一次 `decode()` 刷新尾部。不能对每个 chunk 新建解码器。`[官方文档]`
5. **data 有多行时如何拼接？**
   **参考回答：** 同一事件中的多个 `data:` 行按顺序取值并用换行符连接，遇到空行再派发事件。不能把每一行都当作独立 JSON，也不能简单按网络 chunk 分割。`[协议规范]`
6. **如何判断正常完成与连接意外 EOF？**
   **参考回答：** 协议应提供显式 `done/completed` 事件；只有见到它才标记成功。读取结束却未出现终态，应记录为异常 EOF，保留已生成内容并提供重试，而不是默认完成。`[行业实践]`
7. **Last-Event-ID 如何帮助恢复？**
   **参考回答：** 服务端为事件提供单调或可恢复的 ID，客户端重连时携带最后成功处理的 ID，服务端从其后续事件恢复。它只能提供恢复位置，还需要事件幂等和服务端保留策略。`[协议规范]`
8. **fetch 流如何自行实现重连和幂等？**
   **参考回答：** 仅对可恢复错误按退避策略重连，携带请求 ID 和最后事件 ID；reducer 按事件 ID 去重，并拒绝终态倒退。POST 是否可安全重放还需要服务端幂等键，不能盲目重发。`[行业实践]`
9. **Nginx 为什么会让流式响应看起来不流式？**
   **参考回答：** 代理可能缓存响应、启用压缩聚合或等待缓冲区达到阈值后才转发。应检查代理 buffering、超时、压缩和响应头，并从浏览器入口测量事件到达时间。`[行业实践]`
10. **React Strict Mode 为什么会暴露重复请求？**
    **参考回答：** React 18/19 开发模式会额外执行 effect 的设置与清理，用于暴露不对称副作用。若请求没有取消、去重或清理，就会表现为重复发送；生产环境不重复不代表代码正确。`[官方文档]`
11. **多会话同时生成时怎样隔离状态和取消？**
    **参考回答：** 以 `conversationId + requestId + messageId` 定位状态，每个活动请求持有独立 `AbortController`。事件写入前再次校验身份，停止某个会话只取消对应控制器。`[行业实践]`
12. **Markdown 代码块未闭合时如何避免抖动？**
    **参考回答：** 流式阶段先按较低频率批量刷新，对未闭合围栏使用纯文本或稳定占位；收到完整围栏或终态后再做完整高亮。不要每个 token 都重建整棵 Markdown DOM。`[行业实践]`
13. **delta 和 snapshot 协议如何区分？**
    **参考回答：** delta 表示增量追加，重复消费会重复内容；snapshot 表示截至当前的完整状态，应覆盖旧值。事件类型必须显式声明语义，客户端不能靠字符串长度猜测。`[协议规范]`
14. **如何测试“用户停止后绝不再写入消息”？**
    **参考回答：** 用可控 mock 流在 abort 后继续排队发送事件，断言消息版本和内容不再变化，同时覆盖切会话、卸载和旧请求晚到。只断言 `abort()` 被调用不足以证明状态未被污染。`[行业实践]`
15. **SSE 什么时候不如 WebSocket？**
    **参考回答：** 当业务需要高频双向消息、低开销双向控制、多人实时协作或二进制传输时，WebSocket 通常更合适。普通 AI 文本生成以服务端单向推送为主，SSE 的 HTTP 兼容性和可观测性往往更简单。`[行业实践]`

## 常见错误回答

- “SSE 就是长轮询”：两者连接和消息到达方式不同。
- “SSE 只能 GET”：原生 EventSource 接口主要是 GET；SSE 格式可由 POST 的 fetch 流承载。
- “fetch 会自动解析 SSE”：fetch 只提供字节流，事件格式需要自行解析或使用库。
- “调用 abort 就结束了”：还要处理 UI 终态、旧回调、防串会话和服务端取消。
- “WebSocket 一定性能更好”：选型取决于通信方向、基础设施、治理和业务需求。

## 回答评分

### 40 分

只知道“SSE 可以实现流式输出”，无法说明它与 HTTP 流、EventSource 的关系。

### 60 分

能说出单向推送、HTTP 长连接，并与轮询和 WebSocket做基础对比。

### 80 分

能结合项目说明 fetch POST、ReadableStream、TextDecoder、AbortController、Markdown 增量渲染和多会话隔离。

### 90～95 分

还能说明事件语法、代理缓冲、Last-Event-ID、自行重连、幂等、sequence 去重、Strict Mode 重复副作用、状态机、可观测性和可控流测试。

## 面试官视角

优秀回答不会把所有细节一次背完，而是先准确说明“EventSource API、SSE 格式、fetch 流”三个层次，再用一个真实故障证明做过工程落地。能主动区分用户取消、正常完成和异常 EOF，通常比只会展示打字机效果更有说服力。

## 知识来源与可信度

- [协议规范] SSE 事件字段、空行分隔和 Last-Event-ID 语义。
- [官方文档] Fetch、ReadableStream、TextDecoder、AbortController 的浏览器 API 行为。
- [项目经验] 政务 AI 项目的流式检索展示、取消和对话插件场景。
- [行业实践] 代理缓冲、批量渲染、状态机和可观测性方案；具体配置需结合部署环境。

## 本题复习清单

- [ ] 能区分 EventSource、SSE 格式和 fetch 流。
- [ ] 能手写跨 chunk 事件解析的核心过程。
- [ ] 能说明取消、终态、重连和幂等。
- [ ] 能列出至少五个重复回答原因。
- [ ] 能说明代理缓冲和 Markdown 降频渲染。
- [ ] 能把个人前端职责与后端检索/生成职责分开。
