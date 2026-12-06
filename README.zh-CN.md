# StructViz

[English](README.md) | 简体中文

**One structure. Many perspectives.**

**一种结构，多种视角。**

一个小巧、开源的声明式数据结构可视化工具集。提供 JSON，打开 HTML 文件即可查看。
查看图形的最终用户无须安装依赖、启动服务器，也不需要 CDN 或远程运行时。

- **Data（数据）**描述结构是什么。
- **Renderer（渲染器）**决定如何观察结构。
- **Theme（主题）**决定结构的视觉外观。

目前支持 **Icicle Plot（冰柱图）**、**Tree Diagram（树形图）**、**有向图**、**无向图**、**DAG（有向无环图）**和 **Venn Diagram（文氏图）**，均采用 SVG 渲染。树和图视图共享顶点与边的数据格式；Venn 使用声明元素与其上集合的 Set Family 数据。各视图校验所需的结构条件。其他数据结构属于后续计划，详见[项目范围](docs/PROJECT.md)。

| 视图 | 独立文件 | 嵌入元素 | 根目录 `examples/` 中的示例 |
| --- | --- | --- | --- |
| Icicle | `rooted-tree-icicle.html` | `<structviz-icicle>` | `rooted-tree.js` |
| Tree | `rooted-tree-tree.html` | `<structviz-tree>` | `rooted-tree.js` |
| 有向图 | `digraph-force-directed.html` | `<structviz-digraph>` | `digraph.js` |
| 无向图 | `graph-force-directed.html` | `<structviz-graph>` | `graph.js` |
| 分层 DAG | `dag-layered.html` | `<structviz-dag>` | `dag.js` |
| Venn | `set-family-venn.html` | `<structviz-venn>` | `set-family.js` |

下载并解压仓库后打开 `./index.html`，页面会随机选择一个数据类型及其允许的可视化方式并立即渲染，也可手动切换，所有查看与切换都在当前页面完成。展示页支持离线使用和窄屏布局，初始化时读取系统主题，之后通过按钮切换深浅色。根目录入口引用 `dist/` 中的组件和根目录 `examples/` 中的数据。根目录展示页与整个 `dist/` 一样纳入 Git，每次构建都会重新生成。

独立 HTML 按 `<数据类型>-<可视化名字>.html` 命名，前缀只取支持范围最大的结构。例如有向图力导向视图也接受 DAG 和有根树，因此使用 `digraph`；分层 DAG 视图要求无环，因此使用 `dag`。Tree 和 Icicle 都要求有根树，使用 `rooted-tree`。嵌入元素名称见上表。

可以直接打开独立 HTML，也可以使用 `structviz.js` 提供的嵌入组件。两种用法复用同一套渲染、校验、主题和布局代码。

## 打开渲染器

在 GitHub 点击 **Code → Download ZIP** 下载仓库并解压。仓库内的 `dist/` 已构建好，无须安装 Node.js、npm 或自行构建。打开 `./index.html`，页面会随机选择一个 **Data type（数据类型）**，再从该类型允许的 **Visualization（可视化）** 中随机选择一个并立即渲染。两个下拉框只包含实际选项，没有空白提示项，也可手动切换。切换数据类型时会更新可选范围、随机选择一个可用视图并立即渲染。页面只创建一个可视化组件，使用所选数据类型在根目录 `examples/` 中的示例；每次选择可视化都会重新加载该类型的标准示例。

| 数据类型 | 可选可视化 |
| --- | --- |
| 有根树 | Icicle、Tree、分层 DAG、有向力导向图、无向力导向图 |
| DAG | 分层 DAG、有向力导向图、无向力导向图 |
| 有向图 | 有向力导向图 |
| 无向图 | 无向力导向图 |
| 集合族 | Venn |

可选范围按无需转换即可支持该结构的视图限定；导入数据仍须通过渲染器校验和资源限额检查。**Transpose（转置）** 将当前图形在 `down` 和 `right` 之间切换，保留已导入的数据、主题及其他设置。**Dark mode（深色模式）** 统一切换页面和当前图形的深浅色。方向与深浅色设置会沿用到新选择的视图。标题为普通文字，查看与切换均在当前页面完成。桌面端左侧为渲染区域，右侧为 300px 宽的操作栏，集中放置数据类型、可视化选择、转置及深浅色切换。渲染区域利用可用视口高度，较大图形在内部滚动。屏幕宽度不超过 800px 时，操作栏排列在图形上方。两种布局均支持本地离线打开。每次打开时只读取一次系统主题，之后不跟随系统变化；刷新后重新随机选择数据类型和可视化，并重新读取系统主题。

直接使用解压后 `dist/` 目录中的各个 Renderer HTML。双击 HTML 即可自动加载按数据结构命名的外部脚本：Tree 和 Icicle 共用 `../examples/rooted-tree.js`，DAG 使用 `../examples/dag.js`，无须服务器。复制 `dist/` 时，也要将根目录 `examples/` 放在它旁边，或将 `dataUrl` 改为自己的数据脚本。默认主题已内嵌，数据仍独立存放。也可以单独复制 HTML 到任意目录，将 `dataUrl` 设为 `null`，然后拖入 JS 数据脚本或粘贴 JSON。

渲染器页面只显示图形，不包含工具栏、侧栏、表单或节点选择控件。

- 将本地 `.js` 数据脚本（与 `dataUrl` 格式相同，包括 `examples/*.js`）直接拖入图形页面；也可使用 Ctrl+V / Cmd+V 直接粘贴 JSON。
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
  plot.data = {
    vertices: [{ id: 'root' }, { id: 'A' }, { id: 'B' }],
    edges: [{ "source": 'root', "target": 'A' }, { "source": 'root', "target": 'B' }]
  };
  plot.theme = { fontSize: 14 };
</script>
```

其他视图使用上表对应的元素名称。同一页面只需加载一次脚本，即可放置多个实例。普通脚本已打包 CSS 和依赖，可在本地 HTML 中离线使用，父页面不需要框架或构建流程。仓库提供了[完整示例](examples/embedded.html)，下载并解压仓库后直接打开 `examples/embedded.html` 即可，它引用 `../dist/structviz.js`。这个集成示例页面不会复制到发布目录。

| 属性 | 行为 |
| --- | --- |
| `data` | 对应视图兼容的顶点与边数据或 Set Family 对象。重新赋值会更新图形，赋值为 `null` 会清空图形。 |
| `theme` | 部分 Theme 对象。赋值为 `{}` 恢复当前配色模式的默认值。 |
| `config` | 与下文独立 HTML 相同的配置项。每次赋值替换配置，省略项采用默认值。 |
| `error` | 只读：当前校验或加载错误 `Error`，没有错误时为 `null`。 |

组件初始为空，直到传入数据或配置的来源加载完成。各实例有独立状态和 Shadow DOM，样式、错误提示、拖拽和粘贴只影响对应组件。先点击或通过 Tab 聚焦组件，再粘贴数据；父页面的文本输入不受影响。无效更新会保留上一次有效图形，并发出冒泡的 `structviz-error` 事件，详情位于 `detail.source` 和 `detail.message`。仅修改对象内部字段不会触发重绘，修改后需要重新给属性赋值。

父页面通过普通 CSS 决定组件宽高，默认高度为 360px；尺寸变化时会按可用空间重新布局。移除组件会清理监听器、尺寸观察和待完成请求，重新插入后恢复渲染。`dataUrl` 和 `themeUrl` 相对父页面解析；数据脚本支持本地文件和 HTTP(S)，纯 JSON 数据及主题 URL 要求 HTTP(S)，与独立 HTML 一致。

也可以通过 iframe 嵌入不作修改的独立文件：

```html
<iframe src="./rooted-tree-icicle.html" title="Icicle plot"
  style="display: block; width: 100%; height: 400px; border: 0;"></iframe>
```

## 数据格式 v4

五个树和图 Renderer 统一使用 `vertices` / `edges` 声明方式，JSON 与外部 JS 包装中的数据结构完全相同：

```json
{
  "vertices": [
    { "id": "root", "label": "Root" },
    { "id": "A", "label": "Alpha", "weight": 3 },
    { "id": "B", "weight": 1, "attributes": { "category": "example" } }
  ],
  "edges": [
    { "source": "root", "target": "A" },
    { "source": "root", "target": "B" }
  ]
}
```

| 属性 | 含义 |
| --- | --- |
| `vertices` | 必填顶点数组，每个顶点的非空字符串 ID 必须全局唯一。 |
| `edges` | 必填边对象数组，每项包含 `source`、`target` 和可选的其他边属性。 |
| `attributes` | 可选的整体领域元数据。 |

顶点支持 `id`、可选的纯文本 `label`（默认使用 ID）、有限非负 `weight` 及 `attributes`。每条边使用一个对象，包含必需的 `source`、`target`，以及可选的纯文本 `label`、有限数值 `weight` 和领域元数据 `attributes`：

```json
{
  "vertices": [{ "id": "A" }, { "id": "B" }],
  "edges": [
    { "source": "A", "target": "B", "label": "requires", "weight": 2,
      "attributes": { "category": "dependency" } }
  ]
}
```

端点和其他边属性放在同一个对象中，调整边顺序时会一起移动，不再使用独立的下标属性表。边权重仅用于详细信息；自定义领域元数据放在该边自己的 `attributes` 中。方向仍由 Renderer 解释，不加入 `directed` 数据字段。颜色、坐标、字体及布局配置不属于数据，未知字段会被拒绝。

[共享 Schema](schemas/graph.schema.json) 描述统一声明格式；[Tree Schema](schemas/tree.schema.json) 引用共享 Schema，并要求非空顶点集合，外部校验 Tree 时需注册两份 Schema。运行时再检查 ID 唯一性、顶点引用、重复边及各 Renderer 所需的结构条件。暂不支持平行边：有向视图的同一有序顶点对、无向视图的同一无序顶点对均只能出现一次。

迁移旧声明时，移除 `root` 和 `directed`，将嵌套 `children` 展开为 `vertices` 和 `edges`，将 `nodes` 改为 `vertices`。二元数组边改为 `{ "source": "A", "target": "B" }`，原来对应下标的 `edgeAttributes` 内容合并进该边对象。不再接受二元数组或独立的下标属性表。JS 赋值包装、文件名和主题格式不变，也不增加按 Renderer 命名的类型字段。

## Set Family 数据 v1 与 Venn Diagram

Set Family 声明有限的元素全集 `elements`，以及这些元素上的具名集合 `sets`。它使用独立于顶点与边的数据协议：

```json
{
  "elements": [
    { "id": "a", "label": "Alpha" },
    { "id": "b", "label": "Beta" },
    { "id": "c" },
    { "id": "outside" }
  ],
  "sets": [
    { "id": "A", "label": "First", "members": ["a", "b"] },
    { "id": "B", "label": "Second", "members": ["b", "c"] }
  ]
}
```

元素 ID 和集合 ID 分别要求非空且唯一，两者属于不同命名空间。元素和集合均可声明纯文本 `label`（默认使用 ID）及 `attributes` 对象，整体也可带 `attributes`。每个集合必须声明 `members` 数组，引用已声明的元素 ID；未知引用和重复成员会被拒绝。允许空集、ID 不同但成员相同的集合、没有集合及空的元素全集。元素可属于任意多个集合，也可不属于任何集合。数组顺序决定集合配色及相同归属区域内的元素排列。坐标、颜色和未知字段会被拒绝。参见 [Set Family Schema](schemas/set-family.schema.json) 和[三集合示例](examples/set-family.js)。

打开 `dist/set-family-venn.html`，或将上述对象赋给 `<structviz-venn>` 的 `data` 属性。在展示页选择集合族和 Venn 即可查看其示例，沿用拖拽、粘贴、外部数据脚本、主题、保留有效图形的错误处理和嵌入机制。独立文件默认加载 `../examples/set-family.js`。

Venn 支持 **0–3 个集合**。声明的元素构成隐含的全集，重叠的等大圆分别表示集合；每个元素恰好出现一次，放在与其归属完全一致的区域内。不属于任何集合的元素放在圆外。集合名称和成员数量通过悬停查看，元素悬停信息包含完整标签、ID 和所属集合。即使某些区域没有元素，也保留所有布尔区域，包括不相交、嵌套、相同及空集合的情形。这是示意性的 Venn Diagram，**区域面积不表示元素数量**，不按数据拟合成 Euler Diagram。密集区域会扩展画布，使用原生滚动查看；标签按实际字体宽度适配，完整文字保留在悬停信息中。转置会移动集合圆和归属区域，文字保持水平。`sizing` 不影响 Venn。元素标签与其他视图统一采用透明、按背景对比度选色的文字。

Set Family 标准化本身支持最多 1,000 个元素、64 个集合和总计 5,000 条成员关系，与 Venn 的三集合限制独立。这些是实现限制，不属于 Schema 约束。Venn 对超过三个集合的数据明确报错，并保留上一次有效图形。共享的 10 MiB 输入限制同样适用。现有顶点与边 v4 协议及相关视图保持兼容。

## Renderer 兼容性

| Renderer | 除共享格式外的要求 |
| --- | --- |
| `rooted-tree-tree.html`、`rooted-tree-icicle.html` | 将 source 到 target 的连接解释为父到子的边，要求非空有根树：连通、无环，恰有一个无父节点顶点，其余顶点恰有一个父节点。 |
| `dag-layered.html` | 将 `source` → `target` 解释为有向边，拒绝有向环；允许多个根和汇合节点。 |
| `digraph-force-directed.html` | 将 `source` → `target` 解释为有向边，允许环、自环和双向边。 |
| `graph-force-directed.html` | 将 `source` — `target` 解释为无向边，忽略端点顺序；允许环和自环。 |
| `set-family-venn.html` | 使用独立的 Set Family 数据，最多三个集合。 |

同一份 Tree 数据文件可直接用于五个 Renderer，受各自的资源限额约束。同一组边可以按有向或无向方式查看，兼容性取决于实际结构，不取决于文件名。Graph 将 `{ "source": "A", "target": "B" }` 和 `{ "source": "B", "target": "A" }` 视为重复边，因此包含双向边的 Digraph 数据需先去除重复连接再用于无向视图。普通 Graph/DAG 视图允许空图和不连通图，Tree 视图则要求连通且只有一个根。

Tree 从唯一没有入边的顶点推断根，不接受 `root` 字段。无向 Graph 视图中的连通无环图就是无根树，不指定根节点。DAG 仍可能包含汇合或多个无父节点顶点，不能仅凭无环就判定为有根树。`source` 相同的边在 `edges` 中的相对顺序决定子节点顺序，与 `vertices` 的排列及其他边的位置无关。内部顶点不能声明 `weight`，其总权重由后代叶顶点汇总，整棵树的总权重必须为正且有限；叶顶点权重默认 1。Icicle 默认按权重计算，也可通过 `"sizing": "leaves"` 按叶顶点数量计算。零权重叶顶点可以通过叶数量模式或 Tree Diagram 查看。其他图视图保留顶点权重，但不用于布局。标准化过程不修改源数据。

普通图视图采用确定性的有限次力模拟，并紧凑排列不连通分量；DAG 采用拓扑分层和交替排序，箭头始终指向后面的层。这些布局均为静态，密集图仍可能重叠，也不保证消除所有交叉。主题和窗口变化时复用布局，输入无效时保留上一次有效图形。

参见 [Tree](examples/rooted-tree.js)、[最小 Tree](examples/minimal-tree.json)、[Digraph](examples/digraph.js)、[Graph](examples/graph.js) 和 [DAG](examples/dag.js) 源示例；嵌入元素通过 `data` 属性接收同一个对象。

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

浅色模式采用纯白背景、黑色文字，深色模式采用纯黑背景、白色文字。连线使用柔和的中性灰，边框减弱，辅助表面保持中性色；节点采用红、蓝、黄、紫、绿、橙、青七种柔和的离散光谱色。以冷暖交错的排列拉开相邻分支和节点的差异，同时保持克制的饱和度，深色使用相同顺序的柔和提亮版本；所有图形标签统一采用无背景框、无描边或光晕的文字，按所在背景的对比度选择纯黑或纯白：Icicle 使用色块填充色，Tree、Graph 和 DAG（含边标签）使用画布背景，Venn 使用所属圆按透明度与绘制顺序合成后的颜色。标签颜色由背景决定，不受 `foreground` 或 `muted` 直接指定，自定义主题同样适用；当两种模式下的背景都较亮时，字色可以保持不变。展示页和 README 仓库图同步使用这套默认风格。

Tree 和 Icicle 按深度优先的前序遍历逐节点轮换调色板，子节点顺序由出边声明顺序决定。后代不再继承固定的一级分支颜色，调色板用尽后循环复用；两个视图对同一节点使用相同颜色，不受顶点数组顺序、布局方向和尺寸计算方式影响。

独立渲染器和嵌入组件默认采用 `colorScheme: "system"`，自动跟随系统的深浅色偏好；也可设置 `light` 或 `dark` 固定模式。展示页每次打开时只读取一次系统主题，之后通过 Dark mode 按钮手动切换。每次导入都会与当前模式的默认主题（[浅色](themes/default.json)、[深色](themes/dark.json)）合并，包括嵌套的 `tree` 和 `graph` 属性。自定义属性优先生效，并在系统模式变化后继续保留；导入 `{}` 可清除自定义覆盖，恢复当前配色模式的默认值。

新主题会替换上一次自定义覆盖，而不是不断叠加；调色板数组则整体替换默认数组。所有渲染器接受相同的 [Theme Schema](schemas/theme.schema.json)，其中 `tree.linkColor` 和 `tree.linkWidth` 仅供 Tree Diagram 使用；三个图视图通过 `graph.edgeColor` 和 `graph.edgeWidth` 控制边的颜色和宽度。显式加载深色主题后，其颜色在两种系统模式下都会保持。

共享属性包括 `background`、`foreground`、`muted`、`surface`、`border`、`fontFamily`、`fontSize`、`palette`、`borderRadius` 和 `gap`。颜色使用 `#RGB` 或 `#RRGGBB`；字体使用本地通用字体族：`system-ui`、`monospace`、`serif` 或 `sans-serif`。`gap` 控制 Icicle 矩形之间的视觉间隙，`borderRadius` 控制圆角。`foreground` 和 `muted` 保留为界面颜色；图形标签按所在背景自动选择黑字或白字。外部字体、CSS 字符串和未知属性会被拒绝。

独立文件的布局设置放在 HTML 内部，嵌入组件使用 `config` 属性，两种方式均与数据和主题分离。

## 本地数据脚本

JSON 仍是数据协议。默认示例直接以 JS 文件维护在根目录 `examples/` 中，使浏览器能够在 `file://` 下自动加载。每份数据只保留一个源文件，构建不会生成或复制示例。例如 `examples/dag.js`：

```js
window.STRUCTVIZ_DATA = {
  "vertices": [{ "id": "A" }, { "id": "B" }],
  "edges": [{ "source": "A", "target": "B" }]
};
```

相比 JSON 只增加赋值和末尾分号，可以直接编辑，无须构建。请在脚本执行时同步赋值给 `window.STRUCTVIZ_DATA`；加载器会获取该值，并使用与 JSON 导入相同的 Schema 和数据限额校验。多个嵌入组件可以各自加载不同脚本，不会混用数据；父页面已有的 `STRUCTVIZ_DATA` 值会在加载结束后恢复。

这类文件作为普通脚本执行，不是 JavaScript 模块，也不是沙箱数据，只应加载可信脚本。JSON 数据大小限额在执行后检查，不限制脚本下载量和执行过程。文件缺失、未赋值、脚本出错或数据无效均会显示错误。仍支持粘贴 JSON 及 HTTP(S) JSON URL。数据文件拖拽仅接受 `.js`，JSON 及其他文件类型会被拒绝。拖入的 `.js` 文件使用与 `dataUrl` 相同的加载器执行，临时 Blob URL 在加载结束后释放。每次只能拖入一个文件，文件大小上限为 10 MiB，读取的数据也须通过原有 JSON 大小和结构校验。按住 Shift 拖入仍只加载 JSON 主题，不执行脚本。主题仍采用独立 JSON，不使用数据包装。

## 配置 HTML

用文本编辑器打开自己的任意 Renderer HTML，在文件顶部找到 **EDIT RENDERER SETTINGS HERE**，修改下面的 JSON 配置块：

```html
<script id="structviz-config" type="application/json">
{
  "direction": "down",
  "sizing": "weight",
  "dataUrl": "../examples/rooted-tree.js",
  "themeUrl": null
}
</script>
```

例如，将 `"direction": "down"` 改为 `"direction": "right"`，即可改成从左到右布局。保存 HTML 后，用浏览器打开或刷新即可，无须构建或安装依赖。配置块使用 JSON，请保留双引号，不要加入注释或末尾逗号。无效值和未知配置项会给出明确错误。地址栏参数不参与渲染器配置。

| 配置项 | 取值与行为 |
| --- | --- |
| `direction` | Tree 和 DAG：`down`（默认）将深度/层级向下展开，`right` 向右展开。普通图视图则交换布局坐标轴。 |
| `sizing` | Icicle：`weight`（默认）或 `leaves`。其他视图接受该配置但不使用它。 |
| `colorScheme` | `system`（默认）自动跟随系统变化；`light` 或 `dark` 固定模式。自定义主题属性仍优先生效。 |
| `dataUrl` | 发布 HTML 默认引用上表所列的兼容数据结构脚本。`.js` URL 从本地或 HTTP(S) 加载数据脚本；其他 URL 通过 HTTP(S) 加载 JSON。设为 `null` 可关闭自动加载，没有内嵌数据回退。 |
| `themeUrl` | `null`（默认），或相对/绝对 HTTP(S) 主题 JSON URL。没有自定义覆盖时使用配置的配色模式。 |

数据和主题仍保存在各自的文件里；`dataUrl` 和 `themeUrl` 只是引用，不用于内嵌对象。离线自动加载采用 JS 数据文件；手动加载时，将两者设为 `null`，拖入 JS 数据脚本或粘贴 JSON，按住 Shift 拖入 JSON 主题。这些手动导入只对当前页面会话有效，刷新后需要重新导入；保存到 HTML 的配置则会保留。

上面的配置示例同时适用于 `rooted-tree-tree.html` 和 `rooted-tree-icicle.html`；示例按数据结构命名，兼容的 Renderer 可以共用一份文件。嵌入组件的 `dataUrl` 默认仍为 `null`。

通过 HTTP(S) 托管时，也可以在同一个配置块中引用独立 JSON 文件，自动加载：

```json
{
  "direction": "right",
  "sizing": "leaves",
  "dataUrl": "../examples/minimal-tree.json",
  "themeUrl": "../themes/dark.json"
}
```

相对 URL 以 HTML 的 URL 为基准解析。浏览器**不允许任意访问本地文件系统**，`file://` 页面无法自动读取旁边的 `tree.json`，请使用外部 JS 包装、拖入 JS 数据脚本或粘贴 JSON。HTTP(S) 请求仍受 CORS 限制，从本地 HTML 发起请求也一样。可以使用 GitHub Pages 或其他静态 HTTP 服务同时托管 HTML 与 JSON，无须后端。渲染器默认即可用于 iframe 嵌入，错误提示始终可见。

Tree 和 Icicle 共用 `../examples/rooted-tree.js`；DAG、Digraph、Graph 分别使用 `../examples/dag.js`、`../examples/digraph.js`、`../examples/graph.js`。若改用上面的 HTTP(S) JSON 配置，需要另行托管对应的 JSON 和主题文件，构建不会将它们复制到发布目录。

构建会在每个独立 HTML 中保留这个可编辑配置块。开发者可修改 `src/shell.html` 来调整共享配置，构建脚本会将数据 URL 占位符替换为各个 Renderer 的示例路径。运行 `npm run build` 会重新生成 `dist/`，覆盖直接在生成 HTML 中做的修改。

## 渲染限制

- 每个 JSON 输入最大 **10 MiB**；每棵树最多 **20,000 个节点**，根到叶的深度最多 **256 条边**。这些是当前实现的操作限额，不是 Schema 限制。
- Graph 和 DAG 最多 **1,000 个节点**、**5,000 条边**。力导向布局采用两两斥力和有限迭代，因此设置明确限额以约束浏览器计算量。超过 150 个节点时省略节点标签，超过 120 条边时省略边标签，但保留完整悬停提示。边标签无法避开节点或已有标签时也会省略。密集图仍可能存在重叠。
- 校验、权重汇总和布局采用迭代遍历，为每个可见节点创建 SVG 元素。过窄的 Icicle 单元格和密集树层会省略标签，但保留浏览器原生悬停提示。大型 SVG 仍可能较慢；Canvas、WebGL 和虚拟化不属于第一阶段范围。
- 整个窗口作为画布，保留 24px 边距；宽度不超过 600px 时减为 12px。图形在各方向上分别处理：能放下时居中，放不下时从起始边距开始滚动查看，不通过缩小文字强行塞入窗口。
- Icicle 在 `down` 模式下利用可用宽度，在 `right` 模式下利用可用高度。内部节点每层深 64px，叶子延伸到共同边界，边界由叶子文字的实际长度加留白决定，每个叶子至少保留 64px 深度。末层不随视口剩余空间拉伸，长标签可通过滚动完整查看。向下布局时叶子标签从上到下竖排；转置后叶子向右延伸，标签横排。内部节点标签始终横排。Tree Diagram 保持自然节点间距，不强行拉伸铺满窗口。窗口变化时重新定位，保留子节点顺序；测量图形尺寸时也计入文字，避免边缘标签被裁切。
- 标签使用浏览器的实际字体测量，不再按字符数估算。Icicle 文字沿标签方向测量，受各自色块边界约束；Tree、Graph 和 DAG 根据视口宽度及相邻节点、标签的空间排版。只有空间不足时才省略，省略号本身也计入宽度，且不会拆开组合字符或连接 emoji。边标签也根据实际空隙测量和省略。
- 需要支持 ES2022、SVG、ResizeObserver 和 Intl.Segmenter 的现代浏览器。自动化集成测试覆盖 Chromium；其他浏览器仍需进一步验证兼容性。

## 开发

使用 **Node.js 22 或更高版本**和 npm：

```sh
npm ci
npm run check
```

`check` 执行核心测试，生成根目录 `index.html` 和下面的发布目录；发布目录包含六个独立 Renderer 和一个组件脚本。数据示例单独维护在根目录 `examples/` 中：

```text
dist/
├── rooted-tree-icicle.html
├── rooted-tree-tree.html
├── digraph-force-directed.html
├── graph-force-directed.html
├── dag-layered.html
├── set-family-venn.html
└── structviz.js
```

构建将 JavaScript、依赖、CSS、默认主题和许可声明内嵌到运行产物中。编译成功后会替换 `dist/` 并清除旧产物，请将自己的数据和主题文件放在这个生成目录之外。根目录 `examples/` 维护五份唯一的 JS 数据源：Tree 和 Icicle 共用 `rooted-tree.js`，其余为 `dag.js`、`digraph.js`、`graph.js` 和 `set-family.js`，文件名描述数据结构。构建不修改这些源文件，也不再生成 `dist/examples/`。数据保存在这些外部脚本中，不打包进 Renderer HTML 或 `structviz.js`。其他示例、主题、Schema 和项目许可证保留在仓库原目录。展示页复用 `structviz.js` 中的组件，加载所选数据类型的示例。`structviz.js` 提供六个嵌入自定义元素，无须额外样式或运行时文件。生成的 `dist/` 文件纳入 Git，使源码下载后即可使用。修改渲染器源码、Schema、主题或展示页模板后，请运行 `npm run build`，将更新后的 `index.html` 和 `dist/` 文件与源码改动一同提交。CI 会重新构建，并要求 `git status --porcelain -- index.html dist/` 输出为空，检查产物中是否存在改动、缺失或未纳入 Git 的文件。依赖目录仍由 Git 忽略。

浏览器测试覆盖根目录入口的离线打开和 HTTP 子路径访问。展示页仅挂载当前选中的组件，加载所选数据类型的示例。转置只更新当前实例的 `config.direction`，不重载页面或数据源。独立渲染器默认向下布局，其可编辑配置也支持向右布局。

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

浏览器测试覆盖所有渲染器作为独立离线 `file://` 页面打开，检查页面中没有应用控件，并验证 JS 数据拖拽、拒绝拖入 JSON 数据文件、粘贴、Shift 拖入 JSON 主题、不安全文本、校验失败、配置的 HTTP URL 加载、过期请求处理、5,000 节点树渲染和移动端尺寸；同时验证深浅模式实时切换、自定义覆盖保留、两份 README 的图片选择，以及两种布局方向和滚动边界。兼容性测试验证同一份 Tree JS 可用于五个视图、边属性正确保留，并拒绝旧协议。图视图还验证箭头、双向边、自环、DAG 环错误、空图、外部示例、图主题和深层 DAG。数据脚本测试还覆盖离线自动加载、文件缺失、无效或非 JSON 数据、语法和运行错误、拖入脚本的错误及资源清理、并行实例的 JS 拖入、父页面全局变量恢复及过期导入。配置测试会直接修改独立 HTML 文件，并确认地址栏参数不生效。测试仅为 HTTP 场景启动临时本机回环服务器。将 `STRUCTVIZ_SCREENSHOT_DIR` 设置为已存在的目录，可保存截图。

Icicle 检查覆盖文字自适应的紧凑末层、深度方向窗口变化时尺寸稳定，以及长标签完整显示。深层树配色检查覆盖 Tree 和 Icicle，验证超过七层后仍逐节点轮换颜色、重排顶点数组后配色不变，以及自定义单色和双色调色板。

叶子深度检查使用布局实际采用的 Canvas 测量值，并单独验证完整 SVG 标签能容纳在留白范围内；两个方向均模拟 Canvas 与 SVG 宽度不同的情况。

展示页测试覆盖本地离线和 HTTP 子路径下的选择流程：随机默认值、没有空白选项、切换类型立即渲染、各类型的可选范围、所有允许的类型与视图组合、只挂载一个可视化及替换视图，并通过固定随机数验证选择范围的两端。同时验证鼠标和键盘转置、布局恢复、组件及数据对象保留、控件切换不重载来源、导入数据和主题保留、桌面端左图右控布局、手机端上下排列、固定主题模式及刷新后重新读取系统主题。

嵌入测试覆盖 iframe 尺寸、本地离线组件、注册前赋值、多实例独立性、父页面样式与输入隔离、属性实时更新、隐藏元素、移除后重挂载，以及请求取消。

Set Family 测试覆盖 ID、成员引用、空集与相同成员集合、资源限制，以及两个方向中完整标签边界与 Venn 归属的一致性。文字样式检查覆盖所有视图、深浅色与自定义背景、黑白 Icicle 色块、透明 Venn 标签及按透明度合成的交集对比度，并确认标签没有背景框、描边或滤镜。浏览器还检查 Venn 离线自动加载、粘贴与拖拽、主题覆盖、深浅色移动端布局、1,000 个元素、无效更新保留有效状态、转置和组件重挂载。

密集 Icicle 初始化检查会连接预先赋值 5,000 个节点的组件，统计同步初始化工作：只完整绘制一次 SVG，不为隐藏的叶子标签测量字体，同时保留全部节点和根标签。

README SVG 与实时渲染的比较允许系统字体度量造成标签显示及文字包围盒差异，叶子深度也可随系统字体宽度变化；同时严格检查节点分区和各层起点、末端对齐、配色、画布边界、共同标签的样式，以及标签对比度。深浅色模式均通过模拟更高的字体度量覆盖这种差异。

开发依赖保持精简：[Ajv](https://ajv.js.org/) 校验共享 Schema，[esbuild](https://esbuild.github.io/) 打包各个渲染器，[Playwright](https://playwright.dev/) 驱动浏览器验证。核心测试使用 Node 内置测试运行器。最终用户不需要安装依赖，项目也不使用前端框架。

```text
src/core/              共享加载、配置、校验、主题与 SVG 模块
src/renderers/         Tree、Icicle、Graph、DAG 和 Venn 的纯布局函数
src/embed.js           复用共享渲染器的嵌入组件
src/shell.html         极简图形页面
src/index.html         展示页模板，生成根目录 index.html
src/gallery.js         数据类型与视图选择、转置及主题切换
schemas/               可移植的 JSON Schema 协议
themes/                默认主题与示例主题
examples/              JS 数据源、JSON 示例和嵌入示例
scripts/build.mjs      独立 HTML 构建脚本
tests/                 核心测试与浏览器测试
index.html             纳入 Git、引用 dist/ 资源的展示页入口
dist/                  纳入 Git 的 HTML 与组件脚本，引用根目录 examples/
```

新增兼容 Tree 的渲染器时，应复用 Tree Schema、标准化后的树、加载器和主题。布局函数直接放在 `src/renderers/` 下，简短的启动入口由构建脚本生成。新增渲染器时接入绘图逻辑并添加构建目标，不要仅因同一结构采用不同视图而另建数据格式。

## GitHub Pages

用户下载源码 ZIP 即可取得可直接使用的 `index.html`、`dist/` 和 `examples/` 文件，无须从 GitHub Release 或 Actions 构建产物下载。**Verify** 工作流会测试改动，并检查根目录展示页和发布目录与重新构建的结果是否一致。在 **Settings → Pages → Build and deployment** 中选择 **Deploy from a branch**，分支选 **main**，目录选 **/(root)**。GitHub Pages 直接发布仓库根目录中已提交的文件，无须自定义 Actions 部署工作流；Verify 仅负责测试和生成文件一致性检查，不部署网站。访问站点根目录的 `./index.html` 选择数据类型和可视化，或打开 `./dist/rooted-tree-icicle.html`、`./dist/dag-layered.html` 等独立 Renderer。资源路径均为相对路径，支持托管在仓库子路径下。如配置自己的 JSON 来源地址，需要另行托管对应文件。渲染器下载后若要离线自动加载数据，需将引用的 JS 数据文件保留在配置指定的相对路径；单独复制 HTML 时，可将 `dataUrl` 设为 `null`，然后拖入 JS 数据脚本或粘贴 JSON。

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
README 图片直接调用与页面和组件相同的 Icicle 渲染器导出，采用叶子数量计算宽度，视口为 1200 × 430px。叶子延伸、竖排标签和实际文字宽度计算使用同一套规则。
[Tree JSON](examples/repository-tree.json) · 使用 `npm run docs:repo` 重新生成。
此命令需要 Playwright 浏览器，可先运行 `npx playwright install chromium`，或使用已安装的 Chrome：`PLAYWRIGHT_CHANNEL=chrome npm run docs:repo`。
