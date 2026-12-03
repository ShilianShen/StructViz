# StructViz

[English](README.md) | 简体中文

**One structure. Many perspectives.**

**一种结构，多种视角。**

一个小巧、开源的声明式数据结构可视化工具集。提供 JSON，打开 HTML 文件即可查看。
查看图形的最终用户无须安装依赖、启动服务器，也不需要 CDN 或远程运行时。

- **Data（数据）**描述结构是什么。
- **Renderer（渲染器）**决定如何观察结构。
- **Theme（主题）**决定结构的视觉外观。

首个版本支持 **Icicle Plot（冰柱图）**和 **Tree Diagram（树形图）**，两者使用完全相同的有序树数据格式，并采用 SVG 渲染。其他数据结构和渲染器属于后续计划，详见[项目范围](docs/PROJECT.md)。

## 打开渲染器

从 GitHub Actions 的 `structviz-standalone` 构建产物中下载发布文件，或按照下方开发命令在本地构建。解压后打开 `dist/index.html`。也可以**只复制 `icicle.html` 或 `tree.html`** 到任意目录并直接打开。内置示例和默认主题均可离线使用。

1. 点击 **Open data** 选择本地 JSON 文件，或将文件拖入页面。
2. 也可以选择 **Paste / URL**，粘贴 JSON 文本或加载 JSON URL。
3. 按需选择 **Open theme** 加载主题；主题可以只覆盖部分默认属性。
4. 选择节点查看详情；悬停可查看标签、ID、叶节点数量和权重。
5. 双击分支，或点击 **Focus this branch**，聚焦查看其子树。
6. 使用 **All nodes** 返回整棵树，按标签或精确 ID 搜索，或导出 SVG / PNG。

**Drop as** 控件明确指定拖入的文件是 Data 还是 Theme，不根据文件名判断用途。输入无效时会显示错误，并保留上一次有效的图形。使用键盘时，可通过 Tab 进入当前选中的 SVG 节点，再用方向键、Home 和 End 在可见节点间移动，使用 Enter 或空格选择节点。

本地文件内容仅在浏览器内处理。应用不包含数据分析追踪，也不会自动请求远程资源。URL 加载只请求你提供的 JSON URL，不发送 Cookie 或 referrer，并要求远程服务器允许 CORS 跨域访问。

## Tree 数据格式 v1

```json
{
  "id": "root",
  "label": "Root",
  "children": [
    { "id": "A", "label": "Alpha", "weight": 3 },
    { "id": "B", "weight": 1, "attributes": { "category": "example" } }
  ]
}
```

根对象本身就是节点，无须添加渲染器专用的包装层。

| 属性 | 含义 |
| --- | --- |
| `id` | 必需的非空字符串，在整棵树中唯一。 |
| `label` | 可选的显示标签，默认采用 `id`；仅作为纯文本处理。 |
| `children` | 可选的有序子节点数组；省略或为空数组时表示叶节点。 |
| `weight` | 可选的有限、非负**叶节点**权重，默认值为 1。 |
| `attributes` | 可选对象，用于存放领域相关的逻辑元数据。 |

内部节点不能声明 `weight`，其面积由后代叶节点的权重之和决定。整棵树的总权重必须为正且有限。Icicle 默认采用 **Leaf weight** 宽度模式；**Leaf count** 模式忽略权重，将每个叶节点按一个单位计算。权重为零的叶节点在加权模式中没有宽度，可切换到 Leaf count 查看。Tree Diagram 显示所有节点，按拓扑位置而非权重安排间距。两个渲染器均保留 `children` 的原始顺序。

数据中不应包含颜色、坐标、字体、方向等表现层属性。未知的节点属性会被拒绝。领域相关的值应放在 `attributes` 中；它们仅以 JSON 展示，不会被解释为样式或标记语言。

可移植的 [Tree JSON Schema](schemas/tree.schema.json) 使用 JSON Schema draft-07。运行时还会检查全树 ID 唯一性、资源限额和汇总权重，这些条件无法仅靠该 Schema 表达。运行时的节点校验规则来自同一份 Schema，并以迭代方式遍历树。

参见[共享示例](examples/tree.json)和[最小示例](examples/minimal-tree.json)。

## 主题

主题只控制视觉外观，不变换数据，也不选择布局算法。例如：

```json
{
  "background": "#181818",
  "foreground": "#eeeeee",
  "fontFamily": "monospace",
  "palette": ["#427eaa", "#39846a", "#ad7350"],
  "tree": { "linkColor": "#819a93" }
}
```

每次导入都会与[默认主题](themes/default.json)合并，包括嵌套的 `tree` 属性。新主题会替换上一次自定义覆盖，而不是不断叠加；调色板数组则整体替换默认数组。两个渲染器接受相同的 [Theme Schema](schemas/theme.schema.json)，其中 `tree.linkColor` 和 `tree.linkWidth` 仅供 Tree Diagram 使用。仓库还提供了[深色主题](themes/dark.json)。

共享属性包括 `background`、`foreground`、`muted`、`surface`、`border`、`fontFamily`、`fontSize`、`palette`、`borderRadius` 和 `gap`。颜色使用 `#RGB` 或 `#RRGGBB`；字体使用本地通用字体族：`system-ui`、`monospace`、`serif` 或 `sans-serif`。`gap` 控制 Icicle 矩形之间的视觉间隙，`borderRadius` 控制圆角。节点文字颜色根据调色板自动计算，以保证对比度。外部字体、CSS 字符串和未知属性会被拒绝。

布局与交互设置通过渲染器控件或 URL 参数控制，与数据和主题分离。第一阶段不引入配置文件。

## URL 加载与嵌入

```text
icicle.html?data=examples/tree.json
tree.html?data=examples/tree.json&theme=themes/dark.json
icicle.html?data=examples/tree.json&embed=true&sizing=leaves
```

| 参数 | 取值与行为 |
| --- | --- |
| `data` | 相对或绝对 HTTP(S) JSON URL。 |
| `theme` | 可选的相对或绝对 HTTP(S) 主题 URL。 |
| `embed` | `true` 隐藏应用控件；默认 `false`。错误提示仍然可见。 |
| `sizing` | Icicle：`weight`（默认）或 `leaves`。Tree Diagram 接受该参数但不使用它。 |

参数值包含 `&`、`#` 等保留字符时，需要进行 URL 编码。相对 URL 以 HTML 的 URL 为基准解析。切换渲染器时会保留 URL 参数，但不会传递已导入的本地文件或临时界面状态。

浏览器**不允许任意访问本地文件系统**。在 `file://` 页面中，`data=tree.json` 这样的相对路径无法读取另一个本地文件，请改用文件选择器、拖拽或粘贴。从 `file://` 页面加载 HTTP(S) URL，也需要服务器允许该来源的 CORS 访问。需要同源示例或 iframe 嵌入时，可将 `dist/` 部署到 GitHub Pages 或其他静态 HTTP 服务器，无须后端。

## 限制与导出

- 每个 JSON 输入最大 **10 MiB**；每棵树最多 **20,000 个节点**，根到叶的深度最多 **256 条边**。这些是当前实现的操作限额，不是 Schema 限制。
- 校验、权重汇总和布局采用迭代遍历，为每个可见节点创建 SVG 元素。过窄的 Icicle 单元格和密集树层会省略标签，但仍可选择节点、查看悬停提示、搜索和聚焦分支。大型 SVG 仍可能较慢；Canvas、WebGL 和虚拟化不属于第一阶段范围。
- 缩放会改变可滚动绘图区的大小。**Fit** 将 Tree Diagram 缩放到可用宽度；对于很宽的树，聚焦分支通常更便于阅读。
- 导出包含**当前聚焦的分支**，并保留明确的背景、文字样式和主题颜色。SVG 保持矢量格式；PNG 自动限制为最多 1,600 万像素、单边最多 8,192 像素，超出时会缩小。
- 需要支持 ES2022、SVG、原生对话框和 ResizeObserver 的现代浏览器。自动化集成测试覆盖 Chromium；其他浏览器仍需进一步验证兼容性。

## 开发

使用 **Node.js 22 或更高版本**和 npm：

```sh
npm ci
npm run check
```

`check` 执行核心测试并生成 `dist/`。构建过程将 JavaScript、依赖、CSS、默认主题、示例数据和许可声明直接内嵌到每个渲染器中。`dist/index.html` 提供两个渲染器的导航入口。示例 JSON、主题、Schema 和许可证文件也会复制到 `dist/`，供静态托管使用。生成文件和依赖目录由 Git 忽略。

```sh
npm test                          # 数据协议、布局、主题、加载器和大树测试
npm run build                     # 构建独立 HTML 和静态发布文件
npx playwright install chromium   # 开发或 CI 首次运行时安装浏览器
npm run test:browser               # 构建并执行浏览器集成测试
```

也可以使用已经安装的 Google Chrome，无须下载 Chromium：

```sh
PLAYWRIGHT_CHANNEL=chrome npm run test:browser
```

浏览器测试覆盖两个渲染器作为离线 `file://` 页面打开、本地导入、粘贴、拖拽、不安全文本、校验失败、主题、分支聚焦、键盘导航、SVG/PNG 下载、HTTP URL 加载、嵌入模式、过期请求处理、5,000 节点 SVG 渲染、移动端尺寸和导航。测试仅为 HTTP 场景启动临时本机回环服务器。将 `STRUCTVIZ_SCREENSHOT_DIR` 设置为已存在的目录，可保存桌面和手机截图。

开发依赖保持精简：[Ajv](https://ajv.js.org/) 校验共享 Schema，[esbuild](https://esbuild.github.io/) 打包各个渲染器，[Playwright](https://playwright.dev/) 驱动浏览器验证。核心测试使用 Node 内置测试运行器。最终用户不需要安装依赖，项目也不使用前端框架。

```text
src/core/              共享加载、校验、主题、界面、SVG 与导出模块
src/renderers/         渲染器入口与纯布局函数
src/shell.html         共享渲染器界面
src/index.html         导航页面
schemas/               可移植的 JSON Schema 协议
themes/                默认主题与示例主题
examples/              共享逻辑数据
scripts/build.mjs      独立 HTML 构建脚本
tests/                 核心测试与浏览器测试
dist/                  生成的发布文件与 GitHub Pages 内容
```

新增兼容 Tree 的渲染器时，应复用 Tree Schema、标准化后的树、加载器和主题。添加渲染器入口与构建目标即可，不要仅因同一结构采用不同视图而另建数据格式。

## GitHub Pages

**Verify** 工作流会测试改动，并将 `dist/` 上传为可下载的构建产物。发布时，先在仓库 Pages 设置中将来源选为 **GitHub Actions**，然后手动运行 **Publish GitHub Pages** 工作流。它会构建并验证项目，上传 `dist/` 并部署。在手动运行该工作流之前不会部署。各个渲染器从已发布站点下载后，也可以独立打开使用。

## 许可证

[MIT](LICENSE)。打包依赖的许可声明保留在每个渲染器内部，以及 `dist/THIRD_PARTY_NOTICES.txt` 中。
