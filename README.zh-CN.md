# StructViz

[English](README.md) | 简体中文

**One structure. Many perspectives.**

**一种结构，多种视角。**

一个小巧、开源的声明式数据结构可视化工具集。提供 JSON，打开 HTML 文件即可查看。
查看图形的最终用户无须安装依赖、启动服务器，也不需要 CDN 或远程运行时。

- **Data（数据）**描述结构是什么。
- **Renderer（渲染器）**决定如何观察结构。
- **Theme（主题）**决定结构的视觉外观。

目前支持 **Icicle Plot（冰柱图）**、**Tree Diagram（树形图）**、**有向图**、**无向图**和 **DAG（有向无环图）**，均采用 SVG 渲染。树视图共享 Tree 数据格式，图视图共享 Graph 数据格式。其他数据结构属于后续计划，详见[项目范围](docs/PROJECT.md)。

| 视图 | 独立文件 | 嵌入元素 | `dist/examples/` 中的示例 |
| --- | --- | --- | --- |
| Icicle | `icicle.html` | `<structviz-icicle>` | `icicle.js` |
| Tree | `tree.html` | `<structviz-tree>` | `tree.js` |
| 有向图 | `digraph.html` | `<structviz-digraph>` | `digraph.js` |
| 无向图 | `graph.html` | `<structviz-graph>` | `graph.js` |
| 分层 DAG | `dag.html` | `<structviz-dag>` | `dag.js` |

可以直接打开独立 HTML，也可以使用 `structviz.js` 提供的嵌入组件。两种用法复用同一套渲染、校验、主题和布局代码。

## 打开渲染器

从 GitHub Actions 的 `structviz-standalone` 构建产物中下载发布文件，或按照下方开发命令在本地构建。双击 HTML 即可自动加载外部 `examples/<renderer>.js`，例如 `dag.html` 加载 `examples/dag.js`，无须服务器。请保留该相对路径，或将 `dataUrl` 改为自己的数据脚本。默认主题已内嵌，数据仍独立存放。也可以单独复制 HTML 到任意目录，将 `dataUrl` 设为 `null`，然后拖入或粘贴 JSON。

渲染器页面只显示图形，不包含工具栏、侧栏、表单或节点选择控件。

- 将本地 JSON 数据文件直接拖入图形页面，或使用 Ctrl+V / Cmd+V 直接粘贴 JSON。
- 按住 **Shift** 拖入 JSON 文件，将其作为主题加载；拖入内容为 `{}` 的主题文件可恢复默认主题。不根据文件名判断用途。
- 在 HTML 顶部有明确标记的配置块中修改方向、面积计算方式，以及数据和主题的来源地址，详见下文。
- 悬停可查看节点或边的完整标签和结构信息；较大的图形可直接滚动查看。

输入无效时会显示错误，并保留上一次有效的图形。文件选择器、导入对话框、搜索、分支聚焦、缩放控件和导出按钮暂缓提供。

本地文件内容仅在浏览器内处理。应用不包含数据分析追踪，仅请求配置中的来源。JSON 请求不发送 Cookie 或 referrer。数据脚本作为普通 JavaScript 执行，请只加载可信脚本；远程脚本使用匿名 CORS，远程 JSON 同样要求服务器允许 CORS 跨域访问。

## 嵌入其他 HTML 页面

将 `dist/structviz.js` 复制到父页面旁边，然后使用自定义元素：

```html
<script src="./structviz.js"></script>
<structviz-icicle id="plot" style="height: 400px"></structviz-icicle>
<script>
  const plot = document.getElementById('plot');
  plot.config = { direction: 'right', sizing: 'weight' };
  plot.data = { id: 'root', children: [{ id: 'A' }, { id: 'B' }] };
  plot.theme = { fontSize: 14 };
</script>
```

其他视图使用上表对应的元素名称。同一页面只需加载一次脚本，即可放置多个实例。普通脚本已打包 CSS 和依赖，可在本地 HTML 中离线使用，父页面不需要框架或构建流程。仓库提供了[完整示例](examples/embedded.html)，构建后直接打开仓库中的 `examples/embedded.html` 即可，它引用 `../dist/structviz.js`。这个集成示例页面不会复制到发布目录。

| 属性 | 行为 |
| --- | --- |
| `data` | 对应视图兼容的 Tree 或 Graph JSON 对象。重新赋值会更新图形，赋值为 `null` 会清空图形。 |
| `theme` | 部分 Theme 对象。赋值为 `{}` 恢复自动深浅配色。 |
| `config` | 与下文独立 HTML 相同的配置项。每次赋值替换配置，省略项采用默认值。 |
| `error` | 只读：当前校验或加载错误 `Error`，没有错误时为 `null`。 |

组件初始为空，直到传入数据或配置的来源加载完成。各实例有独立状态和 Shadow DOM，样式、错误提示、拖拽和粘贴只影响对应组件。先点击或通过 Tab 聚焦组件，再粘贴数据；父页面的文本输入不受影响。无效更新会保留上一次有效图形，并发出冒泡的 `structviz-error` 事件，详情位于 `detail.source` 和 `detail.message`。仅修改对象内部字段不会触发重绘，修改后需要重新给属性赋值。

父页面通过普通 CSS 决定组件宽高，默认高度为 360px；尺寸变化时会按可用空间重新布局。移除组件会清理监听器、尺寸观察和待完成请求，重新插入后恢复渲染。`dataUrl` 和 `themeUrl` 相对父页面解析；数据脚本支持本地文件和 HTTP(S)，纯 JSON 数据及主题 URL 要求 HTTP(S)，与独立 HTML 一致。

也可以通过 iframe 嵌入不作修改的独立文件：

```html
<iframe src="./icicle.html" title="Icicle plot"
  style="display: block; width: 100%; height: 400px; border: 0;"></iframe>
```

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

内部节点不能声明 `weight`，其面积由后代叶节点的权重之和决定。整棵树的总权重必须为正且有限。Icicle 默认按叶节点权重计算宽度；`"sizing": "leaves"` 模式忽略权重，将每个叶节点按一个单位计算。权重为零的叶节点在加权模式中没有宽度，可通过 `"sizing": "leaves"` 查看。Tree Diagram 显示所有节点，按拓扑位置而非权重安排间距。两个渲染器均保留 `children` 的原始顺序。

数据中不应包含颜色、坐标、字体、方向等表现层属性。未知的节点属性会被拒绝。领域相关的值应放在 `attributes` 中；它们作为元数据保留，不会被解释为样式或标记语言。

可移植的 [Tree JSON Schema](schemas/tree.schema.json) 使用 JSON Schema draft-07。运行时还会检查全树 ID 唯一性、资源限额和汇总权重，这些条件无法仅靠该 Schema 表达。运行时的节点校验规则来自同一份 Schema，并以迭代方式遍历树。

参见[共享示例](examples/tree.json)和[最小示例](examples/minimal-tree.json)。

## Graph 数据格式 v1

有向图、无向图和 DAG 共享同一份 [Graph JSON Schema](schemas/graph.schema.json)：

```json
{
  "directed": true,
  "nodes": [
    { "id": "source", "label": "Source" },
    { "id": "build", "label": "Build" },
    { "id": "test", "label": "Test" }
  ],
  "edges": [
    { "source": "source", "target": "build" },
    { "source": "source", "target": "test" },
    { "source": "build", "target": "test", "label": "requires" }
  ]
}
```

`directed` 必填，表达边是否具有逻辑方向。节点的 `id` 必须是全图唯一的非空字符串，`label` 可选，默认使用 ID。边通过 `source`、`target` 引用已有节点，可选 `label`、有限数值 `weight` 和 `attributes`；节点和图本身也可通过 `attributes` 保存领域元数据。边权重目前仅用于详细信息，不控制布局或样式。坐标、颜色和未知字段会被拒绝。

- `digraph.html` 要求 `directed: true`，支持环、自环和双向边；双向边使用不同曲线路径，边末端显示箭头。
- `graph.html` 要求 `directed: false`，不显示箭头。交换 `source`、`target` 仍表示同一条无向边。
- `dag.html` 要求 `directed: true`，额外拒绝所有有向环，包括自环和不连通分量中的环。同一份合法 DAG JSON 也可以直接交给 `digraph.html`，获得另一种视图。

目前不支持平行边：有向图的同一有序节点对只能出现一次，无向图的同一无序节点对只能出现一次。支持孤立节点、不连通图、多个 DAG 根节点和空图。运行时在 Schema 之外检查 ID 唯一性、端点引用和 DAG 无环性；输入无效时保留上一次有效图形。

有向图和无向图通过确定性的有限次力模拟得到静态布局，不播放动画，也不提供节点拖动。不连通分量和孤立节点会紧凑排列。DAG 使用拓扑分层和交替排序降低交叉，所有箭头始终指向更后的层；这是精简的分层算法，不保证任意图都无交叉。切换主题或调整窗口时复用布局。参见[有向图](examples/digraph.json)、[无向图](examples/graph.json)和 [DAG](examples/dag.json) 示例。

嵌入时，将同一份 Graph 对象赋给对应元素：

```html
<script src="./structviz.js"></script>
<structviz-dag id="dependencies" style="height: 400px"></structviz-dag>
<script>
  const dependencies = document.getElementById('dependencies');
  dependencies.config = { direction: 'right' };
  dependencies.data = {
    directed: true,
    nodes: [{ id: 'source' }, { id: 'build' }],
    edges: [{ source: 'source', target: 'build' }]
  };
</script>
```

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

渲染器默认跟随系统的深色或浅色偏好；系统模式变化时，已打开的渲染器会自动更新，不增加界面控件。每次导入都会与当前模式的默认主题（[浅色](themes/default.json)、[深色](themes/dark.json)）合并，包括嵌套的 `tree` 和 `graph` 属性。自定义属性优先生效，并在系统模式变化后继续保留；导入 `{}` 可清除自定义覆盖，恢复自动配色。

新主题会替换上一次自定义覆盖，而不是不断叠加；调色板数组则整体替换默认数组。所有渲染器接受相同的 [Theme Schema](schemas/theme.schema.json)，其中 `tree.linkColor` 和 `tree.linkWidth` 仅供 Tree Diagram 使用；三个图视图通过 `graph.edgeColor` 和 `graph.edgeWidth` 控制边的颜色和宽度。显式加载深色主题后，其颜色在两种系统模式下都会保持。

共享属性包括 `background`、`foreground`、`muted`、`surface`、`border`、`fontFamily`、`fontSize`、`palette`、`borderRadius` 和 `gap`。颜色使用 `#RGB` 或 `#RRGGBB`；字体使用本地通用字体族：`system-ui`、`monospace`、`serif` 或 `sans-serif`。`gap` 控制 Icicle 矩形之间的视觉间隙，`borderRadius` 控制圆角。节点文字颜色根据调色板自动计算，以保证对比度。外部字体、CSS 字符串和未知属性会被拒绝。

独立文件的布局设置放在 HTML 内部，嵌入组件使用 `config` 属性，两种方式均与数据和主题分离。

## 本地数据脚本

JSON 仍是数据协议和源文件格式，构建时将各个示例包装成外部 JS 文件，使浏览器能够在 `file://` 下自动加载。例如 `examples/dag.js`：

```js
window.STRUCTVIZ_DATA = {
  "directed": true,
  "nodes": [{ "id": "A" }, { "id": "B" }],
  "edges": [{ "source": "A", "target": "B" }]
};
```

相比 JSON 只增加赋值和末尾分号，可以直接编辑，无须构建。请在脚本执行时同步赋值给 `window.STRUCTVIZ_DATA`；加载器会获取该值，并使用与 JSON 导入相同的 Schema 和数据限额校验。多个嵌入组件可以各自加载不同脚本，不会混用数据；父页面已有的 `STRUCTVIZ_DATA` 值会在加载结束后恢复。

这类文件作为普通脚本执行，不是 JavaScript 模块，也不是沙箱数据，只应加载可信脚本。JSON 数据大小限额在执行后检查，不限制脚本下载量和执行过程。文件缺失、未赋值、脚本出错或数据无效均会显示错误。纯 JSON 拖拽、粘贴及 HTTP(S) JSON URL 仍然支持；拖入 JS 文件不会执行。主题仍采用独立 JSON，不使用数据包装。

## 配置 HTML

用文本编辑器打开自己的任意 Renderer HTML，在文件顶部找到 **EDIT RENDERER SETTINGS HERE**，修改下面的 JSON 配置块：

```html
<script id="structviz-config" type="application/json">
{
  "direction": "down",
  "sizing": "weight",
  "dataUrl": "examples/tree.js",
  "themeUrl": null
}
</script>
```

例如，将 `"direction": "down"` 改为 `"direction": "right"`，即可改成从左到右布局。保存 HTML 后，用浏览器打开或刷新即可，无须构建或安装依赖。配置块使用 JSON，请保留双引号，不要加入注释或末尾逗号。无效值和未知配置项会给出明确错误。地址栏参数不参与渲染器配置。

| 配置项 | 取值与行为 |
| --- | --- |
| `direction` | Tree 和 DAG：`down`（默认）将深度/层级向下展开，`right` 向右展开。普通图视图则交换布局坐标轴。 |
| `sizing` | Icicle：`weight`（默认）或 `leaves`。其他视图接受该配置但不使用它。 |
| `dataUrl` | 发布 HTML 默认为 `examples/<renderer>.js`。`.js` URL 从本地或 HTTP(S) 加载数据脚本；其他 URL 通过 HTTP(S) 加载 JSON。设为 `null` 可关闭自动加载，没有内嵌数据回退。 |
| `themeUrl` | `null`（默认），或相对/绝对 HTTP(S) 主题 JSON URL。没有自定义覆盖时跟随系统深浅模式。 |

数据和主题仍保存在各自的文件里；`dataUrl` 和 `themeUrl` 只是引用，不用于内嵌对象。离线自动加载采用 JS 数据文件；手动加载时，将两者设为 `null`，拖入或粘贴 JSON 数据，按住 Shift 拖入主题。这些手动导入只对当前页面会话有效，刷新后需要重新导入；保存到 HTML 的配置则会保留。

上面的配置示例对应 `tree.html`，其他发布 HTML 默认采用各自同名的示例路径。嵌入组件的 `dataUrl` 默认仍为 `null`。

通过 HTTP(S) 托管时，也可以在同一个配置块中引用独立 JSON 文件，自动加载：

```json
{
  "direction": "right",
  "sizing": "leaves",
  "dataUrl": "examples/tree.json",
  "themeUrl": "themes/dark.json"
}
```

相对 URL 以 HTML 的 URL 为基准解析。浏览器**不允许任意访问本地文件系统**，`file://` 页面无法自动读取旁边的 `tree.json`，请使用外部 JS 包装或拖拽、粘贴。HTTP(S) 请求仍受 CORS 限制，从本地 HTML 发起请求也一样。可以使用 GitHub Pages 或其他静态 HTTP 服务同时托管 HTML 与 JSON，无须后端。渲染器默认即可用于 iframe 嵌入，错误提示始终可见。

发布目录中的 `examples/tree.js`（Tree Diagram）和 `examples/icicle.js`（Icicle Plot）包含相同的树数据；其他视图使用对应的 `examples/<renderer>.js`。若改用上面的 HTTP(S) JSON 配置，需要另行托管对应的 JSON 和主题文件，构建不会将它们复制到发布目录。

构建会在每个独立 HTML 中保留这个可编辑配置块。开发者可修改 `src/shell.html` 来调整共享配置，构建脚本会将数据 URL 占位符替换为各个 Renderer 的示例路径。运行 `npm run build` 会重新生成 `dist/`，覆盖直接在生成 HTML 中做的修改。

## 渲染限制

- 每个 JSON 输入最大 **10 MiB**；每棵树最多 **20,000 个节点**，根到叶的深度最多 **256 条边**。这些是当前实现的操作限额，不是 Schema 限制。
- Graph 和 DAG 最多 **1,000 个节点**、**5,000 条边**。力导向布局采用两两斥力和有限迭代，因此设置明确限额以约束浏览器计算量。超过 150 个节点时省略节点标签，超过 120 条边时省略边标签，但保留完整悬停提示。边标签无法避开节点或已有标签时也会省略。密集图仍可能存在重叠。
- 校验、权重汇总和布局采用迭代遍历，为每个可见节点创建 SVG 元素。过窄的 Icicle 单元格和密集树层会省略标签，但保留浏览器原生悬停提示。大型 SVG 仍可能较慢；Canvas、WebGL 和虚拟化不属于第一阶段范围。
- 整个窗口作为画布，保留 24px 边距；宽度不超过 600px 时减为 12px。图形在各方向上分别处理：能放下时居中，放不下时从起始边距开始滚动查看，不通过缩小文字强行塞入窗口。
- Icicle 在 `down` 模式下利用可用宽度，在 `right` 模式下利用可用高度，深度方向每层固定为 64px。Tree Diagram 保持自然节点间距，不强行拉伸铺满窗口。窗口变化时重新定位，保留子节点顺序；测量图形尺寸时也计入文字，避免边缘标签被裁切。
- 需要支持 ES2022、SVG 和 ResizeObserver 的现代浏览器。自动化集成测试覆盖 Chromium；其他浏览器仍需进一步验证兼容性。

## 开发

使用 **Node.js 22 或更高版本**和 npm：

```sh
npm ci
npm run check
```

`check` 执行核心测试，发布目录包含五个独立 Renderer、一个组件脚本和独立的数据示例：

```text
dist/
├── icicle.html
├── tree.html
├── digraph.html
├── graph.html
├── dag.html
├── structviz.js
└── examples/
    ├── icicle.js
    ├── tree.js
    ├── digraph.js
    ├── graph.js
    └── dag.js
```

构建将 JavaScript、依赖、CSS、默认主题和许可声明内嵌到运行产物中。编译成功后会替换 `dist/` 并清除旧产物，请将自己的数据和主题文件放在这个生成目录之外。源示例仍为 JSON：共享的 `examples/tree.json` 生成两个树视图的数据脚本，图示例生成各自同名脚本，均放在 `dist/examples/`。数据保存在这些外部脚本中，不打包进 Renderer HTML 或 `structviz.js`。其他示例、主题、Schema 和项目许可证保留在仓库原目录，不生成导航页。`structviz.js` 提供五个嵌入自定义元素，无须额外样式或运行时文件。生成文件和依赖目录由 Git 忽略。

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

浏览器测试覆盖所有渲染器作为独立离线 `file://` 页面打开，检查页面中没有应用控件，并验证拖拽、粘贴、Shift 拖入主题、不安全文本、校验失败、配置的 HTTP URL 加载、过期请求处理、5,000 节点树渲染和移动端尺寸；同时验证深浅模式实时切换、自定义覆盖保留、两份 README 的图片选择，以及两种布局方向和滚动边界。图视图还验证箭头、双向边、自环、DAG 环错误、空图、外部示例、图主题和深层 DAG。数据脚本测试还覆盖离线自动加载、文件缺失、无效或非 JSON 数据、语法和运行错误、并行实例、父页面全局变量恢复及过期导入。配置测试会直接修改独立 HTML 文件，并确认地址栏参数不生效。测试仅为 HTTP 场景启动临时本机回环服务器。将 `STRUCTVIZ_SCREENSHOT_DIR` 设置为已存在的目录，可保存截图。

嵌入测试覆盖 iframe 尺寸、本地离线组件、注册前赋值、多实例独立性、父页面样式与输入隔离、属性实时更新、隐藏元素、移除后重挂载，以及请求取消。

开发依赖保持精简：[Ajv](https://ajv.js.org/) 校验共享 Schema，[esbuild](https://esbuild.github.io/) 打包各个渲染器，[Playwright](https://playwright.dev/) 驱动浏览器验证。核心测试使用 Node 内置测试运行器。最终用户不需要安装依赖，项目也不使用前端框架。

```text
src/core/              共享加载、配置、校验、主题与 SVG 模块
src/renderers/         Tree、Icicle、Graph 和 DAG 的纯布局函数
src/embed.js           复用共享渲染器的嵌入组件
src/shell.html         极简图形页面
src/index.html         导航模板（不发布）
schemas/               可移植的 JSON Schema 协议
themes/                默认主题与示例主题
examples/              共享逻辑数据
scripts/build.mjs      独立 HTML 构建脚本
tests/                 核心测试与浏览器测试
dist/                  生成的发布文件与 GitHub Pages 内容
```

新增兼容 Tree 的渲染器时，应复用 Tree Schema、标准化后的树、加载器和主题。布局函数直接放在 `src/renderers/` 下，简短的启动入口由构建脚本生成。新增渲染器时接入绘图逻辑并添加构建目标，不要仅因同一结构采用不同视图而另建数据格式。

## GitHub Pages

**Verify** 工作流会测试改动，并将 `dist/` 上传为可下载的构建产物。发布时，先在仓库 Pages 设置中将来源选为 **GitHub Actions**，然后手动运行 **Publish GitHub Pages** 工作流。它会构建并验证项目，上传并部署 `dist/`，包括外部示例数据脚本。访问已发布站点的 `/icicle.html` 或 `/tree.html`，不生成根目录的 `index.html`；如配置了自己的 JSON 来源地址，需要另行托管对应文件。在手动运行该工作流之前不会部署。各个渲染器从已发布站点下载后，也可以独立打开使用。

## 许可证

[MIT](LICENSE)。项目和打包依赖的许可声明内嵌在所有独立 HTML 及 `structviz.js` 中。

## 仓库结构

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/repository-icicle-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/repository-icicle.svg">
  <img alt="Git 追踪文件的 Icicle 图" src="docs/assets/repository-icicle.svg">
</picture>

基于 `git ls-files` 生成的快照，宽度按文件数量计算，而非文件大小。
图片会根据查看时的主题选择深色或浅色配色。
[Tree JSON](examples/repository-tree.json) · 使用 `npm run docs:repo` 重新生成。
