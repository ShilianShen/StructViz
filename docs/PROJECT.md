# Project Plan

## Goals and Scope

StructViz (Structure Visualization): **One structure. Many perspectives.**

Provide declarative data structure visualization tools for other software projects.
Producers output data conforming to JSON Schema; end users open a standalone HTML
file without installing dependencies, building the project, or starting a server.

Keep three responsibilities strictly separate:

- Data describes what is: JSON expresses logical structure, labels, weights, and
  domain attributes.
- Renderer describes how to see it: HTML handles validation, layout, rendering,
  interaction, and error reporting.
- Theme describes how it looks: optional JSON controls appearance and can partially
  override the default theme.

Long-term directions include Tree, Graph, DAG, Matrix, Set, Series, Interval,
Automaton, and Tensor. The implemented scope includes Tree with Icicle Plot and
Tree Diagram, directed and undirected Graph views, and a layered DAG view.
It introduces no DSL, plugin framework, backend, database, or
full frontend framework.

## Adopted Technical Decisions

| Decision | Rationale |
| --- | --- |
| Native JavaScript ES modules and SVG | Small modules without a framework runtime; SVG suits structured graphics and vector export. |
| Node.js 22+, npm, and esbuild | Share modules during development; publish standalone HTML with embedded scripts and styles. |
| JSON Schema draft-07 and Ajv | Keep the data contract independently usable and avoid an incomplete custom schema validator. |
| Node's built-in tests and Playwright | Test pure functions and shared logic, plus offline loading and interactions in a real browser. |
| Embedded default themes; separate data | Standalone HTML defaults to an external JS data wrapper, including when opened locally; components start empty. Offline themes do not depend on companion files. |
| Minimal dist/ and GitHub Actions | Publish one HTML per renderer, one structviz.js, and renderer-named JS data files under examples/; keep JSON sources and contracts in the repository. |
| MIT | Explicitly selected by the user; retain project and dependency notices inside every HTML file. |

Keep source code separate from generated `dist/` files. Do not track `dist/` in Git;
CI provides downloadable build artifacts. Build tools, Ajv, and browser testing
tools are development dependencies; browser code is bundled into the HTML files.
The English [README](../README.md) documents run and verification commands.

## Tree v1 Data Contract

The root object is itself a node. Do not add a renderer-specific envelope.

- `id`: a required nonempty string, unique across the entire tree.
- `label`: optional plain text, defaulting to `id`.
- `children`: an ordered array; missing or empty means a leaf.
- `weight`: an optional nonnegative finite number on leaves only, defaulting to 1.
- `attributes`: optional domain metadata, never interpreted as CSS, HTML, or layout
  instructions.

Internal node weights are the sum of descendant leaf weights. Internal nodes
cannot also declare their own `weight`, avoiding ambiguity about whether their
own weight contributes to area. Total weight must be positive and must not
overflow. Icicle defaults to weight-based layout and also supports leaf counts.
Zero-weight nodes can be viewed in leaf-count mode or Tree Diagram. Both renderers
share the contract and preserve `children` order.

The schema validates structure; runtime checks add global ID uniqueness, aggregate
weights, and resource limits. Each node's rules come directly from the published
schema. Validation traverses nodes iteratively to avoid exhausting the call stack.
Each file is limited to 10 MiB, each tree to 20,000 nodes, and each root-to-leaf path
to 256 edges. These are implementation limits, not portable schema constraints.

## Graph v1 Data Contract

Use one `graph.schema.json` for directed graphs, undirected graphs, and DAGs.
The root requires `directed` (boolean), `nodes`, and `edges`. Nodes require unique
nonempty string IDs and may have labels and domain attributes. Edges require
`source` and `target` referencing existing nodes, and may have labels, finite
numeric weights, and domain attributes. The root may carry attributes as well.
Weights are informational; they do not select a layout or change visual style.

The directed renderer requires `directed: true`; the undirected renderer requires
`directed: false`. DAG uses the same directed data and additionally checks acyclicity
with iterative topological traversal. The same DAG data is compatible with the
directed renderer. Reject missing endpoints, duplicate node IDs, and parallel
edges (unordered pairs for undirected data). General graph views support self-loops
and reciprocal directed edges; DAG rejects self-loops and every other directed
cycle, including in disconnected components. Empty and disconnected graphs,
isolated nodes, and multiple roots are valid. Preserve valid drawings on errors.

Limit each graph to 1,000 nodes and 5,000 edges in addition to the shared 10 MiB
input limit. General graphs use a deterministic force simulation with pairwise
repulsion and bounded iterations, then packs disconnected components compactly.
DAG uses longest-path ranks and alternating
barycenter sweeps for layer ordering; crossings and dense-graph overlap remain
possible. Layouts are static and cached across resizing and theme changes.
Use curved reciprocal paths, visible self-loops, clipped edge endpoints, and SVG
arrowheads only for directed views. Omit node labels above 150 nodes and edge
labels above 120 edges, while retaining full native hover information. Place edge
labels clear of node shapes and labels where possible; otherwise omit their text.

## Layout and Appearance Boundaries

- Icicle layers nodes by depth. Child rectangle spans along the perpendicular
  axis are proportional to descendant leaf weights or leaf counts.
- Tree Diagram layers nodes by depth, places leaves in their original order, and
  centers each parent between its first and last child.
- Colors, fonts, borders, gaps, and corner radii belong in Theme. Themes do not
  change nodes, order, or weights.
- `tree.linkColor` and `tree.linkWidth` are renderer-specific visual properties.
- Graph views share `graph.edgeColor` and `graph.edgeWidth`, merged independently
  with the active color scheme. DAG supports downward and rightward ranks through
  the existing direction setting; general graph views transpose layout axes.
- Renderers follow the system color scheme. Open renderers react
  to preference changes. Custom theme properties override the current mode's
  defaults and persist across mode changes; importing an empty theme restores
  automatic colors. No theme switching controls are added.
- README repository icicles use light and dark SVGs selected by a `picture`
  element. Both images share the same tree and geometry; only colors differ.
- Area calculation mode and direction are renderer settings in an editable JSON
  block near the top of each HTML file. `"direction": "down"` is the default,
  while `"direction": "right"` maps depth to the horizontal axis. A shared coordinate conversion maps nodes, rectangles,
  and link control points; text remains upright. Child order and weights do not
  change. Unknown direction values produce a clear error.
  Phase one needs no separate configuration file and does not mix layout settings
  into Data or Theme.
- Use native scrolling for large trees. Omit crowded labels while retaining full
  labels, IDs, leaf counts, and weights in native hover information. Icicle uses
  the available width for downward layouts or height for rightward layouts, with
  fixed 64 px depth layers; Tree Diagram keeps natural node
  spacing. Center each axis when the measured drawing fits, including labels.
  Otherwise start at the leading margin and scroll without shrinking text. Use
  24 px margins, reduced to 12 px at viewport widths of 600 px or less. Reposition
  on resize without changing child order. Virtualization, Canvas, and WebGL are
  not implemented; do not claim smooth rendering at arbitrary scale.

## Minimal Rendering and Loading

Renderer pages show only the SVG visualization and necessary errors. Do not include
headers, toolbars, sidebars, forms, node selection, branch focus, zoom controls,
or export buttons. No navigation page is published.
Interactive application interfaces are deferred until requested.

Support data through JSON file drop, direct JSON text paste, and source URLs
specified in the HTML configuration block. A `.js` pathname selects a classic
data script, supported over file:// and HTTP(S). Other data URLs load JSON over
HTTP(S). Theme URLs remain JSON over HTTP(S).
Hold Shift while dropping a file to load it as a theme. Do not infer the target
from filenames. File pickers and import dialogs are deferred along with the rest
of the application controls. Export support is deferred; no unused export module
is kept. Pure layouts live in the flat `src/renderers/` directory, and the build
generates the small boot entries. The navigation template in `src/index.html` is
not part of the distribution.

Respect browser security restrictions: `file://` cannot read arbitrary local JSON
files. Reject relative local paths with a clear error directing users to drop or
paste, or use an external JS wrapper. JSON requests follow CORS, omit credentials
and referrers, and enforce size and timeout limits. Remote data scripts use
anonymous CORS and omit referrers. A new import cancels and supersedes an earlier pending
request for the same target. Invalid input preserves previously valid content.
Data and theme errors remain independent. All user content enters the DOM as plain
text.

Renderer pages are suitable for embedding by default. Errors remain visible.
Address-bar parameters are not read. Users edit the JSON `structviz-config` block
in their HTML copy, save it, and reload without a build. The block contains
`direction`, `sizing`, `dataUrl`, and `themeUrl`; it is preserved as readable text
outside the bundled runtime. Unknown keys and invalid values are rejected. Data
and theme contents remain separate files; optional URL settings only refer
to them. No data is bundled into renderer HTML or structviz.js. Generated HTML defaults
`dataUrl` to `examples/<renderer>.js`, resolved relative to the HTML, so double-clicking
the local HTML automatically loads the external example without a server. Components
retain a null data URL by default. Without supplied data,
the page stays empty, including while an initial request is pending or fails.
Set URLs to null for manual offline drop/paste workflows.
Developer builds fill the data URL placeholder in `src/shell.html` and overwrite
generated HTML customizations.

Data scripts synchronously assign `window.STRUCTVIZ_DATA` to a JSON-compatible
object. This is a transport wrapper, not a new logical data format or DSL. Keep
canonical examples as JSON; the build generates JS wrappers rather than tracking
duplicate datasets. The loader captures assignments by the currently executing
script so concurrent components do not mix payloads, restores parent global state,
and applies the existing schemas after a JSON-compatible normalization. Missing
assignments, script errors, invalid payloads, cancellation, and the 15-second timeout
produce clear errors and preserve valid content. Remove script elements and listeners
when finished or cancelled. Themes do not use this wrapper.

Scripts execute with page privileges; load only trusted files. They are classic
scripts, not modules or sandboxed data. The 10 MiB payload limit is applied after
execution and does not limit script download size or execution. Dropped files and
pasted text remain JSON and are never evaluated as JavaScript.

## Standalone and Embedded Delivery

Keep all five renderer HTML files fully standalone with their editable config
blocks. Also build a single classic `structviz.js` script defining
`structviz-icicle`, `structviz-tree`, `structviz-digraph`,
`structviz-graph`, and `structviz-dag` custom elements. Both forms use the same
container-mounted rendering instance, validation, loading, themes, and layouts.
No framework or plugin registry is introduced.

Components expose `data`, `theme`, and `config` properties for parent-controlled
updates, plus a read-only `error` and `structviz-error` events. Null data clears a
component; an empty theme restores automatic colors. Invalid updates preserve
valid content. Component state and styles are isolated by Shadow DOM; drop/paste
listeners attach to the instance rather than the parent document. The parent
sets element dimensions with CSS; components start empty and default to 360 px
high. Disconnection removes observers/listeners and cancels pending requests;
reconnection reinstates rendering. Standalone files retain document-level input
handling and remain embeddable through iframes.

Keep `examples/embedded.html` in the source repository as a working integration
example referencing `../dist/structviz.js`. The distribution contains
`icicle.html`, `tree.html`, `digraph.html`, `graph.html`,
`dag.html`, `structviz.js`, and an `examples/` directory with one JS data file per
renderer, named identically to the corresponding HTML. Wrap the shared source
tree JSON in both Tree data scripts without creating duplicate source datasets.
Wrap each graph example under its own renderer name. Do not copy source JSON
examples into the generated distribution as redundant companion files.
Compile all artifacts and read example data before
replacing the output directory, remove stale output, and embed project/dependency
license notices in all six runtime files. Other examples, schemas, themes, and
standalone license files are not copied into `dist/`. GitHub Pages hosts these artifacts
directly, with no generated root index page.

## Acceptance Criteria

- Both renderers consume the shared example and minimal tree without requiring
  color or layout fields in data.
- Each final HTML works alone in another directory, loading local JSON and optional
  themes manually while offline. With its external JS data file present, it also
  loads data automatically from file:// without a server.
- Schema and runtime structural validation agree. Duplicate IDs, invalid weights,
  and inputs exceeding limits produce clear errors.
- Icicle aggregates area correctly, layers nodes by depth, and preserves child
  order. Tree Diagram preserves topology.
- Renderer pages contain only the diagram and errors, with no application controls
  or interactive node state. Drop, direct paste, Shift-drop themes, URL loading,
  native tooltips, and scrolling work. Configuration edits in the HTML take
  effect on reload, and address-bar parameters do not affect rendering.
- Directed/undirected/DAG views share Graph data, validate direction and endpoints,
  render arrows only when appropriate, and reject cycles in the DAG view.
- Builds leave six runtime files and five renderer-named JS data examples in dist/,
  including when stale output existed before the build. No sample data is embedded.
  GitHub Pages can publish those files directly.
- The primary README is English, with a Chinese translation in `README.zh-CN.md`.
  All other project files use English. Document the data contract, weight
  semantics, themes, loading restrictions, build steps, and verification commands.
- Core tests cover contracts, layouts, and shared modules. Browser tests cover
  offline automatic script loading, invalid and missing scripts, concurrent instances,
  parent global restoration, stale requests, and key interactions.

## Future Boundaries

Design contracts for Matrix and other structures, plus views such as
Treemap and Sunburst, when actual needs arise. Future schema changes need an
explicit compatibility strategy; the current contracts are Tree v1, Graph v1, and Theme v1.
Do not prebuild an abstract plugin system for future structures, automatically
publish the project, or create Git commits as part of this phase.
