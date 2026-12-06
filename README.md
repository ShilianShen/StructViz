# StructViz

English | [Chinese](README.zh-CN.md)

**One structure. Many perspectives.**

A small, open-source toolkit for declarative structure visualization. Give it JSON;
open an HTML file. No installation, server, CDN, or remote runtime is required by
the person viewing a diagram.

- **Data** describes what is.
- **Renderer** describes how to see it.
- **Theme** describes how it looks.

StructViz supports **Icicle Plot**, **Tree Diagram**, **Directed Graph**,
**Undirected Graph**, **DAG**, and **Venn Diagram**. All renderers use SVG.
Tree and graph views share one vertex-edge format; Venn uses Set Family data
declaring elements and subsets. Each renderer validates its required structure. Other structures remain
future work; see [project scope](docs/PROJECT.md).

| View | Standalone file | Embedded element | Example in root `examples/` |
| --- | --- | --- | --- |
| Icicle | `rooted-tree-icicle.html` | `<structviz-icicle>` | `rooted-tree.js` |
| Tree | `rooted-tree-tree.html` | `<structviz-tree>` | `rooted-tree.js` |
| Directed graph | `digraph-force-directed.html` | `<structviz-digraph>` | `digraph.js` |
| Undirected graph | `graph-force-directed.html` | `<structviz-graph>` | `graph.js` |
| Layered DAG | `dag-layered.html` | `<structviz-dag>` | `dag.js` |
| Venn | `set-family-venn.html` | `<structviz-venn>` | `set-family.js` |

Standalone filenames follow `<data-type>-<visualization>.html`. The prefix names
the broadest supported structure: a force-directed digraph view also accepts DAGs
and rooted trees, while the layered DAG view requires acyclic data. Tree and
Icicle require rooted trees. Embedded element names follow the table above.

Use either a standalone HTML file or the embedded components from `structviz.js`.
Both use the same rendering, validation, themes, and layout code.

## Open a renderer

Download the repository using **Code → Download ZIP** on GitHub, then extract
it. The included `dist/` directory is ready to use; no Node.js, npm, or build step
is needed. Open `./index.html` to immediately see one visualization. Each load
randomly chooses a **Data type**, then randomly chooses one of its allowed
**Visualizations**. Both selectors contain only actual options, with no empty
placeholders. You can change either selection manually. Changing the data type
updates the allowed visualizations, randomly selects one, and renders it immediately.
Only one visualization is mounted, using the chosen type's script in root
`examples/` through the component runtime in `dist/`. Choosing a visualization
loads that type's canonical example again.

| Data type | Available visualizations |
| --- | --- |
| Rooted tree | Icicle, Tree, Layered DAG, Directed force graph, Undirected force graph |
| DAG | Layered DAG, Directed force graph, Undirected force graph |
| Directed graph | Directed force graph |
| Undirected graph | Undirected force graph |
| Set family | Venn |

The choices reflect views supported by each structure without conversion;
renderer validation and resource limits still apply to imported data.
Use **Transpose** to switch the selected view between `down` and `right`, preserving
its imported data, themes, and other settings. **Dark mode** switches the page and
selected visualization together. Direction and color mode carry over to new
selections. Viewing and controls stay on the same page with plain-text headings.
On desktop, the visualization fills the left pane and the data/view selectors,
Transpose, and Dark mode are grouped in a 300 px sidebar on the right. The preview
uses the available viewport height and scrolls internally for large diagrams.
At widths of 800 px or less, controls stack above the preview. Both layouts work
offline. Each load reads the system theme once; later system changes are ignored.
Reloading randomizes both selections and reads the system theme again. The root gallery
is tracked and recreated on each build, along with `dist/`.

Open any renderer HTML in the downloaded `dist/` directory. Double-click the
HTML: it automatically loads the matching external data script named by structure,
such as `../examples/rooted-tree.js` for both Tree and Icicle or `../examples/dag.js` for DAG. No server is
needed. When copying `dist/`, also copy root `examples/` beside it, or edit
`dataUrl` to point to your own data script. Default themes are embedded and work
offline; data is not embedded. You may copy an HTML alone, set `dataUrl` to `null`,
and drop a JS data script or paste JSON instead.

The renderer page shows only the visualization, with no toolbar, sidebar, forms,
or node selection controls.

- Drop a local `.js` data script (the same format as `dataUrl`, including
  `examples/*.js`) onto the diagram. Paste JSON directly into
  the page using Ctrl+V / Cmd+V.
- Hold **Shift** while dropping a JSON file to load it as a theme. Drop `{}` as a
  theme to restore the default. Filenames do not determine file meaning.
- Edit the clearly marked configuration block near the top of the HTML to set
  direction, sizing, and data/theme source URLs, as shown below.
- Hover a node or edge for its full label and structural details. Large diagrams scroll
  naturally inside the page.

Invalid input shows an error and preserves the last valid diagram. File pickers,
import dialogs, search, branch focus, zoom controls, and export buttons are deferred.

Local file contents stay in the browser. The application has no analytics.
URL loading only requests the configured sources. JSON requests omit cookies and
referrers. Data scripts run as classic JavaScript; load only scripts you trust.
Remote data scripts use anonymous CORS, and remote JSON also requires CORS permission.

## Embed in another HTML page

Copy `dist/structviz.js` alongside your page, then use a custom element:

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

Use the element names in the table above for other views. Load the script once for any number of
instances. The classic script bundles its CSS and dependencies and works offline,
including on local HTML pages. No framework or build is needed by the embedding
page. A complete [example](examples/embedded.html) stays in the repository; after
downloading and extracting the repository, open `examples/embedded.html` directly.
It references
`../dist/structviz.js`. This integration page is not copied into the distribution.

| Property | Behavior |
| --- | --- |
| `data` | A compatible vertex-edge or Set Family data object. Assign new data to redraw; `null` clears the drawing. |
| `theme` | A partial Theme object. Assign `{}` to restore the configured color scheme's defaults. |
| `config` | The same settings as the standalone HTML config below. Assignments replace the config; omitted keys use defaults. |
| `error` | Read-only: the current validation/loading `Error`, or `null`. |

Components start empty until data is assigned or a configured source loads. Each
instance has its own state and Shadow DOM; styles, errors, drop, and paste handling
stay local to it. Click or Tab into a component before pasting data. Parent text
inputs keep their normal behavior. Invalid updates retain the last valid drawing
and emit a bubbling `structviz-error` event with `detail.source` and
`detail.message`. Mutating an object alone does not redraw it; assign the property
again after changing it.

The parent page controls each element's width and height through normal CSS; the
default height is 360 px. Resizing relays the available space to the shared layout.
Removing an element releases its listeners, observers, and pending requests;
reinserting it restores rendering. `dataUrl` and `themeUrl` resolve against the
parent page. Data scripts work from local files or HTTP(S); plain JSON data and
theme URLs require HTTP(S), just as in standalone files.

You can also embed an unchanged standalone file with an iframe:

```html
<iframe src="./rooted-tree-icicle.html" title="Icicle plot"
  style="display: block; width: 100%; height: 400px; border: 0;"></iframe>
```

## Data format v4

The five tree and graph renderers use the same `vertices` / `edges` declaration, in JSON or inside
an external JS wrapper:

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

| Property | Meaning |
| --- | --- |
| `vertices` | Required array of vertices with globally unique, nonempty string IDs. |
| `edges` | Required array of objects with `source`, `target`, and optional edge properties. |
| `attributes` | Optional domain metadata on the whole structure. |

Vertices accept `id`, optional plain-text `label` (defaults to ID), optional finite
nonnegative `weight`, and optional `attributes`. Every edge is one object containing
required `source` and `target` IDs, optional plain-text `label`, optional finite
numeric `weight`, and optional domain `attributes`:

```json
{
  "vertices": [{ "id": "A" }, { "id": "B" }],
  "edges": [
    { "source": "A", "target": "B", "label": "requires", "weight": 2,
      "attributes": { "category": "dependency" } }
  ]
}
```

Endpoint references and edge properties stay together when reordering edges.
There is no separate indexed edge-attribute map. Edge weights are informational;
custom domain metadata belongs in the edge's own `attributes` object. Direction
is interpreted by the renderer, not a `directed` data field. No colors,
coordinates, fonts, or layout settings belong in data; unknown keys are rejected.

The [shared schema](schemas/graph.schema.json) describes the declaration. The
[Tree schema](schemas/tree.schema.json) references it and adds a nonempty vertex
requirement; register both schemas when validating Tree data externally.
Runtime checks add unique IDs, valid references, duplicate-edge checks, and the
structural requirements of the selected renderer. Parallel edges are rejected:
one edge per ordered pair in directed views or unordered pair in the undirected view.

To migrate earlier declarations, remove `root` and `directed`, flatten nested `children`
into `vertices` and `edges`, and rename `nodes` to `vertices`. Replace tuple edges
with `{ "source": "A", "target": "B" }` and merge any matching `edgeAttributes`
entry into that object. Tuple edges and the old indexed map are no longer accepted.
The JS assignment wrapper, file names, and theme format are unchanged. No
renderer-specific type tag is required.

## Set Family data v1 and Venn Diagram

A Set Family declares a finite universe of `elements` and named `sets` over those
elements. It is a separate data contract from vertex-edge data:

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

Element and set IDs must each be unique nonempty strings, in separate namespaces.
Both accept an optional plain-text `label` (defaults to ID) and an `attributes`
object. The whole family also accepts `attributes`. Each set requires a `members`
array referencing declared element IDs; unknown IDs and repeated members are
rejected. Empty sets, equal subsets with distinct IDs, no sets, and an empty
universe are valid. Elements can belong to any number of sets or none. Array order
determines set colors and element order within each membership region. Coordinates,
colors, and unknown fields are rejected. See the portable
[Set Family schema](schemas/set-family.schema.json) and
[three-set example](examples/set-family.js).

Open `dist/set-family-venn.html`, or assign this object to `<structviz-venn>.data`.
Choose Set family and Venn in the gallery to view its example. The same drop, paste,
external data script, theme, error preservation, and embedded component behavior apply. The standalone
default source is `../examples/set-family.js`.

Venn supports **0–3 sets**. The declared elements form an implicit universe with
equal overlapping circles, one per set, and every element appears exactly once in its exact membership
region. Elements outside every set remain inside the universe. Hover reveals
set labels and cardinalities, plus full element labels, IDs, and membership.
All Boolean regions remain present even when empty, including for disjoint,
nested, equal, and empty sets: this is a schematic Venn diagram, with **areas
unrelated to cardinality**, rather than a fitted Euler diagram. Dense regions
expand the drawing and use native scrolling; labels fit measured space and retain
full text in tooltips. Transposition moves circles and membership regions while
keeping labels horizontal. `sizing` has no effect on Venn.
Element labels use the same transparent, contrast-based text as the other views.

The Set Family normalizer supports up to 1,000 elements, 64 sets, and 5,000 total
memberships, independently of the Venn limit; these are implementation limits,
not schema restrictions. Venn rejects families with more than three sets and
preserves the last valid drawing. The shared 10 MiB input limit also applies.
Vertex-edge data v4 and its existing views are unchanged.

## Renderer compatibility

| Renderer | Requirements beyond the shared declaration |
| --- | --- |
| `rooted-tree-tree.html`, `rooted-tree-icicle.html` | Interpret source-to-target connections as parent-to-child edges; require a nonempty rooted tree: connected, acyclic, exactly one vertex without a parent, and exactly one parent for every other vertex. |
| `dag-layered.html` | Interpret `source` → `target` and reject directed cycles. Supports multiple roots and joins. |
| `digraph-force-directed.html` | Interpret `source` → `target`; allow cycles, self-loops, and reciprocal edges. |
| `graph-force-directed.html` | Connect `source` — `target`; endpoint order is ignored. Allow cycles and self-loops. |
| `set-family-venn.html` | Requires Set Family data with at most three sets, rather than vertex-edge data. |

The same Tree data file works directly in all five renderers, within their resource
limits. The same edges can be viewed with or without arrows. Compatibility
comes from the actual structure, not the filename. In Graph, `{ "source": "A", "target": "B" }` and
`{ "source": "B", "target": "A" }` are duplicates, so a Digraph with reciprocal edges must remove the
duplicate connection before using the undirected view. Empty and disconnected data are valid for general
Graph/DAG views; Tree views enforce connectivity and a single root.

Tree derives its root from the unique vertex with no incoming edges. No `root`
field is accepted. In the undirected Graph view, a connected acyclic graph is an
unrooted tree; the view does not designate a root. DAG alone does not imply Tree,
since joins and multiple parentless vertices are allowed.
The relative order of edges with the same `source` defines child order, independent
of vertex array order or where other edges occur. Internal vertices cannot declare
`weight`: their total is the sum of descendant leaf weights, and the whole tree
must have a positive finite total. Leaf weights default to 1. Icicle uses these
weights by default, or counts leaves with `"sizing": "leaves"`. Zero-weight leaves
can be viewed in leaf-count mode or Tree Diagram. Other graph views retain vertex
weights without using them for layout. Normalization does not modify source data.

The two general graph views use a deterministic bounded force simulation and
compact component packing. DAG uses topological ranks and alternating ordering
sweeps; arrows advance to later ranks. These are static layouts; dense graphs may
overlap and crossings are not guaranteed to disappear. Layouts are cached across
theme changes and resizing. Invalid input preserves the last valid drawing.

See [Tree](examples/rooted-tree.js), [minimal Tree](examples/minimal-tree.json),
[Digraph](examples/digraph.js), [Graph](examples/graph.js), and
[DAG](examples/dag.js) source examples. Embedded elements accept this same object
through their `data` property.

## Themes

Themes only control visual appearance. They never transform the data or choose a
layout algorithm. For example:

```json
{
  "background": "#181818",
  "foreground": "#eeeeee",
  "fontFamily": "monospace",
  "palette": ["#427eaa", "#39846a", "#ad7350"],
  "tree": { "linkColor": "#819a93" }
}
```

Standalone renderers and embedded components default to `colorScheme: "system"`
and follow system changes. Set `colorScheme` to `light` or `dark` to select a fixed
mode. The gallery reads the system preference once per load and uses a fixed mode
until its Dark mode button is pressed.
Light mode uses a pure white background with black text; dark mode uses a pure
black background with white text. Subdued gray edges, subtle borders, and neutral
surfaces support seven muted, discrete spectrum colors: red, blue, yellow,
violet, green, orange, and cyan. Warm and cool hues are interleaved to distinguish
neighboring branches and nodes while keeping saturation restrained. Dark mode
uses soft, lighter variants in the same order.
Tree and Icicle cycle through the palette per node in depth-first preorder,
following outgoing edge order. Descendants do not inherit a fixed branch color;
colors repeat when the palette is exhausted. Both views assign the same colors,
independently of vertex array order, layout direction, and sizing.
All diagram labels use plain text with no background box, outline, or halo. A shared
rule chooses pure black or white for the higher contrast: against the cell fill in
Icicle, the canvas in Tree/Graph/DAG (including edge labels), and the composited
circle fills in each Venn membership region. Label color is derived from that
surface rather than `foreground` or `muted`, including for custom themes; it may
remain the same when both color schemes provide a similar surface. The gallery and README
repository diagrams use the same default style.
Renderers configured with `system` update when that preference changes.
Each import merges with the active mode's defaults ([light](themes/default.json),
[dark](themes/dark.json)), including nested `tree` and `graph` properties. Custom properties
take precedence and remain applied when the system mode changes. Importing `{}`
removes custom overrides and restores the configured mode's default colors. Each import replaces the
previous override rather than accumulating overrides. Palettes replace the default
array. All renderers accept the same
[Theme Schema](schemas/theme.schema.json); only Tree Diagram uses `tree.linkColor`
and `tree.linkWidth`. Graph views use `graph.edgeColor` and `graph.edgeWidth`;
partial nested overrides merge with the active mode's defaults. Loading the dark
theme explicitly keeps its colors in either mode.

Shared properties are `background`, `foreground`, `muted`, `surface`, `border`,
`fontFamily`, `fontSize`, `palette`, `borderRadius`, and `gap`. Colors use `#RGB` or
`#RRGGBB`. Font families use local generic fonts: `system-ui`, `monospace`, `serif`,
or `sans-serif`. `gap` is the visual separation between Icicle rectangles;
`borderRadius` rounds their corners. `foreground` and `muted` remain interface
colors; diagram labels automatically choose black or white for surface contrast.
External fonts, CSS strings, and unknown keys are rejected.

Standalone layout settings live inside each HTML file; embedded components use
their `config` property. Both keep settings separate from data and theme.

## Local data scripts

JSON remains the data protocol. Default examples are maintained directly as JS
files in root `examples/` so browsers can load them automatically from `file://`.
Each dataset has one source file; the build does not generate or copy examples.
For example, `examples/dag.js` contains:

```js
window.STRUCTVIZ_DATA = {
  "vertices": [{ "id": "A" }, { "id": "B" }],
  "edges": [{ "source": "A", "target": "B" }]
};
```

Only the assignment and final semicolon differ from JSON. You can edit this file
directly without building. Assign the data synchronously to `window.STRUCTVIZ_DATA`;
the loader captures it and validates it with the same schemas and limits as JSON
imports. Multiple embedded instances can load different scripts independently,
and an existing parent `STRUCTVIZ_DATA` value is restored after loading.

These are executable classic scripts, not JavaScript modules or sandboxed data.
Do not load untrusted scripts. The JSON payload limit is checked after execution;
it does not limit the script download or execution. Missing files, missing
assignments, script errors, and invalid payloads produce visible errors. Plain
JSON paste and HTTP(S) JSON URLs remain supported. Data file drops accept only
`.js` files; JSON and other file types are rejected. Dropped `.js` files execute
through the same loader as `dataUrl`, using a temporary Blob URL that is released
after loading. Each dropped file is limited to 10 MiB; the captured JSON payload
is also checked against the existing limits. Drop one file at a time. Shift-drop
continues to load JSON themes and never executes a script. Themes remain JSON
and are independent of this data wrapper.

## Configure the HTML

Open your copy of any renderer HTML in a text editor. Near the top, find
**EDIT RENDERER SETTINGS HERE** and edit this JSON block:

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

For a left-to-right layout, change `"direction": "down"` to `"direction": "right"`.
The example block above is shared by `rooted-tree-tree.html` and `rooted-tree-icicle.html`. Examples are
named by data structure; compatible renderers may share a file. Embedded components retain `dataUrl: null` by default.
Save the HTML, then open or reload it in your browser. No build or installation is
needed. This block uses JSON, so keep double quotes and omit comments or trailing
commas. Invalid values and unknown keys produce clear errors. Address-bar query
parameters do not configure the renderer.

| Setting | Values / behavior |
| --- | --- |
| `direction` | Tree and DAG: `down` (default) advances depth/rank downward; `right` advances it rightward. General graph views transpose the layout axes. |
| `sizing` | Icicle: `weight` (default) or `leaves`. Other views accept but ignore it. |
| `colorScheme` | `system` (default) follows system changes; `light` or `dark` selects fixed theme defaults. Custom theme properties still take precedence. |
| `dataUrl` | Published HTML defaults to a compatible structure-named script listed above. A `.js` URL loads a data script from local files or HTTP(S); other URLs load JSON over HTTP(S). Use `null` to disable automatic loading. There is no embedded fallback dataset. |
| `themeUrl` | `null` (default), or a relative/absolute HTTP(S) theme JSON URL. Without overrides, colors use the configured color scheme. |

Keep logical data and theme contents in their own files; `dataUrl` and
`themeUrl` are references, not embedded objects. For offline automatic loading,
use a JS data file. For manual loading, set both URLs to `null`, drop a JS data
script or paste JSON, and Shift-drop a JSON theme. Those imports
last for the current page session and must be repeated after a reload. The settings
you save in the HTML persist.

Tree and Icicle share `../examples/rooted-tree.js`. DAG, Digraph, and Graph use
`../examples/dag.js`, `../examples/digraph.js`, and `../examples/graph.js`, respectively. A hosted renderer can
also load plain JSON, as in the example below. Host that JSON and any configured
theme separately; they are not copied into `dist/`.

```json
{
  "direction": "right",
  "sizing": "leaves",
  "dataUrl": "../examples/minimal-tree.json",
  "themeUrl": "../themes/dark.json"
}
```

Relative URLs resolve against the HTML URL. Browsers do **not** allow arbitrary
local filesystem access: a `file://` page cannot automatically read a neighboring
`tree.json`. Use an external JS wrapper, drop a JS data script, or paste JSON instead. HTTP(S) requests follow CORS, including
requests made from a local HTML page. GitHub Pages or another static HTTP host can
serve the HTML and JSON together; no backend is needed. Every renderer is already
suitable for iframe embedding and keeps errors visible.

The build preserves this editable block in each standalone HTML. Developers can
change `src/shell.html` to change the shared settings; the build fills its data URL
placeholder with each renderer's example path. Running `npm run build`
regenerates `dist/` and replaces edits made directly to generated HTML files.

## Rendering limits

- JSON inputs: at most **10 MiB** each; trees have at most **20,000 nodes** and **256 edges of
  depth** from the root. These are explicit operational limits, not schema limits.
- Graph and DAG inputs: at most **1,000 nodes** and **5,000 edges**. Force layout
  uses pairwise repulsion with bounded iterations; these limits bound work in the
  browser. Graphs above 150 nodes omit node labels and above 120 edges omit edge
  labels, retaining full native tooltips. Edge labels that cannot fit without
  covering a node or another label are also omitted. Dense graphs may still overlap.
- Validation, aggregation, and layouts use iterative traversals. SVG elements are
  created per visible node. Narrow Icicle cells and dense tree levels omit labels;
  native hover information remains available. Very large SVGs can still be slow;
  Canvas/WebGL rendering and virtualization are outside phase one.
- The window is the canvas, with 24 px margins (12 px at widths of 600 px or less).
  Diagrams center on each axis when they fit; an overflowing axis starts at its
  leading margin and scrolls, without scaling down the text.
- Icicle uses the available width in `down` mode or height in `right` mode.
  Internal layers are 64 px deep. Leaves extend to a common boundary determined
  by their measured label lengths plus padding, with a minimum of 64 px per leaf.
  Spare viewport depth does not stretch the terminal layer; long labels can scroll.
  Leaf labels run top to bottom in `down` mode; after transposition, leaf cells
  extend rightward and their labels stay horizontal. Internal labels are horizontal.
  Tree Diagram keeps its natural node spacing instead of stretching to fill the window.
  Resizing repositions the drawing while preserving child order. Labels are
  included when measuring the space needed by a diagram.
- Labels use browser font measurements rather than estimated character counts.
  Icicle text fits within its own rectangle, measured along its label direction;
  Tree, Graph, and DAG labels use the viewport width and space around neighboring
  nodes and labels. Long labels are
  shortened only when necessary, including space for the ellipsis, without
  splitting combined characters or joined emoji. Edge labels use measured space
  around existing labels and nodes as well.
- Modern browsers with ES2022, SVG, ResizeObserver, and Intl.Segmenter are required. Chromium is
  covered by automated integration tests; other browsers need further
  compatibility verification.

## Develop

Use Node.js **22 or newer** and npm:

```sh
npm ci
npm run check
```

`check` runs core tests and generates the root `index.html` plus the distribution
below, containing six standalone renderers and one component script. Data examples
are maintained separately in root `examples/`:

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

The build embeds JavaScript, dependencies, CSS, default themes, and license
notices in the runtime artifacts. After compilation succeeds, it replaces `dist/`
and removes stale output. Keep your own data and theme files outside that generated
directory. Root `examples/` contains the five canonical JS datasets:
`rooted-tree.js` (shared by Tree and Icicle), `dag.js`, `digraph.js`, `graph.js`,
and `set-family.js`. Their names describe data structures, not visualizations.
The build leaves these sources unchanged and does not create `dist/examples/`.
Data is not bundled into renderer HTML or `structviz.js`. Other
examples, themes, schemas, and the project license remain in their source locations.
The gallery mounts one selected custom element from `structviz.js`, loading the
chosen data type's example. Transpose updates its `config.direction` without
reloading the page or data source. Standalone renderers default to `down`; their
editable configuration also supports `right`.
`structviz.js` supplies all six embedded custom elements with no extra assets.
The generated `dist/` files are tracked in Git so source downloads work immediately.
After changing renderer sources, schemas, themes, or the gallery template, run
`npm run build` and include the updated `index.html` and `dist/` files with the source changes.
CI rebuilds the distribution and requires `git status --porcelain -- index.html dist/` to be
empty, catching changed, missing, and untracked output files.
Dependencies remain ignored by Git.

```sh
npm test                          # Protocol, layouts, themes, loaders, large trees
npm run build                     # Standalone HTML and static distribution
npx playwright install chromium   # One-time browser setup for development / CI
npm run test:browser               # Builds and runs browser integration checks
```

To use an installed Google Chrome instead of downloading Chromium:

```sh
PLAYWRIGHT_CHANNEL=chrome npm run test:browser
```

Browser tests exercise all renderers opened alone as offline `file://` pages,
verify that no application controls remain, and cover JS data drop, JSON data-file rejection, paste, Shift-drop
JSON themes, dropped-script errors and cleanup, concurrent component imports,
unsafe text, validation failures, configured HTTP URL loading,
stale-request handling, 5,000-node SVG rendering, and mobile sizing.
They also verify live light/dark changes, persistent custom overrides, and both
README image sources, plus both layout directions and their scroll boundaries.
Deep-tree color checks cover both rooted-tree views, palette cycling past seven
levels, vertex array reordering, and custom one- and two-color palettes.
Configuration tests edit actual standalone HTML files and verify that address-bar
parameters are ignored.
They start a temporary loopback server only for HTTP tests.
Set `STRUCTVIZ_SCREENSHOT_DIR` to an existing directory to save screenshots.
Gallery checks cover the data type and visualization selection flow offline and under an HTTP site
subpath: automatic random defaults, no empty options, immediate rendering on type
changes, all supported type/view combinations, and replacing the single mounted
visualization. They also verify mouse and keyboard transposition,
restored geometry, component/data identity, no source reloads during control changes,
preserved imported data and themes, left-preview/right-controls desktop layout,
stacked mobile layout, fixed theme selection,
fresh system selection on reload, and deterministic random-range boundary checks.
Embedding checks cover iframe sizing, offline components, values assigned before
registration, independent instances, parent style/input isolation, live property
updates, hidden elements, removal/reinsertion, and cancelled requests.
Compatibility checks load the same Tree JS in all five views, verify edge properties remain attached when reordered, and reject legacy declarations. Graph checks cover arrowheads, reverse routes, self-loops, DAG cycle failures,
empty graphs, external examples, graph themes, mobile layouts, and deep DAGs.
Label regressions cover complete labels that previously shortened unnecessarily,
measured fitting with multiple fonts, Unicode text, and non-overlapping adjacent
node labels in both layout directions. Icicle checks cover aligned leaf boundaries,
compact text-sized leaf depth, depth-axis resize stability, complete long labels,
vertical leaf text, transposition, and matching partitions, font settings, and colors
between the live renderer and README exports.
Leaf-depth checks use the layout's Canvas measurement and separately verify that
the full SVG label fits, including a simulated Canvas/SVG width difference in both directions.
The export comparison allows label visibility and enclosing text bounds to vary with OS system font metrics,
while checking node partitions and layer origins, colors, canvas containment, shared label styling, and label contrast.
Leaf depth can also vary with system font widths.
A taller-font regression exercises this difference in both color schemes.
The dense Icicle initialization check connects a component with 5,000 preassigned
nodes and counts its synchronous work: one SVG draw and no font measurements for
hidden leaf labels, while preserving all nodes and the root label.
Data script checks cover automatic offline startup, missing files, invalid and
non-JSON payloads, syntax/runtime errors, parallel instances, restored parent
globals, and superseded imports.
Set Family tests cover identities, references, empty/equal subsets, limits, and
exact Venn membership for complete label bounds in both directions. Browser checks
cover offline Venn startup, paste/drop, theme overrides, light/dark mobile layouts,
1,000 elements, invalid update preservation, transposition, and component reconnection.
Label style checks cover every renderer, light/dark and custom backgrounds,
black/white Icicle cells, transparent Venn labels, and opacity-aware intersection
contrast. Diagram labels have no background rectangles, outlines, or filters.

Development dependencies are deliberately small: [Ajv](https://ajv.js.org/) validates
the shared schemas, [esbuild](https://esbuild.github.io/) bundles each renderer,
and [Playwright](https://playwright.dev/) drives browser verification. Core tests use
Node's built-in runner. There are no installed end-user dependencies or frontend
frameworks.

```text
src/core/              Shared loading, configuration, validation, themes, and SVG
src/renderers/         Pure Tree, Icicle, Graph, DAG, and Venn layouts
src/embed.js           Embedded custom elements using the shared renderer
src/shell.html         Minimal diagram page
src/index.html         Gallery template for generated root index.html
src/gallery.js         Data type/view selection, transposition, and theme controls
schemas/               Portable JSON Schema contracts
themes/                Default and example theme
examples/              Canonical JS data scripts, JSON samples, and embedding example
scripts/build.mjs      Self-contained HTML build
tests/                 Core and browser tests
index.html             Tracked gallery entry referencing dist/ assets
dist/                  Tracked HTML and component script; uses root examples/
```

For a new compatible Tree renderer, reuse the Tree schema, normalized tree,
loaders, and themes. The build generates the small boot entry for each renderer;
layout functions live directly in `src/renderers/`. Add the drawing integration
and build target for a new renderer; avoid defining a new data format for a
different view of the same structure.

## GitHub Pages

Users download the ready-to-use `dist/` and `examples/` directories with the repository source ZIP;
no GitHub Release or Actions artifact download is required. The Verify workflow
tests changes and checks that the tracked distribution matches a fresh build.
In **Settings → Pages → Build and deployment**, select **Deploy from a branch**,
then choose **main** and **/(root)**. GitHub Pages publishes the checked-in files
from the repository root; no custom Actions deployment workflow is needed.
Verify handles tests and generated-file checks separately and does not deploy the site.
Open `./index.html` at the site root to browse all views, or a renderer directly,
such as `./dist/rooted-tree-icicle.html` or `./dist/dag-layered.html`. All asset paths
are relative, including when the site is hosted under a repository subpath.
Host your own JSON alongside them if you configure source URLs. To open a downloaded
renderer offline with automatic data loading, keep its referenced JS data file at
the configured relative path. An HTML file alone supports manual JS data drop and
JSON paste after setting `dataUrl` to `null`.

## License

[MIT](LICENSE). Project and bundled dependency license notices are embedded in
all standalone HTML files and `structviz.js`.

## Repository structure

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/repository-icicle-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/repository-icicle.svg">
  <img alt="Icicle of Git-tracked repository files" src="docs/assets/repository-icicle.svg">
</picture>

A snapshot of `git ls-files`: widths count files, not bytes.
The image selects light or dark colors to match the viewing theme.
README images are exported by the same Icicle renderer as the live pages and
components, using leaf-count sizing and a 1200 × 430 px viewport. Leaf columns and
vertical labels use the same layout and measured fitting rules.
[Tree JSON](examples/repository-tree.json) · Regenerate with `npm run docs:repo`.
This command requires a Playwright browser: install Chromium with
`npx playwright install chromium`, or use an installed Chrome with
`PLAYWRIGHT_CHANNEL=chrome npm run docs:repo`.
