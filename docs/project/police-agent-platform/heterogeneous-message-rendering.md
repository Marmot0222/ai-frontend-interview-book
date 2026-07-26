# AI 异构消息渲染如何治理

> 难度：★★★★★
>
> 重要程度：★★★★★
>
> 建议回答时间：2～3 分钟

## 面试场景与考察意图

当 AI 返回的不只是文本，而是引用、工作流、图表、地图、视频、文件和业务卡片时，面试官会追问：组件如何选择、协议如何演进、Markdown 是否安全、ECharts/Mapbox 如何销毁、流式半成品如何处理。核心考察是“把不确定输出变成受控 UI”的能力。

## 30 秒回答

> 我会把消息建模为稳定 message 加一组判别联合 parts，网络事件先经过 schema 校验和白名单映射，再由受控 Registry 选择组件；服务端只能返回类型标识，不能返回任意组件路径。文本按批次渲染 Markdown，Mermaid 等复杂块在闭合或完成后初始化；ECharts、Mapbox、视频等命令式实例在更新、隐藏和卸载时统一 resize、解绑和 dispose。未知类型显示降级卡，不让整条消息崩溃。

## 2 分钟标准回答

异构消息的第一原则是协议与组件解耦。后端或模型返回 `type: chart`、`type: citation` 这类领域标识，前端在静态 Registry 中把它映射到允许的组件；不能让外部字符串直接拼 import 路径。每个 part 有稳定 ID、版本、状态和 payload，状态层按 messageId、partId 和 sequence 幂等 upsert。

第二是区分声明式与命令式内容。文本、引用卡片可以由 Vue 数据驱动；ECharts、Mapbox、视频播放器和 Mermaid 会创建外部实例，需要明确 `init/update/resize/destroy` 生命周期。组件隐藏、容器尺寸变化、主题切换和列表复用都可能要求更新或重建；卸载必须移除 window 监听、observer、timer 和第三方实例。

第三是安全与降级。Markdown、HTML、SVG、链接、地图数据和工具结果都视为不可信。默认禁用原始 HTML或做白名单净化，限制 URL 协议；业务动作必须来自结构化 payload 并重新鉴权。schema 校验失败、组件加载失败、未知版本或 Mermaid 语法错误时显示错误卡/源码，而不是白屏。

`[源码结论]` 项目存在动态组件注册、Markdown、Mermaid、ECharts、Mapbox、视频与大量业务卡片，这证明异构渲染问题真实存在；后文统一模型属于治理建议，不表述为项目已完整重构。

## 结合真实项目怎么回答

> `[项目经验]` 在警务智能体平台中，我参与部分聊天内容展示和公文场景，可以说明流式文本、引用与业务结果如何进入页面。平台整体还包含图表、地图和其他异构组件，但应使用“平台能力”或“参与联调”口径，不把所有组件都说成个人完成。

## 从动态组件到受控 Registry

~~~mermaid
flowchart LR
  S["服务端事件"] --> V["schema 与版本校验"]
  V --> N["归一化 MessagePart"]
  N --> R["受控 Widget Registry"]
  R --> T["文本与引用"]
  R --> C["图表与关系图"]
  R --> M["地图与轨迹"]
  R --> F["文件、视频与业务卡片"]
  V --> E["未知/非法消息降级卡"]
~~~

Registry 是代码内受控映射。服务端可以选择已注册的 type，但不能选择任意本地文件，更不能下发 Vue 模板或脚本。

## 消息模型

~~~ts
type PartStatus = 'pending' | 'streaming' | 'ready' | 'failed'

interface PartBase {
  id: string
  version: 1
  status: PartStatus
  sequence: number
}

type MessagePart =
  | (PartBase & { type: 'text'; payload: { markdown: string } })
  | (PartBase & { type: 'citation'; payload: { documentId: string; title: string; page?: number } })
  | (PartBase & { type: 'chart'; payload: ChartPayload })
  | (PartBase & { type: 'map'; payload: MapPayload })
  | (PartBase & { type: 'file'; payload: { fileId: string; label: string; mediaType: string } })
  | (PartBase & { type: 'error'; payload: { code: string; message: string } })

interface ChartPayload {
  kind: 'bar' | 'line' | 'pie' | 'graph'
  title?: string
  dimensions: string[]
  rows: Array<Record<string, string | number | null>>
}

interface MapPayload {
  kind: 'points' | 'line' | 'polygon'
  coordinateSystem: 'WGS84' | 'GCJ02'
  features: Array<{
    id: string
    coordinates: number[] | number[][]
    label?: string
  }>
}
~~~

图表 payload 不直接接受任意 ECharts option，地图 payload 也不直接接受表达式或 HTML。使用受限领域模型能控制安全、主题、无障碍和版本兼容，再由组件转换为第三方库配置。

## Registry 实现

~~~ts
type PartType = MessagePart['type']

interface WidgetDefinition {
  load: () => Promise<{ default: unknown }>
  minVersion: number
  hasSideEffect: boolean
}

const widgetRegistry: Record<PartType, WidgetDefinition> = {
  text: { load: () => import('./widgets/TextPart.vue'), minVersion: 1, hasSideEffect: false },
  citation: { load: () => import('./widgets/CitationPart.vue'), minVersion: 1, hasSideEffect: false },
  chart: { load: () => import('./widgets/ChartPart.vue'), minVersion: 1, hasSideEffect: false },
  map: { load: () => import('./widgets/MapPart.vue'), minVersion: 1, hasSideEffect: false },
  file: { load: () => import('./widgets/FilePart.vue'), minVersion: 1, hasSideEffect: false },
  error: { load: () => import('./widgets/ErrorPart.vue'), minVersion: 1, hasSideEffect: false }
}

export function getWidget(part: MessagePart): WidgetDefinition | null {
  const widget = widgetRegistry[part.type]
  if (!widget || part.version < widget.minVersion) return null
  return widget
}
~~~

示例用 `unknown` 表达异步 Vue 组件模块，避免伪造项目不存在的统一类型包。真实代码可根据 Vue 2 的 AsyncComponent 类型或项目声明收紧类型。

## 事件如何幂等合并

~~~ts
interface MessageState {
  id: string
  parts: MessagePart[]
}

function upsertPart(state: MessageState, next: MessagePart): MessageState {
  const index = state.parts.findIndex((part) => part.id === next.id)
  if (index === -1) {
    return { ...state, parts: [...state.parts, next] }
  }

  const current = state.parts[index]
  if (next.sequence <= current.sequence) return state

  const parts = state.parts.slice()
  parts[index] = next
  return { ...state, parts }
}
~~~

若协议返回 delta，需要先由类型对应的 reducer 合并 payload，再调用 upsert。不能对所有 part 使用字符串拼接；artifact、工具结果和图表快照有不同合并语义。

## Markdown 与 Mermaid

### Markdown

- 流式文本按动画帧或短间隔批量提交；
- 原始 HTML 默认禁用，确需使用时做白名单净化；
- 链接只允许明确协议，外链增加安全属性；
- 图片、附件和下载地址通过受控代理或短期 URL；
- 代码高亮、复制按钮和插件不能执行文本中的脚本。

### Mermaid

生成中代码围栏可能未闭合。推荐先识别完整 Mermaid block，生成稳定渲染 ID，在内容稳定或消息完成后调用 render；语法错误时保留源码和错误摘要。重新渲染前清理旧 SVG、监听和 tooltip，安全配置不能使用无约束模式。

## ECharts 生命周期

~~~ts
interface DisposableChart {
  setOption(option: unknown, options?: { notMerge?: boolean }): void
  resize(): void
  dispose(): void
}

export function createChartLifecycle(
  init: () => DisposableChart,
  observe: (onResize: () => void) => () => void
): {
  mount: () => DisposableChart
  unmount: () => void
} {
  let chart: DisposableChart | null = null
  let stopObserving: (() => void) | null = null

  return {
    mount() {
      chart = init()
      stopObserving = observe(() => chart?.resize())
      return chart
    },
    unmount() {
      stopObserving?.()
      stopObserving = null
      chart?.dispose()
      chart = null
    }
  }
}
~~~

源码中可以观察到图表初始化和 window resize 监听，也能发现某些组件缺少对应清理的风险点。文章只将其作为代码审查结论，不声称已经造成线上事故。

## Mapbox 与视频生命周期

### Mapbox

- 容器可见且有尺寸后初始化；
- 数据变化时更新 source/layer，不默认重建 map；
- 主题、样式加载和坐标系变化分开处理；
- popup 内容按不可信输入净化；
- 卸载时 remove map、监听、draw control 和 observer；
- 多消息同时出现地图时限制实例数量并按可见性延迟加载。

### 视频

- 用户交互后再处理自动播放；
- 切换源时销毁旧播放器和媒体连接；
- 页面隐藏、列表回收和弹窗关闭时暂停；
- 鉴权地址使用短期访问方式；
- 错误区分格式不支持、网络、鉴权和解码；
- 多路视频避免同时初始化全部解码器。

## 动作型卡片的安全边界

展示型组件读取数据；动作型组件会提交、删除、跳转或调用工具，必须额外治理：

1. Registry 标记是否包含副作用；
2. payload 只描述动作意图和资源 ID，不携带可执行代码；
3. 点击时查询当前权限和资源状态；
4. 高风险动作二次确认；
5. 请求使用幂等键，避免流事件重复触发；
6. 结果写入新的状态事件，而不是直接信任模型文案。

模型输出的“已执行成功”不等于真实接口成功，UI 应以受信系统返回为准。

## 未知类型与版本升级

遇到未知 type 或更高版本时：

- 不动态下载未审核组件；
- 展示“当前客户端暂不支持此消息”；
- 保留 type、version、messageId 和脱敏摘要用于排查；
- 允许安全文本 fallback 时再展示；
- 支持灰度映射，同一类型的新旧 renderer 可按协议版本选择；
- 统计 unknown 类型比例，作为前后端版本协调依据。

## 性能治理

- 文本增量批处理，复杂 part 独立更新；
- Registry 使用异步组件和明确 chunk 分组；
- 长消息列表虚拟化，但保留复制、选区和锚点体验；
- 隐藏的图表/地图延迟初始化；
- finished part 可冻结，避免后续 token 导致整条消息重算；
- ResizeObserver、滚动监听和窗口监听统一节流与清理；
- 用 Performance、Vue Devtools 和内存快照定位，不用“感觉更快”作为结论。

## 测试方案

### Registry 与 schema

- 所有允许 type 都有组件；
- 未知 type、未知 version 和非法 payload 正确降级；
- 服务端字符串不能加载任意路径；
- 动作型组件必须声明权限与确认策略。

### 流式与渲染

- 文本、引用、图表事件乱序和重复；
- Mermaid 未闭合、语法错误和重复更新；
- 图表容器初始隐藏、主题切换和尺寸变化；
- 地图多实例、切页和销毁；
- 组件异步加载失败后不影响其他 parts。

### 安全

- Markdown HTML、危险 URL、SVG 事件属性和恶意图片；
- 地图 popup、图表 tooltip 和搜索高亮中的 HTML；
- 动作卡事件重复、过期确认和越权；
- 文件/视频地址过期与权限撤销。

## 方案对比

| 方案 | 优点 | 风险 | 适用范围 |
| --- | --- | --- | --- |
| 所有内容转 Markdown | 快速、组件少 | 结构丢失、安全和动作边界弱 | 纯文本原型 |
| `type -> component` 动态映射 | 易扩展 | 无 schema 时容易失控 | 受控类型较少的项目 |
| MessagePart + Registry + schema | 类型、版本、降级清晰 | 初期设计成本较高 | 多智能体、多形态平台 |
| 服务端下发模板/代码 | 灵活 | 远程代码、安全与升级风险高 | 通常不应采用 |

## 面试官可能继续追问

1. **为什么不能让后端返回 Vue 组件路径？**
   **参考回答：** 任意组件路径会把构建细节和可执行能力交给不可信输入，产生越权和供应链风险，也无法保证组件契约。前端应维护白名单 Widget Registry，由协议 type 映射到已注册组件。`[行业实践]`
2. **Message 和 MessagePart 为什么要分开？**
   **参考回答：** Message 管身份、角色、请求和生命周期，一条消息内部可能同时包含文本、引用、图表和工具结果；MessagePart 管具体内容类型与合并方式。分开后可局部更新和渲染，避免巨型联合对象。`[行业实践]`
3. **delta、snapshot 和 artifact 的合并语义有何不同？**
   **参考回答：** delta 追加增量，snapshot 覆盖当前状态，artifact 是具有稳定身份和版本的独立产物，通常按 ID 新增或更新。混用会造成重复文本或覆盖结果，协议必须显式标记。`[协议规范]`
4. **Mermaid 代码块未闭合时如何处理？**
   **参考回答：** 流式阶段保留源码或稳定占位，不尝试反复渲染不完整语法；围栏闭合后再校验并渲染，失败则显示可复制源码和错误提示。`[行业实践]`
5. **ECharts 为什么不能每次 resize 都重新 init？**
   **参考回答：** 重复 `init` 会创建新实例、监听和资源，旧实例若未 dispose 会泄漏。容器尺寸变化应复用实例调用 `resize`，仅在容器或配置边界真正重建时销毁后初始化。`[官方文档]`
6. **Mapbox 多实例如何控制资源？**
   **参考回答：** 限制同时可见地图数量，按可见性延迟创建，复用数据与样式资源，并在卸载时调用 `remove` 清理 Worker、WebGL 上下文和监听。超出设备能力时用静态预览降级。`[行业实践]`
7. **`v-html` 有哪些风险，图标 SVG 是否例外？**
   **参考回答：** `v-html` 会绕过模板转义，可能注入脚本、事件属性、危险 URL 和恶意 SVG。SVG 不是天然安全，仍需可信资源白名单或严格净化，用户内容不得直接注入。`[官方文档]`
8. **动作型卡片如何避免重复执行？**
   **参考回答：** 前端提交后按 actionId 进入 pending 并禁用重复操作，服务端使用幂等键、权限和状态前置条件保证只执行一次。刷新后以服务端任务状态恢复，不能只依赖按钮禁用。`[行业实践]`
9. **未知协议版本怎样灰度？**
   **参考回答：** 消息携带 schemaVersion，前端按支持范围选择 renderer；未知版本降级为安全摘要或原始文本并上报，不让整条会话崩溃。新组件可按用户或会话灰度注册。`[行业实践]`
10. **虚拟列表如何兼容引用锚点和文本选择？**
    **参考回答：** 引用定位用稳定消息/片段 ID，跳转前让虚拟列表先滚动并挂载目标；用户正在选择文本时暂停会破坏 DOM 的回收。动态高度还需测量缓存和锚点补偿。`[行业实践]`

## 常见错误回答

- “后端返回组件名，前端 `<component :is>` 就行”：缺少白名单、schema、版本和降级。
- “所有内容转 Markdown 最通用”：图表、动作和工具结果失去结构化边界。
- “Vue 会自动销毁 ECharts”：第三方实例和全局监听需要显式清理。
- “`v-html` 只展示图标没有风险”：来源和净化策略仍需明确。
- “组件报错就让整条消息重试”：应隔离 part 错误，避免重复高风险任务。

## 回答评分

### 40 分

只知道动态组件和 Markdown。

### 60 分

能说明类型映射、异步组件和基本生命周期。

### 80 分

能设计 MessagePart、Registry、schema、幂等合并、复杂实例清理与安全降级。

### 90～95 分

还能讨论动作卡授权、协议灰度、部分错误隔离、可观测性、虚拟化与可控测试。

## 面试官视角

真正做过异构 AI UI 的候选人，通常会主动提到未闭合内容、未知类型、命令式实例销毁和动作副作用，而不只是展示一张“组件映射表”。能说明为什么受限 payload 比直接下发第三方 option 更稳健，体现了平台治理思维。

## 知识来源与可信度

- `[源码结论]`：项目存在动态组件注册、Markdown、Mermaid、ECharts、Mapbox、视频和多种业务卡片；部分组件可观察到监听与实例清理风险。
- `[项目经验]`：部分聊天展示和公文场景属于已确认参与范围，平台其他异构能力使用“平台存在/参与联调”口径。
- `[官方文档]`：具体第三方实例的更新与销毁 API 以项目锁定版本文档为准。
- `[行业实践]`：判别联合、Registry、schema、稳定 ID、错误隔离和白名单安全策略是常见治理方式。
- `[合理推断]`：统一 MessagePart 模型是演进建议，不表述为项目已完整采用。

## 本题复习清单

- [ ] 能画出事件到组件的完整链路。
- [ ] 能解释为什么 Registry 必须受控。
- [ ] 能设计至少五类 MessagePart。
- [ ] 能说明 Markdown、Mermaid、ECharts、Mapbox 的不同生命周期。
- [ ] 能处理未知类型、组件加载失败和协议升级。
- [ ] 能区分展示型组件与动作型组件的安全要求。
