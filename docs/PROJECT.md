# 项目规划

## 目标与范围

StructViz（Structure Visualization）：**One structure. Many perspectives.**

为其他软件项目提供声明式数据结构可视化工具。调用方输出符合 JSON Schema
的数据，最终用户打开独立 HTML 即可查看，无须安装依赖、构建或启动服务器。

严格分离三层职责：

- Data describes what is：JSON 表达逻辑结构、标签、权重及领域属性。
- Renderer describes how to see it：HTML 负责校验、布局、渲染、交互和错误提示。
- Theme describes how it looks：可选 JSON 表达视觉样式，可部分覆盖默认主题。

长期方向包括 Tree、Graph、DAG、Matrix、Set、Series、Interval、Automaton、Tensor。
第一阶段只实现 Tree 数据结构及 Icicle Plot、Tree Diagram 两个 Renderer。
不引入 DSL、插件框架、后端、数据库或完整前端框架。

## 已采用的技术方案

| 决策 | 理由 |
| --- | --- |
| 原生 JavaScript ES modules + SVG | 无框架运行时，模块较小；SVG 适合结构化图形及矢量导出。 |
| Node.js 22+、npm、esbuild | 开发时共享模块，发布时打包为内嵌脚本和样式的独立 HTML。 |
| JSON Schema draft-07 + Ajv | 数据协议可独立使用；避免自制不完整的 Schema 校验器。 |
| Node 内置测试 + Playwright | 纯函数和公共逻辑单测，以及真实浏览器中的离线加载和交互验证。 |
| 默认主题与默认示例内嵌 | 单独复制任一 Renderer 后仍可双击使用，无旁文件依赖。 |
| 静态 dist/ + GitHub Actions | 导航页、示例、Schema、主题随发布分发，可部署 GitHub Pages。 |
| MIT | 用户已明确选择；每个 HTML 内保留项目和依赖许可声明。 |

源代码与生成的 `dist/` 分离；`dist/` 不纳入 Git，CI 提供可下载构建产物。
构建工具、Ajv 和浏览器测试工具均为开发依赖，浏览器端所需代码已打包内嵌。
运行和验证命令以英文 [README](../README.md) 为准。

## Tree v1 数据协议

根对象本身就是节点；不添加 Renderer 专用的包装层。

- `id`：必需的非空字符串，整棵树内唯一。
- `label`：可选纯文本，默认采用 `id`。
- `children`：有序子节点数组，省略或空数组表示叶节点。
- `weight`：仅叶节点可指定的非负有限数，省略按 1 计。
- `attributes`：可选领域属性对象，不被解释成 CSS、HTML 或布局指令。

内部节点的权重由后代叶节点之和得到，不允许同时声明自身 `weight`，避免产生
“自身权重是否加入面积”的歧义。总权重须为正且不能溢出。Icicle 默认按权重
布局，也可按叶节点数量布局；零权重节点可在叶计数模式或 Tree Diagram 中查看。
两种 Renderer 使用同一份协议，均保留 `children` 顺序。

Schema 校验结构，运行时补充全树 ID 唯一性、总权重及资源限额校验。
每个节点的校验规则直接取自公开 Schema；逐节点迭代，避免递归深度耗尽栈。
单文件最大 10 MiB，单树最多 20,000 个节点，根到叶最多 256 条边。
这些是当前实现的操作限额，不是可移植 Schema 的结构约束。

## 布局与视觉边界

- Icicle 按深度分层；子矩形宽度根据后代叶权重或叶节点数占比分配。
- Tree Diagram 按深度分层；叶节点依原顺序排列，父节点位于首末子节点中点。
- 颜色、字体、边框、间隙、圆角属于 Theme；Theme 不改变节点、顺序、权重。
- `tree.linkColor` / `tree.linkWidth` 是 Renderer 专用的视觉属性。
- 面积计算方式、分支聚焦、缩放属于 Renderer 设置，放在界面或 URL 参数中。
  第一阶段无需独立配置文件，也不把这些选项混入 Data 或 Theme。
- 优先通过滚动、搜索和聚焦处理大树；过密标签省略，详情与悬停保留完整文本。
  尚未实现虚拟化、Canvas 或 WebGL，不能声称任意规模均可流畅显示。

## 公共加载与交互

支持文件选择、单文件拖拽、JSON 文本粘贴、HTTP(S) URL 参数或界面 URL 加载。
拖拽目标明确选择 Data / Theme，不依据文件名猜测类型。

浏览器安全限制按真实行为处理：`file://` 不得读取任意本地 JSON；相对本地路径
给出明确错误并引导使用文件选择、拖拽或粘贴。HTTP(S) JSON 请求服从 CORS，
不发送凭据和 referrer，限制大小及超时。用户的新导入会取消并替换旧的待完成请求。
错误输入保留此前有效内容。所有用户内容以纯文本进入 DOM。

`embed=true` 隐藏工具界面但保留错误提示。支持节点详情、悬停、键盘节点导航、
搜索、分支聚焦、缩放、默认主题恢复以及当前分支 SVG / PNG 导出。
PNG 最大 16 MP、单边 8,192 px，超出时缩小，SVG 保持矢量。

## 第一阶段验收条件

- 两个 Renderer 能消费相同示例及最小树，不要求数据添加颜色或布局字段。
- 每个最终 HTML 单独放在其他目录后，断网仍能加载本地 JSON 和可选主题。
- Schema 与运行时结构校验一致，重复 ID、非法权重、超限输入给出清晰错误。
- Icicle 面积汇总正确、深度分层正确、不改变子节点顺序；Tree Diagram 拓扑正确。
- 可操作文件选择、拖拽、粘贴、URL、embed、搜索、详情、聚焦、主题、SVG / PNG。
- 导航页能打开两个 Renderer，GitHub Pages 可发布完整 dist/。
- README 为英文，记录数据协议、权重语义、主题、加载限制、构建和验证命令。
- 核心测试覆盖协议、布局和公共模块；浏览器测试覆盖离线产物与关键交互。

## 后续边界

Graph、DAG、Matrix 等结构的协议，以及 Treemap / Sunburst 等新视图，等待实际需求
再设计。后续 Schema 变更需要明确兼容策略；目前为 Tree v1 / Theme v1。
不在本阶段为未来结构预建抽象插件系统，也不自动发布或提交 Git 历史。
