# 可配置工作台：布局模型、拖拽持久化与性能

> 难度：★★★★☆　重要程度：★★★★★　建议回答时间：2～3 分钟

## 面试场景与考察意图

面试官常问“拖拽工作台怎么做”，实际考察数据模型、第三方库选型、事件频率、持久化、异常恢复和组件生命周期，而不是某个 API 的记忆。

## 30 秒回答

> 我参与维护过 Vue 3 工作台的可配置能力。二维自由布局使用 Grid Layout 表达 `x、y、w、h`，线性排序场景使用 SortableJS 或 vuedraggable。拖动过程中只更新视觉状态，结束后再更新领域数据并持久化，避免高频请求。配置只保存稳定组件 ID、位置尺寸和受控参数，渲染由组件注册表完成。还要处理保存失败、权限变化、旧配置迁移，以及图表在缩放和隐藏容器中的生命周期。

## 2 分钟标准回答

`[源码结论]` 项目同时存在网格布局、SortableJS 和 vuedraggable：网格组件接收列数、行高、边距、碰撞、拖动与缩放参数，并在移动或缩放结束后发出更新；线性列表则在排序结束后调整数组并调用持久化接口。这说明两类工具解决的问题不同。

我会把实现拆成三层。第一层是布局领域模型，用稳定 ID 描述组件、坐标、尺寸、约束和版本；第二层是交互适配层，把第三方库事件转为 `moveItem`、`resizeItem`、`reorderItems` 等领域操作；第三层是持久化层，只在提交时保存最小必要字段，并处理失败、重试和冲突。业务组件不直接依赖拖拽库，这样更容易测试和替换。

性能上，`pointermove` 可能一帧触发多次，不能在每次事件里深拷贝整个布局、请求接口或重建所有组件。视觉位移尽量交给 CSS transform；计算按动画帧合并；昂贵持久化放在 `dragend/resizestop`。优化是否有效必须用 Performance、组件更新次数和真实布局规模验证，不能编造提升比例。

## 项目表达边界

- 推荐：“参与维护 Grid Layout、SortableJS 相关的工作台配置和联调，能解释布局模型与性能边界。”
- 推荐：“负责的业务组件包括我的应用/待办和工作任务日历，并处理它们在工作台容器中的展示。”
- 避免：“独立实现整套拖拽引擎和碰撞算法。”

## Grid Layout 与 SortableJS 怎么选

| 维度 | Grid Layout | SortableJS / vuedraggable |
| --- | --- | --- |
| 数据 | `x、y、w、h` 二维坐标 | 一维数组顺序 |
| 能力 | 拖动、缩放、碰撞、栅格约束 | 列表或分组排序 |
| 复杂度 | 较高，需要布局合法性 | 较低，关注新旧索引 |
| 适用 | 自由工作台、仪表盘 | 标签、抽屉卡片、菜单 |

把列表排序强行建模成二维网格会增加配置复杂度；反之，仅靠数组顺序无法表达自由尺寸和位置。

## 布局状态流

~~~mermaid
stateDiagram-v2
  [*] --> Loading
  Loading --> Ready: 配置合法
  Loading --> Fallback: 配置缺失或不可迁移
  Ready --> Interacting: 开始拖动或缩放
  Interacting --> Ready: 取消
  Interacting --> Dirty: 交互结束并更新模型
  Dirty --> Saving: 提交配置
  Saving --> Ready: 保存成功
  Saving --> Dirty: 可重试失败
  Saving --> Conflict: 版本冲突
  Conflict --> Ready: 重新加载或合并
  Fallback --> Ready: 使用默认布局
~~~

## 实现流程

1. 拉取配置、权限和可用组件清单；
2. 校验版本、稳定 ID、尺寸与坐标，过滤不可用组件；
3. 通过注册表渲染受控组件；
4. 交互期间合并高频位置更新，不请求持久化接口；
5. 结束时生成新布局，校验后进入脏状态；
6. 保存最小配置，成功后更新基准版本；
7. 失败时保留待重试状态，冲突时重新加载或合并。

## 类型明确的布局更新示例

```ts
interface GridItem {
  id: string
  x: number
  y: number
  width: number
  height: number
}

interface MoveTarget {
  x: number
  y: number
}

export function moveGridItem(
  layout: readonly GridItem[],
  id: string,
  target: MoveTarget,
): GridItem[] {
  if (target.x < 0 || target.y < 0) return [...layout]

  return layout.map((item) =>
    item.id === id ? { ...item, x: target.x, y: target.y } : item,
  )
}
```

## 合并高频更新与清理

```ts
type FrameTask = () => void

export function createFrameScheduler() {
  let frameId: number | null = null
  let latestTask: FrameTask | null = null

  const schedule = (task: FrameTask) => {
    latestTask = task
    if (frameId !== null) return

    frameId = requestAnimationFrame(() => {
      frameId = null
      const current = latestTask
      latestTask = null
      current?.()
    })
  }

  const dispose = () => {
    if (frameId !== null) cancelAnimationFrame(frameId)
    frameId = null
    latestTask = null
  }

  return { schedule, dispose }
}
```

这两个示例均是 `[行业实践]`，强调纯函数、帧合并和清理，不表示原项目逐字采用。

## 持久化策略对比

### 每次移动都保存

实时性强，但产生大量请求、乱序覆盖和卡顿风险，通常不适合连续拖动。

### 结束后立即保存

实现简单、反馈及时，是常用方案；需要展示保存状态并处理失败。

### 本地脏状态 + 批量保存

适合多次编辑和“保存/取消”模式，能减少请求，但要防止离开页面丢失修改。

`[行业实践]` 选择取决于产品交互；不能脱离是否有编辑模式、冲突概率和接口幂等性给出唯一答案。

## 性能诊断顺序

1. 用 Performance 录制拖动，区分脚本、样式计算、布局和绘制；
2. 检查拖动时是否重建数组、深拷贝大对象或触发网络请求；
3. 检查 `key` 是否稳定，业务组件是否被反复卸载；
4. 将仅影响视觉的位置交给 transform，将领域提交延后到结束事件；
5. 对图表、地图等重组件做可见性和尺寸管理；
6. 用同一数据规模复测，而不是凭手感宣布优化成功。

## 边界情况

- 拖出容器、组件碰撞、最小/最大尺寸和跨分组移动；
- 删除组件后旧事件仍到达，必须按稳定 ID 校验；
- 保存请求乱序，旧响应不能覆盖新版本；
- 接口失败或离线时，应保留明确的未同步状态；
- 权限收回后不能再保存被禁止的组件；
- 配置升级后字段缺失，应迁移或回退默认布局；
- 卸载时销毁 Sortable 实例、监听器、动画帧和定时器；
- ECharts 组件尺寸改变后调用 `resize`，卸载时调用 `dispose`。

## 面试官可能继续追问

1. `key` 不稳定为什么会让拖拽状态错乱？
2. 为什么高频事件适合 `requestAnimationFrame` 而持久化常用结束事件？
3. 如何防止两次保存请求乱序覆盖？
4. 服务端为什么还要校验布局？
5. 组件注册表和动态 `import()` 分别解决什么问题？
6. 如何验证性能优化有效？

## 常见错误回答

- “拖动时实时调用接口，数据最准确”：忽略频率、乱序和失败。
- “加防抖就能解决所有性能问题”：没有定位脚本、布局或绘制瓶颈。
- “用数组下标做 key”：排序后会复用错误组件状态。
- “库会自动清理”：忽略第三方实例和业务监听的生命周期。

## 回答评分

- **40 分：** 只会说使用了拖拽库。
- **60 分：** 能说明二维布局、列表排序和结束后保存。
- **80 分：** 能讨论领域模型、帧合并、稳定 key、失败恢复和实例清理。
- **90～95 分：** 能结合测量结果设计版本冲突、迁移、测试与可观测性方案。

## 面试官视角

高分候选人不会把第三方库当成方案本身。他会先说数据模型与交互语义，再解释库只是适配层，并主动补上持久化失败、权限变化和生命周期问题。

## 知识来源与可信度

- `[源码结论]`：项目依赖与组件可验证 Grid Layout、SortableJS、vuedraggable，以及移动、缩放、排序结束和持久化相关实现。
- `[项目经验]`：个人以参与维护拖拽公共能力、负责相关业务组件的口径表达。
- `[行业实践]`：帧合并、稳定 key、受控注册表、结束后持久化和实例清理是常见方案。
- `[合理推断]`：布局版本、冲突检测和离线重试是演进建议，需结合项目现状决定。

## 本题复习清单

- [ ] 能比较 Grid Layout 与 SortableJS。
- [ ] 能画出加载、编辑、保存、失败和冲突状态。
- [ ] 能解释为什么 DOM 不是持久化模型。
- [ ] 能给出可测量的性能排查顺序。
- [ ] 能准确表达个人参与边界。
