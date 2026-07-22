import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'

const projectItems = [
  { text: '第一卷导读', link: '/project/' },
  { text: '自我介绍与项目介绍', link: '/project/self-introduction' },
  {
    text: '政务 AI 超级助理',
    collapsed: false,
    items: [
      { text: '项目导航', link: '/project/government-ai-assistant/' },
      { text: '项目概览', link: '/project/government-ai-assistant/project-overview' },
      { text: 'SSE 流式交互', link: '/project/government-ai-assistant/sse' },
      { text: 'RAG 检索链路', link: '/project/government-ai-assistant/rag-retrieval' },
      { text: '知识图谱可视化', link: '/project/government-ai-assistant/knowledge-graph' },
      { text: 'React 与 Next.js', link: '/project/government-ai-assistant/react-nextjs' },
      { text: 'Monorepo 实践', link: '/project/government-ai-assistant/monorepo' }
    ]
  },
  {
    text: '警务智能体平台',
    collapsed: false,
    items: [
      { text: '项目导航', link: '/project/police-agent-platform/' },
      { text: '项目概览', link: '/project/police-agent-platform/project-overview' },
      { text: 'Vue 2 流式对话', link: '/project/police-agent-platform/vue2-streaming-chat' },
      { text: 'RAG 知识库', link: '/project/police-agent-platform/rag-knowledge-base' },
      { text: 'MCP 与 A2A', link: '/project/police-agent-platform/mcp-a2a-agent-integration' },
      { text: '异构消息渲染', link: '/project/police-agent-platform/heterogeneous-message-rendering' },
      { text: 'Vue 2 渐进重构', link: '/project/police-agent-platform/vue2-progressive-refactoring' }
    ]
  },
  {
    text: '数智警务工作台',
    collapsed: false,
    items: [
      { text: '项目导航', link: '/project/digital-police-workbench/' },
      { text: '项目概览', link: '/project/digital-police-workbench/project-overview' },
      { text: '可配置工作台', link: '/project/digital-police-workbench/configurable-workbench' },
      { text: '动态权限与安全边界', link: '/project/digital-police-workbench/permission-and-security' }
    ]
  },
  { text: 'AI 博客', link: '/project/ai-blog/' },
  { text: '可配置 AI 对话流', link: '/project/configurable-chat-flow/' },
  { text: '项目面试题库', link: '/project/interview-question-bank' },
  { text: '94 题优先级地图', link: '/project/question-priority-map' },
  { text: '13 道核心答案卡', link: '/project/core-answer-cards' }
]

export default withMermaid(
  defineConfig({
    lang: 'zh-CN',
    title: 'AI 前端面试宝典',
    description: '结合真实 AI 项目、技术原理与面试表达训练的前端知识库',
    cleanUrls: true,
    lastUpdated: true,
    head: [['meta', { name: 'theme-color', content: '#3451b2' }]],
    themeConfig: {
      logo: '/logo.svg',
      siteTitle: 'AI 前端面试宝典',
      nav: [
        { text: '开始阅读', link: '/guide/introduction' },
        { text: '项目深挖', link: '/project/' },
        { text: 'AI 应用', link: '/ai/' },
        {
          text: '前端专题',
          items: [
            { text: 'Vue', link: '/vue/' },
            { text: 'React', link: '/react/' },
            { text: 'JavaScript', link: '/javascript/' },
            { text: 'TypeScript', link: '/typescript/' },
            { text: '浏览器与网络', link: '/browser/' },
            { text: '工程化与性能', link: '/engineering/' }
          ]
        },
        { text: '完整目录', link: '/SUMMARY' }
      ],
      sidebar: {
        '/guide/': [
          { text: '阅读指南', items: [
            { text: '本书介绍', link: '/guide/introduction' },
            { text: '如何使用', link: '/guide/how-to-use' },
            { text: '面试训练方法', link: '/guide/interview-method' },
            { text: '回答框架', link: '/guide/answer-framework' }
          ] }
        ],
        '/project/': projectItems,
        '/ai/': [{ text: 'AI 应用开发', items: [{ text: '知识地图', link: '/ai/' }] }],
        '/vue/': [{ text: 'Vue', items: [{ text: '知识地图', link: '/vue/' }] }],
        '/react/': [{ text: 'React', items: [{ text: '知识地图', link: '/react/' }] }],
        '/javascript/': [{ text: 'JavaScript', items: [{ text: '知识地图', link: '/javascript/' }] }],
        '/typescript/': [{ text: 'TypeScript', items: [{ text: '知识地图', link: '/typescript/' }] }],
        '/browser/': [{ text: '浏览器', items: [{ text: '知识地图', link: '/browser/' }] }],
        '/network/': [{ text: '网络', items: [{ text: '知识地图', link: '/network/' }] }],
        '/engineering/': [{ text: '工程化', items: [{ text: '知识地图', link: '/engineering/' }] }],
        '/performance/': [{ text: '性能优化', items: [{ text: '知识地图', link: '/performance/' }] }],
        '/system-design/': [{ text: '系统设计', items: [{ text: '知识地图', link: '/system-design/' }] }],
        '/algorithm/': [{ text: '算法', items: [{ text: '知识地图', link: '/algorithm/' }] }],
        '/hr/': [{ text: 'HR 面试', items: [{ text: '知识地图', link: '/hr/' }] }],
        '/mock-interview/': [{ text: '模拟面试', items: [{ text: '训练地图', link: '/mock-interview/' }] }]
      },
      socialLinks: [{ icon: 'github', link: 'https://github.com/Marmot0222/ai-frontend-interview-book' }],
      search: { provider: 'local' },
      outline: { level: [2, 3], label: '本页目录' },
      lastUpdated: { text: '最后更新' },
      docFooter: { prev: '上一篇', next: '下一篇' },
      editLink: {
        pattern: 'https://github.com/Marmot0222/ai-frontend-interview-book/edit/main/docs/:path',
        text: '在 GitHub 上编辑此页'
      },
      footer: {
        message: '文档内容采用 CC BY-NC-SA 4.0 许可',
        copyright: 'Copyright © 2026 翁廷兴及贡献者'
      }
    },
    mermaid: { theme: 'neutral' }
  })
)
