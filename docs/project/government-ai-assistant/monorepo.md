# Monorepo 实践：如何准确回答“参与维护”

> 难度：★★★★☆  
> 重要程度：★★★★☆  
> 建议回答时间：2～3 分钟

## 30 秒回答

> Monorepo 是在一个仓库中管理多个应用和共享包。项目使用 pnpm Workspace 处理 workspace 依赖，Turborepo 根据任务依赖图调度 build、lint、test 并缓存结果。主应用与 shared-api 等包可以共享类型和请求封装。我的准确职责是参与维护 Monorepo，在业务开发中维护 workspace 依赖、共享 API/类型和相关测试，不把仓库最初架构说成自己独立搭建。

## 2 分钟标准回答

Monorepo 的价值不是“代码放在同一个目录”，而是共享依赖图、原子变更和统一质量流程。pnpm 通过 workspace 协议链接本地包并以内容寻址存储减少重复安装；Turborepo 读取各包脚本和 turbo 配置，按 dependsOn 运行任务，并基于输入、依赖、环境和输出计算缓存。

项目可以把 PC 应用放在 apps，把 API 客户端、类型和通用能力放在 packages。共享包必须有清晰 exports，不能反向 import 业务应用；公共类型也不能变成所有后端 DTO 的垃圾场。新增共享字段时，同一 PR 可以同时修改 API 包、业务消费者和测试。

代价是锁文件冲突、隐式耦合、CI 范围扩大和公共包发布边界模糊。小团队只有一个应用、没有真实共享和原子变更需求时，多仓库或单应用仓库可能更简单。

## 目录与依赖方向

~~~mermaid
flowchart TD
  ROOT["Workspace 根目录"] --> APP["apps/pc-web"]
  ROOT --> API["packages/shared-api"]
  ROOT --> CONFIG["packages/config（可选）"]
  APP --> API
  APP --> CONFIG
  API --> CONFIG
  API -. "禁止反向依赖" .-> APP
~~~

应用包可以依赖公共包，公共包不能知道具体页面和业务组件。若 UI 组件必须读取某个应用 store，说明它可能还不是公共组件。

## pnpm Workspace 的职责

pnpm-workspace.yaml 定义包范围。本地包使用 workspace 协议，避免错误安装注册表中的同名包：

~~~yaml
packages:
  - apps/*
  - packages/*
~~~

~~~json
{
  "dependencies": {
    "@book/shared-api": "workspace:*"
  }
}
~~~

统一版本并不意味着所有依赖必须提升到根目录。依赖应声明在真正使用它的包中，根目录通常只保留全仓工具。

## Turborepo 任务与缓存

~~~json
{
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": [".next/**", "dist/**"]
    },
    "lint": {
      "dependsOn": ["^lint"]
    },
    "test": {
      "dependsOn": ["^build"],
      "outputs": ["coverage/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    }
  }
}
~~~

^build 表示先构建当前包依赖的包。缓存命中是否正确取决于 inputs、outputs 和环境变量；漏配输出会使缓存无效，漏配环境变量可能复用错误结果。包含密钥的环境不能进入共享缓存内容。

## 公共能力如何划分

### 公共类型

跨包使用的请求/响应和领域枚举可以共享。只在一个页面使用的 view model 留在应用内。对外 exports 应稳定，避免消费者 import 包内部深路径。

### API 客户端

统一 base request、鉴权注入、错误类型和领域 API。它不应直接弹 UI message，也不依赖 React/Vue；这样才能被 Route Handler、测试和不同应用复用。

### UI 组件

只有视觉与交互语义相对稳定、依赖可注入时才上升为公共包。过早抽象会制造大量 props 和分支。项目中语义检索组件的复用可以先在同应用按领域拆分，不必为了“Monorepo”强行发布包。

### ESLint 与 TypeScript 配置

共享配置减少漂移，但各应用可有受控扩展。tsconfig references、包 exports 和 CI 要共同确保边界；路径 alias 不能绕过包声明偷偷跨目录引用。

## affected 思路

只检查变更包不等于只看 Git 直接修改文件，还要包含所有下游依赖者。Turborepo 可根据基线和依赖图过滤任务；CI 中仍应定期全量构建，防止基线或缓存配置错误长期隐藏问题。

## 版本一致性与升级

- 核心框架避免同仓多份不兼容版本，尤其 React/Vue 单例依赖；
- 共享包声明 peerDependencies 时明确宿主范围；
- 锁文件保证可重复解析，CI 使用 frozen lockfile；
- 升级先看受影响包和变更日志，再按应用验证；
- 不为“版本统一”一次性升级所有不相关依赖。

## Monorepo 常见问题

1. 公共包成为大杂烩，任何修改都影响所有应用；
2. 深路径 import 绕过 exports，重构困难；
3. 根目录 hoist 掩盖某包漏声明依赖；
4. 缓存 inputs/outputs 配错，产生假命中或永不命中；
5. 全仓脚本默认串行，CI 越来越慢；
6. 一个锁文件冲突频繁；
7. 权限和发布节奏完全不同的团队被强行放在一起。

## 什么时候不应该用 Monorepo

应用之间没有共享代码或原子变更；团队权限必须严格隔离；构建技术完全不同且没有统一基础设施；仓库规模和工具成本超过收益。Monorepo 是组织与工程选择，不是项目高级程度的证明。

## “参与维护 Monorepo”怎样回答

推荐：

> Monorepo 的初始架构不是我独立设计。我在业务迭代中维护过 workspace 依赖和 shared-api，把个人空间相关接口与类型放在共享包，保证应用通过公开入口使用；修改跨包契约时同步消费者和 Node 测试，也处理过锁文件、构建和类型问题。我理解 pnpm 的 workspace 链接以及 Turborepo 的任务依赖和缓存，但会明确实际参与边界。

这个回答既有具体动作，也不冒领团队设计。

## 面试官可能继续追问

1. Monorepo 与 Monolith 有什么区别？
2. pnpm workspace:* 解决什么问题？
3. 为什么公共包不能反向依赖应用？
4. Turborepo 的 ^build 表示什么？
5. 缓存 key 应考虑哪些输入？
6. outputs 配错会怎样？
7. 如何计算 affected 下游包？
8. 为什么仍需要周期性全量构建？
9. 共享 API 包为什么不应该直接弹 Toast？
10. peerDependencies 何时使用？
11. 根目录依赖为什么可能掩盖漏声明？
12. 什么场景应拆成多个仓库？

## 常见错误回答

- “Monorepo 就是多个项目放一个 Git 仓库”；
- 把 npm/pnpm 安装缓存与 Turborepo 任务缓存混为一谈；
- 声称缓存必然提升所有任务；
- 为了复用把所有代码都放 packages；
- 把团队最初技术选型包装成个人架构；
- 只说好处，不说权限、耦合和 CI 成本。

## 回答评分

- **40 分：** 只知道同仓多项目。
- **60 分：** 能说 workspace、共享包和构建缓存。
- **80 分：** 能结合真实修改说明依赖方向、共享 API、测试和 CI。
- **90～95 分：** 能讨论缓存正确性、affected、peerDependencies、隐式依赖、组织边界和不使用场景。

## 知识来源与可信度

- [官方文档] pnpm Workspace 和 Turborepo 任务配置。
- [项目经验] shared-api、workspace、Node 测试和参与维护的职责。
- [行业实践] 依赖边界、affected 与全量构建策略；具体方案依团队而定。

## 本题复习清单

- [ ] 能画出 apps 到 packages 的单向依赖。
- [ ] 能解释 workspace:*、dependsOn 和 outputs。
- [ ] 能举一个真实跨包修改。
- [ ] 能说出至少三个成本和一个不适用场景。
- [ ] 始终使用“参与维护”的准确职责口径。
