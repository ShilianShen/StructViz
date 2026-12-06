# StructViz

[English](README.md) | 简体中文

**一种结构，多种视角。**

声明式数据结构可视化：加载 JS 数据脚本，即可查看结构图。
支持离线使用，查看者无需安装依赖或启动服务器。
数据、渲染和主题相互独立。

## 快速开始

1. 在 GitHub 点击 **Code → Download ZIP**，下载并解压仓库。
2. 打开 [index.html](index.html)，浏览示例并切换视图。
3. 展示自己的数据：编辑示例 JS 数据脚本，或在独立 HTML 的 `dataUrl` 中指定自己的脚本，然后刷新页面。

展示页还提供 **Transpose（转置）** 和 **Dark mode（深色模式）** 控件。
默认浅色和深色主题均使用透明背景；README 中的示意图也采用相同的背景样式。
每个实例仅在初始化时加载数据；页面内不支持拖入文件或粘贴数据。

## 现在支持的数据结构

![当前支持的八种数据结构的欧拉图](docs/assets/supported-structures.svg)

轮廓展示所支持结构的特化关系；面积不代表数量。
Rooted tree ⊂ DAG ⊂ Digraph，其中有根树的边从父节点指向子节点。
本项目的 Graph 指无向图，单独绘制；共用数据格式不意味着 Graph 是 Digraph 的子类。
Sequence ⊂ Matrix ⊂ Tensor；热力图仅支持 0–2 维。集合族使用独立的数据格式。

## 支持的视图

| 可视化 | 独立 HTML | 示例数据 |
| --- | --- | --- |
| 冰柱图 | [rooted-tree-icicle.html](dist/rooted-tree-icicle.html) | [有根树](examples/rooted-tree.js) |
| 树形图 | [rooted-tree-tree.html](dist/rooted-tree-tree.html) | [有根树](examples/rooted-tree.js) |
| 有向图 | [digraph-force-directed.html](dist/digraph-force-directed.html) | [有向图](examples/digraph.js) |
| 无向图 | [graph-force-directed.html](dist/graph-force-directed.html) | [无向图](examples/graph.js) |
| 分层 DAG | [dag-layered.html](dist/dag-layered.html) | [DAG](examples/dag.js) |
| 韦恩图（0–3 个集合） | [set-family-venn.html](dist/set-family-venn.html) | [集合族](examples/set-family.js) |
| 欧拉图（0–64 个集合） | [set-family-euler.html](dist/set-family-euler.html) | [六集合示例](examples/set-family-multiple.js)、[三集合示例](examples/set-family.js) |
| 热力图（0–2 维） | [matrix-heatmap.html](dist/matrix-heatmap.html) | [矩阵](examples/matrix.js)、[序列](examples/sequence.js) |

Tensor 统一使用 `shape` 和扁平数值数组 `values`。Matrix 是 0–2 维 Tensor，
Sequence 是一维 Matrix。热力图以离散颜色和数值图例展示标量、序列及二维矩阵。
更高维 Tensor 可进行数据校验，可视化待后续支持。

查看集合关系时，选择 **Set family → Euler diagram**。每个非空集合都显示为一个连通的填色区域，
使用嵌套椭圆或连合的圆弧轮廓。各集合使用不同颜色的实线边界
和半透明填色，共用圆弧交替显示所属集合的颜色。相等集合共用轮廓，空集不绘制轮廓。
不显示集合图例；集合名称、ID 和元素数量可通过悬停查看。
较多集合的交叠优先拟合为紧凑的完整椭圆，同时调整椭圆中心、轴向和标签位置；
其他数据使用连通的圆弧轮廓。没有元素的交叠空白区不表示存在额外成员。
面积不代表元素数量；韦恩图则保留所有布尔区域。
欧拉图默认展示六集合、21 种动物的示例：哺乳动物、野生猫科、鸟类、宠物、
能飞的动物和水生动物，包含真包含、分离、两两交集、三重交集，以及不属于任何集合的蜘蛛。
六个集合使用六个完整椭圆，野生猫科的整个椭圆位于哺乳动物内部。
首页的 **Example** 选择器还保留原来的三集合示例：**野生猫科动物 ⊂ 哺乳动物**、
**哺乳动物 ∩ 鸟类 = ∅**，金鱼位于所有集合之外。
韦恩图使用这一三集合示例；切换到韦恩图时会自动选择兼容的示例。

独立 HTML 会自动加载示例数据。复制时请将 `dist/` 与 `examples/` 一起保留，
或修改 HTML 配置中的 `dataUrl`。
嵌入其他网页可使用 `dist/structviz.js`，参见[完整示例](docs/demos/embedded.html)。

`examples/` 仅保存默认 JS 数据脚本。嵌入演示位于 `docs/demos/`，
测试数据位于 `tests/fixtures/`，README 预览素材位于 `docs/assets/`。

## 文档

- [使用指南（英文）](docs/GUIDE.md)：数据格式、嵌入方式、主题、配置和限制。
- [JSON Schema](schemas/)：图、树、集合族、Tensor/Matrix/Sequence 和主题的数据约定。
- [项目计划（英文）](docs/PROJECT.md)：范围与技术决策。
- [GitHub Pages 设置（英文）](docs/GUIDE.md#github-pages)。

## 开发

需要 **Node.js 22+** 和 npm。

```sh
npm ci
npm run check                     # 核心测试与构建
npx playwright install chromium   # 首次安装测试浏览器
npm run test:browser              # 浏览器集成检查
```

也可单独运行 `npm test` 或 `npm run build`。构建会重新生成 `index.html` 和 `dist/`，
源码改动时应一并更新这些生成文件。
构建时会预生成 Schema 校验器；`npm test` 检查其结果和错误信息与 Ajv 一致，
浏览器检查覆盖跳过重复重绘和字体测量缓存失效。
使用已安装的 Chrome：`PLAYWRIGHT_CHANNEL=chrome npm run test:browser`。
单独验证欧拉图：`node --test tests/euler.test.js`，覆盖三集合的全部 256 种区域组合、最多 64 个集合的连通布局、紧凑的六椭圆布局，
以及嵌套、相等、空集与密集布局。
更多说明见[开发指南（英文）](docs/GUIDE.md#develop)。

## 仓库预览

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/repository-icicle-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/repository-icicle.svg">
  <img alt="Git 追踪文件的冰柱图" src="docs/assets/repository-icicle.svg">
</picture>

由 StructViz 渲染的仓库快照，宽度按文件数量计算。
[源数据](docs/assets/repository-tree.json) · 使用 `npm run docs:repo` 重新生成
（需先安装上述 Playwright 浏览器，或设置 `PLAYWRIGHT_CHANNEL=chrome`）。

[MIT 许可证](LICENSE)
