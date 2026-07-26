# React 与 Next.js 项目实践：流式交互中的状态边界

> 难度：★★★★☆  
> 重要程度：★★★★☆  
> 建议回答时间：2～3 分钟

## 30 秒回答

> 项目使用 Next.js 16 App Router 和 React 19。Next.js 提供约定式路由、服务端能力、资源优化和统一的前后端边界，但图谱、流式对话和浏览器 API 都需要 Client Component。我的实践重点不是 Next.js 底层架构，而是相关业务模块：把可序列化数据与交互实例分开，用 state 表示 UI、ref 保存 Sigma 和 AbortController，用 Hook 封装流式请求，并通过请求标识、effect cleanup 和状态机处理旧闭包与并发覆盖。

## 为什么选择 Next.js

[项目经验] 该平台已经采用 Next.js。对平台型项目，它提供 App Router、Route Handler、服务端渲染能力、静态资源和构建约定。SSR 的价值需要按页面判断：公开内容、首屏和统一认证可能受益；登录后的高交互工作台未必主要依赖 SEO，但仍可使用服务端数据获取和 BFF 边界。

回答时不要把团队已确定的技术栈说成个人选型。如果没有参与初始决策，可以解释“项目为什么适合”，而不是“我为什么拍板”。

## App Router 基本理解

App Router 以目录表示路由，layout 提供嵌套布局，loading/error/not-found 表示边界状态。Server Component 是默认方向，Client Component 通过 use client 声明交互边界。

Server Component 可访问服务端资源、减少发送到浏览器的 JavaScript，并把可序列化结果传给客户端；Client Component 承担 state、effect、事件、浏览器 API 和依赖 DOM 的第三方库。Client Component 并不等于完全没有服务端预渲染，但其交互代码需要在浏览器加载和激活。

## 哪些 AI 交互必须在客户端

- 输入、停止、重新生成和文件选择；
- ReadableStream 消费与 AbortController；
- 会话中的渐进状态和滚动；
- Sigma.js、播放器、录音和浏览器存储；
- 依赖视口尺寸的响应式图谱和弹层。

鉴权密钥、内部服务地址和高权限工具调用不能因为“AI 交互在客户端”而暴露。Route Handler 或后端服务负责安全代理和最终鉴权。

## Server 与 Client 边界示例

~~~tsx
// Server Component：获取可序列化的初始摘要。
export default async function PersonalSpacePage() {
  const summary = await getPersonalSpaceSummary()
  return <PersonalSpaceClient initialSummary={summary} />
}
~~~

~~~tsx
'use client'

import { useRef, useState } from 'react'

interface Summary {
  fileCount: number
  knowledgeCount: number
}

export function PersonalSpaceClient(props: { initialSummary: Summary }) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const graphInstanceRef = useRef<unknown>(null)

  return (
    <section>
      <p>文件数：{props.initialSummary.fileCount}</p>
      <KnowledgeGraph
        instanceRef={graphInstanceRef}
        selectedNodeId={selectedNodeId}
        onSelect={setSelectedNodeId}
      />
    </section>
  )
}
~~~

## Zustand 的使用边界

适合进入全局 store 的状态：跨路由会话、用户、通知、多处消费的任务或消息索引。只属于一个图谱实例的 tooltip、相机位置和临时 hover 通常留在组件或外部实例。

selector 必须关注引用稳定性。如果每次 selector 都返回新数组或新对象，基于 useSyncExternalStore 的订阅可能不断认为快照变化。可分别订阅稳定切片，再 useMemo 合并，或使用明确的 shallow 比较。

## 自定义 Hook 应该封装什么

流式请求 Hook 可负责：

- requestId、AbortController 与生命周期；
- transport、SSE parser 和领域事件适配；
- status、error、start、stop、retry；
- 旧请求隔离与组件卸载取消；
- 可注入回调和测试依赖。

它不应直接决定页面布局，也不应同时管理所有业务插件。协议层、领域 reducer 和 UI Hook 分开，更容易在个人空间与聊天消息中复用。

~~~ts
interface StreamController<TInput, TEvent> {
  status: 'idle' | 'running' | 'stopped' | 'failed' | 'completed'
  start: (input: TInput) => Promise<void>
  stop: () => void
  lastEvent?: TEvent
  error?: Error
}
~~~

## Strict Mode 与重复副作用

在 React 18/19 开发模式 Strict Mode 中，React 会额外执行某些初始化和 effect 的 setup/cleanup，以暴露不安全副作用。它不是生产环境“随机请求两次”的理由，而是提醒 effect 必须可清理、操作尽量幂等。

发送请求最好由明确用户事件触发；如果确实由 effect 触发，cleanup 要 abort，服务端请求要有 requestId，前端 reducer 要去重。不要用一个全局布尔值简单跳过第二次，因为这会掩盖真正生命周期错误。

## effect 竞态与状态闭包

用户先选 A 再选 B，A 的慢响应不能覆盖 B。解决路径：

1. 每次 effect 创建 AbortController；
2. cleanup 取消前一次；
3. 响应更新前核对 nodeId/requestId；
4. 将 AbortError 与失败分开。

外部图实例的回调可能长期持有旧 props。可使用 ref 保存最新 selectedNodeId 和 handler，同时保持 reducer 回调身份稳定。影响 JSX 的值仍使用 state。

## 性能优化

- 用 React Profiler 确定昂贵提交，不先堆 useMemo；
- 流式 token 批量提交，避免整棵消息树每 token render；
- 大组件按领域拆分，已完成消息可 memo；
- Sigma 等重型库在客户端按需加载；
- 图谱实例变化与 React state 变化解耦；
- 大文件预览和插件面板按需加载；
- 防止 Zustand selector 制造新快照。

## 页面卸载与资源清理

cleanup 需要覆盖 fetch、事件监听、WebSocket 订阅、ResizeObserver、定时器、Sigma/图表/播放器实例。仅设置 isMounted 能阻止 setState，却不能停止网络和计算；能取消的资源优先真正取消。

## 方案对比

### Context 与 Zustand

Context 适合低频、树范围明确的依赖注入；频繁更新的大对象可能让消费者重渲染。Zustand 提供细粒度 selector，适合跨区域业务状态，但也需要治理边界和引用稳定性。

### Server Action、Route Handler 与浏览器直连

流式 AI 请求可以通过 Route Handler/BFF 统一鉴权与代理。浏览器直连第三方会暴露配置并受跨域限制。具体是否用 Server Action 要结合版本能力、流式协议和团队约定，不能写成绝对结论。

## 面试官可能继续追问

1. **Server Component 和 Client Component 的边界是什么？**
   **参考回答：** 在 Next.js App Router 语境中，Server Component 默认在服务端执行，适合数据读取和减少客户端 JavaScript；需要状态、effect、浏览器 API 或事件处理的交互边界使用 Client Component。服务端数据传给客户端时还要满足可序列化约束。`[官方文档]`
2. **`use client` 是否意味着页面不经过服务端？**
   **参考回答：** 不是。它声明客户端模块边界和需要发送到浏览器的组件依赖，Client Component 仍可能在首次请求时参与服务端预渲染。真正的边界是可用 API、序列化和水合，不是简单的“只在浏览器执行”。`[官方文档]`
3. **图谱库为什么可能需要动态导入？**
   **参考回答：** 某些图谱库依赖 `window`、Canvas 或 WebGL，无法在服务端执行，而且包体较大。动态导入可以延后加载并限制到客户端，但仍需提供加载、错误和无 WebGL 时的降级界面。`[行业实践]`
4. **Zustand selector 返回新数组会发生什么？**
   **参考回答：** selector 每次返回新引用时，默认比较可能认为结果变化，导致订阅组件额外渲染。可选择原子字段、使用稳定派生值或适当浅比较，但不能为了稳定引用返回可变旧对象。`[官方文档]`
5. **state 和 ref 如何选择？**
   **参考回答：** 影响渲染的声明式数据用 state；只需跨渲染保存、供回调读取且变化不触发 UI 的值用 ref，例如控制器和最新请求 ID。把可见状态都放 ref 会让界面不同步。`[官方文档]`
6. **Hook 怎样避免成为另一个巨型组件？**
   **参考回答：** Hook 聚焦一个领域能力，对外返回稳定命令和状态；协议解析、纯 reducer、缓存和展示继续分层。若 Hook 同时知道路由、弹窗、全部业务字段和多个组件细节，就应拆成更小的 service 与 Hook。`[行业实践]`
7. **Strict Mode 为什么会重复执行 effect？**
   **参考回答：** React 18/19 开发模式会进行额外的 setup—cleanup—setup 检查，验证副作用能否正确清理。解决方式是实现对称清理、取消和幂等，不是关闭 Strict Mode 掩盖问题。`[官方文档]`
8. **发送请求应该放事件还是 effect？**
   **参考回答：** 用户明确点击触发的请求通常放事件处理器；由组件已渲染和外部同步条件驱动的请求可以放 effect。若 effect 只是为了响应一次点击，容易因依赖和 Strict Mode 产生重复或隐式请求。`[官方文档]`
9. **A/B 快速切换时如何防止竞态？**
   **参考回答：** 每次切换取消前一个请求并生成新请求身份，响应提交前校验身份与当前选项。缓存也要按选项和用户隔离，不能让 A 的晚响应写进 B。`[行业实践]`
10. **为什么 `isMounted` 不能代替 AbortController？**
    **参考回答：** `isMounted` 只能阻止卸载后的状态写入，不能停止网络读取、解析和服务端资源消耗，也无法区分同一组件内的多个请求。AbortController 负责取消，身份校验负责拒绝晚到结果，两者作用不同。`[官方文档]`
11. **流式 Markdown 如何减少 React render？**
    **参考回答：** 将 token 先累积到缓冲区，按动画帧或固定时间批量提交；只更新正在生成的消息片段，并 memo 化稳定的历史消息。代码高亮等昂贵工作可在块闭合或完成后执行。`[行业实践]`
12. **SSR 对登录后的 AI 平台有什么实际价值？**
    **参考回答：** 对公开页，服务端渲染（Server-Side Rendering，SSR）有首屏和搜索价值；对登录后平台，它仍可减少初始壳等待、在服务端读取安全凭据并组织数据，但个性化流式交互最终依赖客户端。是否采用要看缓存、认证和部署成本。`[行业实践]`

## 常见错误回答

- 把使用 Next.js 说成自己设计了整个 SSR 架构；
- 认为所有组件都应该是 Server Component；
- 用 ref 保存所有状态来逃避 effect 依赖；
- 不分析瓶颈就给所有函数加 useCallback；
- 用关闭 Strict Mode 解决重复请求；
- 把全部页面状态放进 Zustand。

## 回答评分

- **40 分：** 只会说 Next.js 支持 SSR、Zustand 管状态。
- **60 分：** 能区分 Server/Client Component 和 state/ref。
- **80 分：** 能结合流式 Hook、竞态、cleanup、selector 和图实例说明项目实践。
- **90～95 分：** 能讨论服务端边界、幂等、可测试 Hook、渲染测量和渐进式性能策略。

## 知识来源与可信度

- [官方文档] Next.js App Router 与 React Hooks 的公开行为；版本语境为 Next.js 16、React 19。
- [项目经验] 个人空间、图谱、流式交互、Hook 和 Zustand 使用场景。
- [行业实践] 状态分层与性能建议；不是唯一架构。

## 本题复习清单

- [ ] 能区分服务端、客户端与代理层职责。
- [ ] 能讲一个 effect 竞态和一个旧闭包案例。
- [ ] 能说明 Hook 的职责边界。
- [ ] 能解释 Strict Mode，而不是关闭它。
- [ ] 不夸大自己参与 Next.js 底层架构的程度。
