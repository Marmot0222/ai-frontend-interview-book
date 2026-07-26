# 知识图谱可视化：Graphology、Sigma.js 与 ForceAtlas2

> 难度：★★★★★  
> 重要程度：★★★★☆  
> 建议回答时间：2～3 分钟

## 30 秒回答

> 项目中 Graphology 是图数据层，管理节点、边、属性和邻居查询；Sigma.js 是基于 WebGL 的渲染与交互层；ForceAtlas2 根据力导向模型计算节点坐标。三者分开后，筛选和高亮可以修改图属性，不需要重建 React 组件树。性能问题不只来自渲染，布局反复执行、实例重复创建、标签过多和主线程计算都可能卡顿。我负责相关图谱模块实现，处理过节点晃动、联动和渲染性能问题。

## 2 分钟标准回答

普通数组能保存节点和边，但邻居查询、删除节点后的关联边维护、属性更新和遍历需要重复构建索引。Graphology 提供稳定的图模型和查询 API；Sigma.js 从图模型读取显示属性，使用 WebGL 将大量节点和边批量绘制；ForceAtlas2 只负责布局，不等于渲染。

初始化时把接口 DTO 转成 Graph，处理重复 ID 和悬空边，再选择圆形初始布局并运行有限次数 ForceAtlas2。React state 保存会影响页面的选中项、错误和筛选，Graph/Sigma 实例放 ref。外部 renderer 回调通过 ref 读取最新选择，避免闭包旧值。数据变化才重建图；高亮、筛选尽量更新属性并 refresh。

大图性能要分别测数据转换、布局、GPU 绘制、标签和 React 侧边栏。主线程布局卡顿时可在 Web Worker 计算坐标；节点进一步增加时需要聚类、层级、按需加载和标签降级，而不是只换渲染库。

## 数据层与渲染层

~~~mermaid
flowchart LR
  API["图谱接口 DTO"] --> NORMALIZE["校验、去重、建立稳定 ID"]
  NORMALIZE --> GRAPH["Graphology 数据层"]
  GRAPH --> LAYOUT["ForceAtlas2 布局"]
  LAYOUT --> POS["节点 x / y"]
  GRAPH --> SIGMA["Sigma.js WebGL 渲染"]
  POS --> SIGMA
  UI["React 选中、筛选、搜索"] --> REDUCER["Node / Edge Reducer"]
  REDUCER --> SIGMA
  SIGMA --> EVENT["点击、悬停、相机事件"]
  EVENT --> UI
~~~

数据层决定“有哪些关系”，布局决定“放在哪里”，渲染层决定“怎样画和交互”。把它们混成一个组件会导致状态变化时难以判断该更新哪一层。

## Graphology 基础模型

节点由唯一 key 和属性构成；边连接 source 与 target，也有唯一 key 与属性。属性可包括业务类别、标题、文件数和显示坐标。是否有向、是否允许多重边需要在创建 Graph 时明确。

~~~ts
import Graph from 'graphology'
import circular from 'graphology-layout/circular'
import forceAtlas2 from 'graphology-layout-forceatlas2'

interface KnowledgeNode {
  id: string
  label: string
  category: 'entity' | 'concept' | 'source'
  fileCount: number
}

interface KnowledgeEdge {
  id: string
  source: string
  target: string
  relation: string
}

export function createKnowledgeGraph(
  nodes: KnowledgeNode[],
  edges: KnowledgeEdge[]
): Graph {
  const graph = new Graph({ type: 'undirected', multi: false })

  for (const node of nodes) {
    if (graph.hasNode(node.id)) continue
    graph.addNode(node.id, {
      label: node.label,
      category: node.category,
      fileCount: node.fileCount,
      size: Math.min(6 + Math.sqrt(node.fileCount) * 2, 24),
      color: colorByCategory(node.category)
    })
  }

  for (const edge of edges) {
    if (graph.hasEdge(edge.id)) continue
    if (!graph.hasNode(edge.source) || !graph.hasNode(edge.target)) continue
    graph.addEdgeWithKey(edge.id, edge.source, edge.target, {
      label: edge.relation,
      color: '#cbd5e1',
      size: 1
    })
  }

  if (graph.order > 0) {
    circular.assign(graph)
    const settings = forceAtlas2.inferSettings(graph)
    forceAtlas2.assign(graph, { iterations: 100, settings })
  }

  return graph
}

function colorByCategory(category: KnowledgeNode['category']): string {
  return {
    entity: '#2269f7',
    concept: '#ec8d56',
    source: '#745bf1'
  }[category]
}
~~~

示例使用固定次数同步布局，适合说明 API；大图生产场景不应在主线程无条件执行。

## 为什么 Sigma.js 适合大图

WebGL 能把节点和边数据批量交给 GPU，通常比为每个节点创建 SVG DOM 更适合大量图元。它并不意味着节点数量可以无限增长：标签绘制、拾取、布局、显存、数据转换和业务面板都可能成为瓶颈。

### SVG、Canvas 与 WebGL

| 技术 | 优点 | 局限 | 适合 |
| --- | --- | --- | --- |
| SVG | DOM 语义清晰、样式和事件方便 | 图元多时 DOM 压力大 | 小图、精细编辑 |
| Canvas 2D | 无大量 DOM，绘制灵活 | 命中检测和状态需自管 | 中等规模、自定义绘图 |
| WebGL | GPU 批量渲染，适合大量图元 | 调试、文字和自定义 shader 更复杂 | 大规模关系浏览 |

## ForceAtlas2 与节点晃动

ForceAtlas2 通过吸引、排斥和重力迭代布局。持续运行时节点自然会移动；如果每次状态变化又从随机坐标开始，用户会看到明显晃动。

常见修复：

1. 只在结构数据变化时运行布局；
2. 先给稳定的圆形或服务端坐标，再有限迭代；
3. 布局完成后保留坐标，筛选和选中不重跑；
4. 对增量节点局部布局或用邻居重心初始化；
5. 组件卸载时停止 worker/布局并销毁 Sigma。

## React 与外部图实例的边界

Graph 和 Sigma 是可变实例，不适合放 React state。使用 ref 保存实例，在 effect 中创建并返回 cleanup。Sigma 的 nodeReducer 等长生命周期回调可能捕获旧 props，可将 selectedNodeId、highlightedIds 和回调同步到 ref，让 reducer 身份稳定又读取最新值。

需要警惕：为了修复旧闭包而把所有值塞入 ref，会失去清晰数据流。影响 JSX 的状态仍应使用 state；ref 只用于外部实例、最新回调和不触发视图的值。

## 节点交互与邻居查询

- clickNode：保存稳定 nodeId，加载详情并高亮；
- enterNode/leaveNode：显示轻量 tooltip，不频繁 setState 大对象；
- 搜索：在数据层建立规范化标签索引；
- 高亮：使用 graph.neighbors(nodeId) 得到邻居集合；
- 文件联动：fileId 映射 nodeId 集合，改变 reducer 显示属性；
- 相机：缩放级别低时隐藏标签，避免视觉和性能噪声。

## 图数据增量更新

增量事件到来时按 ID upsert 节点和边，先节点后边；删除节点前确认关联边语义。批量更新期间暂停无意义 refresh，结束后统一刷新。接口全量快照与 delta 必须有明确 version，否则容易把旧快照覆盖新事件。

## 大图优化路线

1. 先测：拆分接口、转换、布局、渲染、交互和详情面板耗时；
2. 减少工作：稳定实例、有限布局、标签分级、避免重复 React render；
3. 移出主线程：Worker 布局和数据预处理；
4. 减少可见数据：筛选、社区聚类、按层级和视口加载；
5. 后端协作：预计算布局、聚合图、搜索索引和分页子图；
6. 产品取舍：默认展示最相关子图，而非“全量即价值”。

## 为什么不一定选择 G6 或 D3

选型应基于需求，不贬低其他库。D3 提供底层数据可视化工具，定制自由但需要构建更多图交互；G6 提供丰富的图可视化能力和布局；Sigma.js 与 Graphology 的组合适合项目已有的 WebGL 渲染和独立图模型。若需要复杂编辑器、组合节点或成熟业务组件，其他方案可能更合适。

## 图谱性能排查 Checklist

- [ ] React render 是否重复创建 Graph 或 Sigma？
- [ ] effect 依赖是否因对象引用不断变化？
- [ ] ForceAtlas2 是否持续运行或重复从随机坐标开始？
- [ ] 是否为所有节点始终绘制标签？
- [ ] nodeReducer 是否创建昂贵对象或闭包？
- [ ] 筛选是否重建全图，而非更新 hidden 属性？
- [ ] 事件监听、ResizeObserver 和 renderer 是否在卸载时清理？
- [ ] 接口是否存在重复节点、悬空边或超大属性？
- [ ] 性能瓶颈究竟在布局、渲染还是详情 React 组件？
- [ ] 是否用固定数据集和 Performance/Profile 做前后对比？

## 面试官可能继续追问

1. **Graphology 为什么比两个普通数组更适合关系查询？**
   **参考回答：** 普通数组查邻居通常要扫描边集合，而 Graphology 维护节点、边和邻接索引，可直接按节点遍历邻居与关联边，并提供图操作语义。小数据数组也能工作，优势在关系查询频繁和更新复杂时更明显。`[源码结论]`
2. **Sigma.js 使用 WebGL 就一定不卡吗？**
   **参考回答：** 不一定。WebGL 降低大量图元绘制成本，但布局计算、数据转换、标签、事件命中和 React 更新仍可能阻塞主线程；显存、填充率和节点规模也有上限。`[行业实践]`
3. **ForceAtlas2 的输入和输出是什么？**
   **参考回答：** 输入是图结构、节点当前坐标及布局参数，输出是更新后的节点坐标；它不负责最终 WebGL 绘制。算法通常迭代运行，参数会影响聚集、排斥和收敛表现。`[源码结论]`
4. **如何把布局计算放进 Worker？**
   **参考回答：** 将可序列化的节点、边和参数发送给 Web Worker，在 Worker 中计算坐标，再批量回传；大数组可考虑 Transferable 降低复制成本。主线程只应用最新结果和触发渲染。`[行业实践]`
5. **Worker 返回坐标时如何避免旧任务覆盖新图？**
   **参考回答：** 每次任务携带递增版本或 `layoutTaskId`，结果返回时与当前图版本比较，不一致就丢弃。切图时还应终止旧 Worker 任务或忽略其后续消息。`[行业实践]`
6. **点击节点如何高亮一阶邻居和边？**
   **参考回答：** 点击后用 Graphology 查询邻居和关联边，生成高亮节点、边的 Set；Sigma reducer 根据 Set 调整颜色、尺寸或隐藏状态。查询结果可缓存到当前选择周期，避免每个渲染回调重复遍历。`[项目经验]`
7. **reducer 的 React 闭包问题怎么解决？**
   **参考回答：** Sigma reducer 可能长期持有创建时的函数，直接读取 state 会得到旧值。可把最新选择集合写入 `ref`，或在依赖变化时重新注册 reducer，并在 effect 清理旧监听。`[行业实践]`
8. **数据更新时应该重建图还是增量更新？**
   **参考回答：** 小图或结构整体替换时重建简单可靠；频繁局部变化的大图适合按稳定 ID 增删改，减少布局和实例重置。选择前应比较更新比例、实现复杂度和现有 API 支持。`[行业实践]`
9. **十万节点时为什么需要聚类和层级？**
   **参考回答：** 即使图元能绘制，用户也无法同时理解十万节点，标签、命中测试和布局成本也会急剧增加。先展示聚类或摘要层级，再按交互展开，是性能和信息表达的共同需求。`[行业实践]`
10. **Canvas、SVG 和 WebGL 如何选？**
    **参考回答：** SVG 适合元素较少且需要 DOM 可访问性的场景；Canvas 适合中等规模的命令式 2D 绘制；WebGL 适合大量重复图元。还要比较交互、文本、生态、维护成本和目标设备，不能只看节点数。`[行业实践]`
11. **如何客观比较 Sigma、G6 和 D3？**
    **参考回答：** 先用同一份数据和交互清单比较渲染规模、布局、插件、框架集成、包体、可维护性和许可证，再做脱敏原型测量。D3 更偏底层可视化工具集，Sigma 和 G6 的能力边界也不同，不能只比流行度。`[行业实践]`
12. **怎样证明节点卡顿优化有效？**
    **参考回答：** 固定数据、视口和操作脚本，记录长任务、交互到下一帧时间、帧率、布局耗时与内存，并多次复测。若没有历史数据，只能如实说明优化方法和验证方式，不能补造百分比。`[行业实践]`

## 常见错误回答

- 把 Graphology 说成渲染库，或把 Sigma.js 说成数据库；
- 认为 ForceAtlas2 运行越久布局越好，忽略稳定性和主线程；
- 声称 WebGL 能轻松渲染任意规模；
- 每次选中节点都重建整个 Graph；
- 只说“用了 useMemo”，没有定位真实瓶颈；
- 贬低其他库来证明自己的选型。

## 回答评分

- **40 分：** 只会说“Sigma 画图，ForceAtlas2 布局”。
- **60 分：** 能区分数据、布局和渲染层。
- **80 分：** 能结合实例生命周期、ref、邻居查询、标签和布局说明真实优化。
- **90～95 分：** 能讨论 Worker 竞态、增量图、聚类层级、GPU/CPU 瓶颈、测量与选型边界。

## 知识来源与可信度

- [官方文档] Graphology 数据模型与 Sigma.js API。
- [项目经验] 图谱模块、节点联动、晃动与性能处理。
- [行业实践] Worker、聚类、层级和标签降级；是否落地需结合项目确认。

## 本题复习清单

- [ ] 能一句话区分三个库。
- [ ] 能写节点、边和邻居查询示例。
- [ ] 能解释节点晃动的至少三种原因。
- [ ] 能按测量、主线程、渲染和产品四层优化。
- [ ] 能客观说明没有选择其他图库的上下文。
