# StructViz Guide

[Back to README](../README.md)

All file paths in prose and code examples are relative to the repository root.

- [Open a renderer](#open-a-renderer)
- [Embed in another HTML page](#embed-in-another-html-page)
- [Vertex-edge data](#data-format-v4) and [Set Family data](#set-family-data-v1-and-venn-diagram)
- [Tensor, Matrix, Sequence, and Heatmap](#tensor-data-v1-and-heatmap)
- [Renderer compatibility](#renderer-compatibility)
- [Themes](#themes)
- [Local data scripts](#local-data-scripts)
- [HTML configuration](#configure-the-html)
- [Rendering limits](#rendering-limits)
- [Development](#develop) and [GitHub Pages](#github-pages)

StructViz supports **Icicle Plot**, **Tree Diagram**, **Directed Graph**,
**Undirected Graph**, **DAG**, **Venn Diagram**, **Euler Diagram**, and **Heatmap**. All renderers use SVG.
Tree and graph views share one vertex-edge format; Venn and Euler use Set Family data
declaring elements and subsets; Heatmap uses the shared Tensor/Matrix/Sequence
format. Each renderer validates its required structure. Other structures remain
future work; see [project scope](PROJECT.md).

| View | Standalone file | Embedded element | Example in root `examples/` |
| --- | --- | --- | --- |
| Icicle | `rooted-tree-icicle.html` | `<structviz-icicle>` | `rooted-tree.js` |
| Tree | `rooted-tree-tree.html` | `<structviz-tree>` | `rooted-tree.js` |
| Directed graph | `digraph-force-directed.html` | `<structviz-digraph>` | `digraph.js` |
| Undirected graph | `graph-force-directed.html` | `<structviz-graph>` | `graph.js` |
| Layered DAG | `dag-layered.html` | `<structviz-dag>` | `dag.js` |
| Venn | `set-family-venn.html` | `<structviz-venn>` | `set-family.js` |
| Euler | `set-family-euler.html` | `<structviz-euler>` | `set-family-multiple.js` |
| Heatmap (0–2 axes) | `matrix-heatmap.html` | `<structviz-heatmap>` | `matrix.js` |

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
| Set family | Venn, Euler |

The choices reflect views supported by each structure without conversion;
renderer validation and resource limits still apply to configured data.
Use **Transpose** to switch the selected view between `down` and `right`, preserving
its initialized data, themes, and other settings. **Dark mode** switches the page and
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
offline; data is not embedded. Configure a trusted JS data script through `dataUrl`
and reload the HTML to display different data. Setting `dataUrl` to `null` leaves
the page empty.

The renderer page shows only the visualization and errors. Edit the marked
configuration block near the top of the HTML to set direction, sizing, and
source URLs. Hover a node or edge for full labels and structural details; large
diagrams scroll inside the page.

Each instance accepts data only during initialization, including completion of
its initial asynchronous source request. File drop, Shift-drop themes, and data
paste are unsupported. To change data, reload the page or create a new component.
Theme, direction, sizing, and viewport changes redraw the same fixed data.

Local file contents stay in the browser. The application has no analytics.
URL loading only requests the configured sources. JSON requests omit cookies and
referrers. Data scripts run as classic JavaScript; load only scripts you trust.
Remote data scripts use anonymous CORS, and remote JSON also requires CORS permission.

## Embed in another HTML page

Copy `dist/structviz.js` alongside your page, then use a custom element:

```html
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
<script src="./structviz.js"></script>
```

Use the element names in the table above for other views. Load the script once for any number of
instances. The classic script bundles its CSS and dependencies and works offline,
including on local HTML pages. No framework or build is needed by the embedding
page. A complete [example](demos/embedded.html) stays in the repository; after
downloading and extracting the repository, open `docs/demos/embedded.html` directly.
It references
`../../dist/structviz.js`. This integration page is not copied into the distribution.

| Property | Behavior |
| --- | --- |
| `data` | Set a compatible vertex-edge or Set Family object before first connection or component registration. Read-only after initialization; later assignments, including `null`, throw `TypeError`. |
| `theme` | A partial Theme object. Assign `{}` to restore the configured color scheme's defaults. |
| `config` | The standalone settings below. `dataUrl` is fixed after initialization; other settings remain editable. Assignments replace the config, so spread the current config to retain its data URL. |
| `error` | Read-only: the current validation/loading `Error`, or `null`. |

Set initial properties before appending a newly created component to the document,
or before loading `structviz.js` for an element already present in HTML, as above.
The first connection initializes the component. If initial `data` is supplied, it
takes precedence over `dataUrl`; otherwise the configured source loads once.
Without either, the component remains empty.

Each instance owns a deeply frozen copy of its initial data. Mutating the original
object cannot change rendering; the returned `data` snapshot is immutable too.
Changing `config.dataUrl` after initialization is rejected with a visible error
and a bubbling `structviz-error` event (`detail.source`, `detail.message`). Theme
and layout updates remain supported and preserve valid state on errors.

The parent controls width and height through CSS; default height is 360 px.
Shadow DOM isolates styles and errors. Removing an element releases observers,
listeners, and pending requests; reinsertion restores the existing data snapshot
without fetching data again. If the initial request was cancelled before completion,
the reinserted element remains empty; create a new component to try again.
`dataUrl` and `themeUrl` resolve against the parent page. Data scripts work from
local files or HTTP(S); JSON data and theme URLs require HTTP(S).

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

The [shared schema](../schemas/graph.schema.json) describes the declaration. The
[Tree schema](../schemas/tree.schema.json) references it and adds a nonempty vertex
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
[Set Family schema](../schemas/set-family.schema.json) and
[three-set example](../examples/set-family.js).

Open `dist/set-family-venn.html`, or assign this object to `<structviz-venn>.data`
before initialization. Choose Set family and Venn in the gallery to view its
example. The same initial source loading, themes, and component lifecycle apply.
The standalone default source is `../examples/set-family.js`.
Its animal example declares Mammals (A), Wild cats (B), and Birds (C):
`B ⊂ A` and `A ∩ C = ∅`. Goldfish is outside every set. Euler shows complete nested
ellipses beside a separate ellipse, emphasizing containment and disjointness.
Venn retains the empty Boolean regions when viewing the same family.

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

For **Euler**, open `dist/set-family-euler.html`, use `<structviz-euler>`, or
choose **Set family → Euler diagram** in the gallery. It accepts the same data
and supports **0–64 sets**. Every nonempty set has one connected filled region,
and every element label stays inside exactly its declared sets. Areas do
not represent cardinality. Laminar families use nested and separated ellipses
when each set has an exclusive region. Other families with up to three sets trace circular arcs around
occupied Venn regions when every set remains connected; sets may share boundary
segments with other sets. These contours use the occupied Boolean regions
rather than fitting circular area proportions.

For larger non-laminar families, first try one complete, optionally rotated
ellipse per distinct nonempty set. Jointly fit ellipse parameters and membership
group positions with deterministic optimization, using membership PCA to start
related groups near each other. Penalize oversized or elongated ellipses and
label overlaps. Accept only layouts with whole label boxes in their exact sets
and complete geometric containment for strict subsets. Equal sets share an
ellipse. Cache fitted parameters for theme-only redraws. The six-set example uses
this layout in both orientations. Fitting is bounded to ten distinct nonempty
sets and forty membership groups; this does not change the 64-set data limit.

For families without an accepted ellipse fit, or smaller families whose traced
contours would be disconnected, group elements by exact membership and connect their circular
regions using filled corridors. Route through the gaps while avoiding all
nonmember label cells, including elements outside every set. Equal sets share
geometry, and subset connectors also belong to their supersets. Each resulting
set is connected; holes are allowed. Boundaries remain circular arcs, obtained
from the union of overlapping disks. Shared boundaries interleave their owners'
colors. Connections can introduce blank regions and empty overlaps; their
existence does not certify a nonempty intersection of the declared finite sets.
Work uses declared membership groups rather than all `2^sets` possible regions.
The default source is `../examples/set-family-multiple.js`:
21 animals in Mammals, Wild cats, Birds, Pets, Flyers, and Aquatic animals.
The gallery's **Example** selector offers both the six-set and three-set families
for Euler; Venn offers only the compatible three-set family. Changing views resets
the example to that view's default. Changing examples replaces the component;
theme and direction are retained.

Each set uses its own palette color with a solid boundary and 22% opacity fill.
Coincident arcs interleave their owners' colors, including for equal nonempty sets.
Empty sets retain their metadata without drawing a contour. No set legend is
displayed. Hover reveals set labels, IDs, counts, and element memberships.
Labels remain horizontal in both directions, and dense regions use
native scrolling. Themes and text contrast follow the same rules as Venn;
`sizing` has no effect.

The Set Family normalizer supports up to 1,000 elements, 64 sets, and 5,000 total
memberships; these are implementation limits, not schema restrictions. Euler shares
these limits. Venn rejects initial families with more than three sets and leaves
the instance empty. Membership values remain exact through set index 63; SVG
`data-membership` is a decimal mask, stored as a string when it exceeds the safe
integer range. The shared 10 MiB input limit also applies.
Vertex-edge data v4 and its existing views are unchanged.

## Tensor data v1 and Heatmap

**Matrix is a Tensor with 0–2 axes. Sequence is a Matrix with exactly one axis.**
All three share one declaration; no type tag or data conversion is required.
Tensor means a dense n-dimensional numeric array in this contract.

```js
window.STRUCTVIZ_DATA = {
  label: 'Measurements',
  shape: [2, 3],
  axes: [
    { label: 'Sensor', labels: ['A', 'B'] },
    { label: 'Sample', labels: ['First', 'Second', 'Third'] }
  ],
  values: [-2, 0, 2, 4, 6, 8]
};
```

- Required `shape` contains nonnegative integer axis sizes. Required `values`
  is a flat array of finite numbers in row-major order: the last axis varies
  fastest. Its length must equal the product of the shape.
- `shape: []` with `values: [42]` is a scalar. A Sequence can use
  `shape: [3], values: [1, 2, 3]`. A Matrix uses `[rows, columns]`.
  Any zero-sized axis makes the required value count zero; empty matrices are valid.
- Optional `label` names the data for accessibility; Heatmap does not draw a
  dataset title. Optional `axes` has exactly one object per
  axis; each may contain `label` and `labels`. Coordinate labels must match the
  corresponding axis size. Defaults are `Axis 0`, etc., and zero-based indices.
  Domain metadata belongs in optional `attributes`. Unknown fields are rejected.
- Runtime accepts at most 32 axes, 20,000 entries per axis, and 20,000 values.
  The portable schemas are [Tensor](../schemas/tensor.schema.json),
  [Matrix](../schemas/matrix.schema.json), and [Sequence](../schemas/sequence.schema.json).
  Runtime additionally checks shape products and label counts.

Open `dist/matrix-heatmap.html`, or set `<structviz-heatmap>.data` before connection.
The standalone default loads `../examples/matrix.js`. The gallery also includes
[Tensor](../examples/tensor.js) and [Sequence](../examples/sequence.js) examples.
Its Tensor example has two axes; **higher-dimensional Tensor data is valid but
cannot be rendered by Heatmap**. No slicing or aggregation is performed.

Heatmap draws scalars as a single cell, Sequences as a row, and two-axis Matrices
with axis 0 on rows and axis 1 on columns. Transpose swaps the displayed axes;
it turns a Sequence into a column without changing values or original coordinates.
Empty matrices display `Empty Matrix`. Cell tooltips contain the full coordinate
labels and exact values; visible labels are fitted to their available space.

Values are mapped to equal-width discrete bins from the minimum to the maximum,
using the theme palette in declaration order. The final bin includes the maximum.
Constant data uses the middle palette color and one legend entry. A compact
vertical color scale sits to the right of the grid, vertically centered on the
cell grid, with high values at the top
and only rounded minimum/maximum labels beside it (one label for constant data).
Hovering a segment reveals its exact interval; cell tooltips retain exact values.
Cell widths and row-label margins
follow measured text widths with caps, keeping short labels and small matrices compact.
Colors represent numeric bins, including for custom palettes. Light/dark themes,
black/white contrast labels, initialization-only data, and offline loading follow
the same rules as other renderers.

## Renderer compatibility

| Renderer | Requirements beyond the shared declaration |
| --- | --- |
| `rooted-tree-tree.html`, `rooted-tree-icicle.html` | Interpret source-to-target connections as parent-to-child edges; require a nonempty rooted tree: connected, acyclic, exactly one vertex without a parent, and exactly one parent for every other vertex. |
| `dag-layered.html` | Interpret `source` → `target` and reject directed cycles. Supports multiple roots and joins. |
| `digraph-force-directed.html` | Interpret `source` → `target`; allow cycles, self-loops, and reciprocal edges. |
| `graph-force-directed.html` | Connect `source` — `target`; endpoint order is ignored. Allow cycles and self-loops. |
| `set-family-venn.html`, `set-family-euler.html` | Require Set Family data. Venn supports at most three sets; Euler supports up to 64. |
| `matrix-heatmap.html` | Requires numeric Tensor data with at most two axes, including scalars and Sequences. |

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
theme changes and resizing. Invalid initial data leaves the instance empty.

See [Tree](../examples/rooted-tree.js), [minimal Tree](../tests/fixtures/minimal-tree.json),
[Digraph](../examples/digraph.js), [Graph](../examples/graph.js), and
[DAG](../examples/dag.js) source examples. Embedded elements accept this same object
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
Both modes use transparent backgrounds, with black text in light mode and white
text in dark mode. Subdued gray edges, subtle borders, and neutral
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
Transparent backgrounds use white in light mode and black in dark mode as the
contrast reference for canvas labels and translucent set fills. Set an opaque `background` to match a different embedding surface.
Renderers configured with `system` update when that preference changes.
Each theme assignment merges with the active mode's defaults ([light](../themes/default.json),
[dark](../themes/dark.json)), including nested `tree` and `graph` properties. Custom properties
take precedence and remain applied when the system mode changes. Assigning `{}`
removes custom overrides and restores the configured mode's default colors. Each theme assignment replaces the
previous override rather than accumulating overrides. Palettes replace the default
array. All renderers accept the same
[Theme Schema](../schemas/theme.schema.json); only Tree Diagram uses `tree.linkColor`
and `tree.linkWidth`. Graph views use `graph.edgeColor` and `graph.edgeWidth`;
partial nested overrides merge with the active mode's defaults. Loading the dark
theme explicitly keeps its palette and interface colors in either mode; contrast
for labels over a transparent canvas follows the configured mode.

Shared properties are `background`, `foreground`, `muted`, `surface`, `border`,
`fontFamily`, `fontSize`, `palette`, `borderRadius`, and `gap`. Colors use `#RGB` or
`#RRGGBB`; `background` also accepts `transparent`. Font families use local generic fonts: `system-ui`, `monospace`, `serif`,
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
sources. Multiple embedded instances can load different scripts independently,
and an existing parent `STRUCTVIZ_DATA` value is restored after loading.

These are executable classic scripts, not JavaScript modules or sandboxed data.
Do not load untrusted scripts. The JSON payload limit is checked after execution;
it does not limit the script download or execution. Missing files, missing
assignments, script errors, and invalid payloads produce visible errors.
HTTP(S) JSON data URLs remain supported for initialization. Data scripts are
loaded only from configured URLs, and only once per instance. Themes remain JSON
and are independent of this wrapper. After editing a script, reload the page or
create a new component to use it.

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
use a trusted JS data file and set `dataUrl` to its path before initialization.
To change data, edit the file or saved URL and reload the page. Embedded components
must be replaced with a new instance to use different data. Theme overrides can
be set through `themeUrl`, or the component's `theme` property.

Tree and Icicle share `../examples/rooted-tree.js`. DAG, Digraph, and Graph use
`../examples/dag.js`, `../examples/digraph.js`, and `../examples/graph.js`, respectively. A hosted renderer can
also load plain JSON, as in the example below. Host that JSON and any configured
theme separately; they are not copied into `dist/`.

```json
{
  "direction": "right",
  "sizing": "leaves",
  "dataUrl": "../tests/fixtures/minimal-tree.json",
  "themeUrl": "../themes/dark.json"
}
```

Relative URLs resolve against the HTML URL. Browsers do **not** allow arbitrary
local filesystem access: a `file://` page cannot automatically read a neighboring
`tree.json`. Configure an external JS data script for offline use instead. HTTP(S) requests follow CORS, including
requests made from a local HTML page. GitHub Pages or another static HTTP host can
serve the HTML and JSON together; no backend is needed. Every renderer is already
suitable for iframe embedding and keeps errors visible.

The build preserves this editable block in each standalone HTML. Developers can
change `src/shell.html` to change the shared settings; the build fills its data URL
placeholder with each renderer's example path. Running `npm run build`
regenerates `dist/` and replaces edits made directly to generated HTML files.

## Rendering limits

- Tensor: at most **32 axes**, **20,000 entries per axis**, and **20,000 values**;
  Heatmap accepts **0–2 axes**. Every value is drawn as an SVG cell. Large matrices
  scroll within the viewport; high-dimensional slicing and aggregation are unsupported.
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
- Modern browsers with ES2022, SVG, ResizeObserver, Intl.Segmenter, and structuredClone are required. Chromium is
  covered by automated integration tests; other browsers need further
  compatibility verification.

## Develop

Use Node.js **22 or newer** and npm:

```sh
npm ci
npm run check
```

`check` runs core tests and generates the root `index.html` plus the distribution
below, containing eight standalone renderers and one component script. Data examples
are maintained separately in root `examples/`:

```text
dist/
├── rooted-tree-icicle.html
├── rooted-tree-tree.html
├── digraph-force-directed.html
├── graph-force-directed.html
├── dag-layered.html
├── set-family-venn.html
├── set-family-euler.html
├── matrix-heatmap.html
└── structviz.js
```

The build generates standalone Ajv validators from the canonical JSON Schemas,
so browser artifacts do not include or run the schema compiler. Node tools use
the same schemas directly. JavaScript, runtime dependencies, CSS, default themes,
and third-party license notices are embedded in the runtime artifacts. The project's
MIT notice remains only in root `LICENSE`. After compilation succeeds, it replaces `dist/`
and removes stale output. Keep your own data and theme files outside that generated
directory. Root `examples/` contains nine canonical JS datasets:
`rooted-tree.js` (shared by Tree and Icicle), `dag.js`, `digraph.js`, `graph.js`,
`set-family.js`, `set-family-multiple.js`, `tensor.js`, `matrix.js`, and `sequence.js`.
Their names describe data structures, not visualizations.
These are the only files in `examples/`. Use two-space indentation, single-quoted
strings, unquoted property names, and trailing commas consistently. Keep test JSON
in `tests/fixtures/`, repository preview data and SVGs in `docs/assets/`, and
integration demonstrations in `docs/demos/`.
The build leaves these sources unchanged and does not create `dist/examples/`.
Data is not bundled into renderer HTML or `structviz.js`. Other
examples, themes, schemas, and the project license remain in their source locations.
The gallery mounts one selected custom element from `structviz.js`, loading the
chosen data type's example. Transpose updates its `config.direction` without
reloading the page or data source. Standalone renderers default to `down`; their
editable configuration also supports `right`.
`structviz.js` supplies all eight embedded custom elements with no extra assets.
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

Browser tests cover offline and HTTP initialization, invalid and missing sources,
concurrent scripts and parent global restoration, immutable data, ignored drop/paste
events, theme and direction changes, mobile sizing, label contrast and bounds,
5,000-node layouts, components, iframes, reconnection, gallery selection, and README
images. Data fixture changes create a fresh renderer rather than updating an
existing instance. Set `STRUCTVIZ_SCREENSHOT_DIR` to an existing directory to save
screenshots. The tests start a temporary loopback server for HTTP cases.

Development dependencies are deliberately small: [Ajv](https://ajv.js.org/) validates
the shared schemas, [esbuild](https://esbuild.github.io/) bundles each renderer,
and [Playwright](https://playwright.dev/) drives browser verification. Core tests use
Node's built-in runner. There are no installed end-user dependencies or frontend
frameworks.

```text
src/core/              Shared loading, configuration, validation, themes, and SVG
src/renderers/         Pure Tree, Icicle, Graph, DAG, Venn, Euler, and Heatmap layouts
src/embed.js           Embedded custom elements using the shared renderer
src/shell.html         Minimal diagram page
src/index.html         Gallery template for generated root index.html
src/gallery.js         Data type/view selection, transposition, and theme controls
schemas/               Portable JSON Schema contracts
themes/                Default and example theme
examples/              User-facing canonical JS data scripts only
tests/fixtures/        JSON data used by tests
docs/assets/           README preview source data and generated SVGs
docs/demos/            Standalone integration demonstrations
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
the configured relative path. To change its data, edit the configured script or URL and reload the page.
