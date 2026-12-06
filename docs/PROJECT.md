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
Tree Diagram, directed and undirected Graph views, a layered DAG view,
Set Family with Venn and Euler Diagrams, and Tensor with Matrix/Sequence specializations
and a Heatmap for tensors with at most two axes.
It introduces no DSL, plugin framework, backend, database, or
full frontend framework.

## Adopted Technical Decisions

| Decision | Rationale |
| --- | --- |
| Native JavaScript ES modules and SVG | Small modules without a framework runtime; SVG suits structured graphics and vector export. |
| Node.js 22+, npm, and esbuild | Share modules during development; publish standalone HTML with embedded scripts and styles. |
| JSON Schema draft-07 and Ajv | Keep the data contract independently usable and avoid an incomplete custom schema validator. |
| Build-time standalone Ajv validators | Generate browser validation functions from the canonical schemas; omit the compiler from distributed scripts while retaining identical validation errors. Node tools compile the same schemas directly. |
| Node's built-in tests and Playwright | Test pure functions and shared logic, plus offline loading and interactions in a real browser. |
| Embedded default themes; separate data | Standalone HTML defaults to an external JS data wrapper, including when opened locally; components start empty. Offline themes do not depend on companion files. |
| Tracked dist/ for direct source downloads | Include ready-to-use HTML and structviz.js in dist/, with canonical JS datasets in root examples/; users download and extract the source ZIP without installing build tools. |
| One copy of each default dataset | Maintain structure-named JS data scripts in root examples/; renderers use ../examples/ and the root gallery uses examples/. Do not generate duplicate JSON or dist/examples/ files. |
| MIT | Keep the project license only in root LICENSE; embed third-party dependency notices in generated HTML files and the component script. |

Keep source code separate from generated `dist/` files, but track both in Git.
Distribute ready-to-use files through the repository source download rather than
GitHub Releases or downloadable Actions build artifacts. Regenerate `dist/` when
its inputs change and include the output with the source changes. CI runs tests,
rebuilds, and rejects differences in the tracked root `index.html` and distribution.
Publish GitHub Pages from the `main` branch and `/(root)` using **Deploy from a branch**,
with the checked-in root `index.html` as the entry, `dist/` for runtime assets, and root `examples/` for data.
Do not maintain a custom Actions deployment workflow. Keep tests and generated-file
checks in the separate Verify CI workflow, which does not deploy the site.
Build tools, Ajv, and browser testing tools are development dependencies;
browser code is bundled into the HTML files.
Keep the English [README](../README.md) and its Chinese translation concise: an
overview, quick start, supported views, development commands, and documentation links.
The README includes a static Euler diagram of the eight supported data structures
in `docs/assets/supported-structures.svg`, with light/dark spectral colors. Its
contours describe structural specializations: Rooted tree ⊂ DAG ⊂ Digraph
(parent-to-child tree edges) and Sequence ⊂ Matrix ⊂ Tensor, with undirected Graph
and Set Family separate. Shared declaration compatibility does not imply that
undirected Graph is a subtype of Digraph. This documentation illustration
does not change renderer compatibility or resource limits.
The [usage guide](GUIDE.md) holds detailed data contracts, embedding, configuration,
limits, and development notes. Run and verification commands remain in the README.

## Unified Vertex-Edge v4 Data Contract

The five tree and graph renderers consume one declaration with required `vertices` and `edges`
properties. Direction belongs to renderer interpretation, not a data field. Keep `graph.schema.json` as the shared portable schema;
`tree.schema.json` references it and adds a nonempty vertex requirement.
Do not add a renderer-specific type tag. The external JS wrapper is independent
of structural compatibility.

- `vertices`: an array of objects with globally unique nonempty string IDs. Each
  vertex may have a plain-text label (defaulting to ID), finite nonnegative weight,
  and domain attributes.
- `edges`: an array of objects with required source/target vertex IDs and optional
  plain-text label, finite numeric weight, and domain attributes. Endpoints and
  properties remain in one edge object, including when reordered. Edge weights
  are metadata and do not change layout. Custom fields live in the edge's own
  attributes object; no indexed edgeAttributes map is used.
- `attributes`: optional metadata on the whole structure.

Reject unknown and visual keys, including removed root/directed fields, tuple edges,
indexed edgeAttributes, nested children, and the legacy nodes field. Migrate
all examples, docs, scripts, and integration fixtures to the new declaration.
JSON sources and the JS assignment syntax remain otherwise unchanged.

Tree and Icicle interpret source-to-target edges as parent-to-child relations and require a nonempty,
connected rooted tree: exactly one
vertex with indegree zero, every other vertex with indegree one, and no cycles.
Derive the root from the unique parentless vertex; never accept a root field in
source data. A connected acyclic graph interpreted without direction is an unrooted
tree, and Graph does not designate a root. DAG alone is insufficient to identify a
rooted tree because joins and multiple parentless vertices are valid. Traverse outgoing edges in their declaration order to preserve child order,
regardless of vertex array order or interleaved edges from other parents. Build
internal parent/children pointers without modifying input data.

Only leaf vertices may declare weight in Tree views, defaulting to 1. Internal
vertex totals are sums of descendant leaf weights. Reject nonpositive root totals
and overflow. Icicle supports weight or leaf-count sizing; Tree Diagram preserves
natural topology. Graph/DAG views retain vertex weights without using them for
layout. Runtime Tree validation adds depth, connectivity, root, parent-count, and
aggregate constraints beyond the shared schema.

DAG interprets source-to-target connections as directed edges, requires acyclicity, and supports multiple
roots and joins. Digraph also interprets directed edges and permits cycles,
self-loops, and reciprocal pairs. Graph interprets the same endpoint references as undirected
connections. Common checks
reject duplicate IDs, missing endpoints, and parallel edges (unordered
pairs for undirected data). Empty and disconnected data remain valid for Graph,
Digraph, and DAG.

The exact same Tree declaration is usable in all five renderers within each
renderer's resource limits. Graph treats reverse pairs as duplicate connections,
so reciprocal Digraph edges must be deduplicated for that view. DAG is also directly usable in Digraph. A general
DAG with joins is rejected by Tree views. Compatibility depends on structure,
not filenames, and no conversion or extra data file is needed.

Each input has the shared 10 MiB limit. Tree views permit 20,000 vertices and 256
edges of depth; Graph/DAG views retain limits of 1,000 vertices and 5,000 edges.
These are renderer implementation limits, not portable schema constraints.

General graphs use a deterministic force simulation with pairwise repulsion and
bounded iterations, then pack disconnected components compactly. DAG uses
longest-path ranks and alternating barycenter sweeps. Crossings and dense-graph
overlap remain possible. Layouts are static and cached across resizing and theme
changes. Use separate reciprocal routes, visible self-loops, clipped endpoints,
and arrowheads only for directed views. Omit node labels above 150 vertices and
edge labels above 120 edges, retaining native hover information. Omit edge labels
that cannot be placed clear of node shapes and existing labels.

## Set Family v1, Venn Diagram, and Euler Diagram

- Declare a finite universe as `elements` and named subsets as `sets`, using
  `set-family.schema.json`. Elements have required nonempty string IDs and optional
  labels and domain attributes. Sets have the same identity fields and a required
  `members` array of element IDs. The whole family can carry domain attributes.
  Reject unknown fields, duplicate element IDs, duplicate set IDs, repeated members,
  and missing references. Element and set IDs have separate namespaces. Equal
  subsets with distinct IDs, empty sets, no sets, an empty universe, and elements
  outside every set are valid. Keep source data unchanged.
- Keep this contract separate from vertex-edge v4. The normalizer supports
  1,000 elements, 64 sets, and 5,000 memberships as operational limits; the schema
  itself does not prescribe those limits. The shared 10 MiB input limit applies.
- Venn supports zero through three sets. Reject larger families before replacing
  valid state. Keep the universe boundary invisible and use fixed overlapping equal circles
  that realize all Boolean regions. Put each element exactly once in its exact
  membership region, including the outside region. Preserve empty regions for
  empty, disjoint, nested, and equal sets. This is schematic Venn geometry;
  cardinalities do not control area and no fitted Euler layout is implied.
- Keep the layout pure and deterministic. Find an interior disk in each Boolean
  region, pack labels within an inscribed rectangle, and expand geometry as needed
  so labels never cross a membership boundary. Preserve element declaration order
  inside each region. Use native scrolling for expanded drawings. Transposition
  swaps region/circle axes and repacks horizontal labels without changing membership.
  `sizing` has no effect on Venn. Colors follow set declaration order and the shared
  palette; labels use measured fitting and native tooltips with full identity and
  membership. Show set labels and cardinalities on hover; omit visible universe
  statistics and set legends.
  Draw element labels directly over their membership regions without background
  boxes; choose black or white using circle opacity and paint order.
- Integrate through the existing loader, theme, error, and component lifecycle code.
  Build `set-family-venn.html` and `<structviz-venn>` inside `structviz.js`,
  using the canonical root `examples/set-family.js`; offer Venn for the Set Family
  gallery selection. Keep dependencies and all existing vertex-edge contracts unchanged.
- The Venn default `examples/set-family.js` uses eight animals and three sets:
  Mammals (A), Wild cats (B), and Birds (C). Wild cats are a strict subset of Mammals;
  Birds are disjoint from Mammals and Wild cats; Goldfish is outside every set.
  The occupied masks are 0, 1, 3, and 4. Keep this laminar example as an Euler
  alternative of complete nested ellipses beside a separate ellipse. Venn retains the
  empty regions when rendering the same data. Keep the complete eight-region
  contrast fixture under `tests/fixtures/`; arbitrary intersections remain supported.

### Euler Diagram

- Reuse Set Family v1 without conversion or new dependencies. Support zero through
  64 sets, with the normalizer's element and membership limits and the same lifecycle as Venn.
  Provide `set-family-euler.html`,
  `<structviz-euler>`, and the Set Family gallery option `Euler diagram`.
- Draw Euler contours entirely from elliptic arcs, rather than smoothing polygon
  corners independently or fitting approximate circles that alter membership.
  Every nonempty set must have one connected filled region; holes are allowed.
  Every label box must remain inside exactly its declared sets. Areas do not
  encode cardinality. The universe remains implicit; elements outside all sets
  appear outside all contours. Filled connectors may create regions with no
  elements, including empty overlaps. Do not interpret blank geometry as proof
  of a nonempty intersection of the declared finite sets.
- For laminar families (every pair is nested or disjoint), group equal nonempty
  sets and pack their strict-subset forest as padded nested ellipses. Inscribe the
  child bounds and label rectangles inside each ellipse with sufficient clearance.
  Vertically center sibling ellipses within their shared row for balanced placement.
  Use this
  layout only when every distinct nonempty set has an exclusive element. Otherwise
  use the circular-region layout or connected fallback below.
- For other families with up to three sets, reuse Venn's circle arrangement and label packing. Split each
  circle at its pairwise intersection angles; membership is constant on both sides
  of each resulting open arc. Keep an arc for a set exactly when its two adjacent
  regions differ in occupied membership of that set. Trace the directed arcs into
  closed loops, including holes and coincident arcs. Do not claim a fitted
  circular layout. Keep this traced layout only if each nonempty set has one
  outer boundary; otherwise use the connected layout below.
- For larger non-laminar families, prefer one complete rotated ellipse per
  distinct nonempty set. Jointly optimize centers, radii, angles, and membership
  group positions. Seed related groups with membership PCA and use bounded,
  deterministic optimization with compactness, aspect-ratio, clearance, and
  subset-containment objectives. Test extrema of each padded label rectangle;
  certify full subset-ellipse containment with sampled values plus a bound on
  the second derivative between samples. Share geometry for equal sets and keep
  all label boxes in their exact declared sets. Bound fitting to ten distinct
  nonempty sets and forty membership groups, with ten starts and 1,800 steps per
  start. Retain fitted parameter snapshots in a bounded per-family cache; create
  fresh layout objects on every call. Keep the normalizer's 64-set limit and use
  the connected fallback when fitting cannot produce an accepted layout.
  The six-set example must use six complete compact ellipses, including complete
  containment of Wild cats within Mammals, in both directions and themes.
- For larger families without an ellipse fit, and disconnected smaller layouts, group
  elements by exact membership and place their circular regions in a grid.
  Connect each set through the intervening gaps with overlapping disks, using
  deterministic breadth-first paths to the existing connected tree. Block
  nonmember label cells; equal sets share routes, and each route also belongs
  to all supersets of its owner. Trace the union of the disks into closed
  circular-arc contours using a spatial index, with one outer loop per set and
  optional holes. Shared arcs interleave their owners' colors. This replaces
  the previous disconnected membership islands; empty geometric overlap is
  allowed to keep sets connected. Avoid enumerating the exponential Boolean
  region space. Use BigInt internally for
  exact masks across all 64 sets; expose safe values as numbers and larger values
  as decimal strings, with the same decimal representation in SVG attributes.
- Default Euler to `examples/set-family-multiple.js`: 21 animals and six sets
  (Mammals, Wild cats, Birds, Pets, Flyers, Aquatic animals). Include strict
  containment, disjoint sets, pairwise and triple overlaps, and Spider outside
  every set. The gallery offers both canonical Set Family examples for Euler,
  but only the three-set example for Venn. Reset to the selected view's default
  when switching views; preserve theme and direction when changing examples.
- Empty sets have no enclosed area and retain their metadata without a visible
  contour. Equal sets share geometry. Use the shared discrete palette for distinct
  set colors, solid 2.5 px boundaries, and 22% opacity fills. Omit set legends;
  retain set labels, IDs, and counts in hover titles and accessible descriptions.
  Interleave owners' colors only along coincident arcs so
  ordinary curves stay solid and every shared set remains identifiable. Hover
  reveals full set labels, IDs, counts, and element memberships.
- Keep the layout pure, deterministic, and independent of themes. Pack every element
  label once inside its exact membership region, enlarging the drawing as necessary.
  Transpose logical cells and repack horizontal labels. Preserve existing themes,
  black/white text contrast, native scrolling, and the ignored `sizing` setting.
- Verify all 256 three-set region patterns in both directions with analytic ray/arc
  intersections, sampling both sides of each arc and a canvas grid against the
  independent Boolean circle arrangement when that layout remains connected.
  Require one outer loop per nonempty set and every loop to close without a
  straight connector. Cover nesting, separation, equality, partitioned parents, empty sets,
  dense labels, browser SVG membership, offline/HTTP loading, mobile, themes,
  transposition, gallery selection, and component reconnection.
  Also verify multi-set intersections, high-index membership, equality, nesting,
  empty sets, and deterministic layouts through the 64-set normalizer limit.

## Layout and Appearance Boundaries

- Icicle layers nodes by depth. Child rectangle spans along the perpendicular
  axis are proportional to descendant leaf weights or leaf counts.
- Tree Diagram layers nodes by depth, places leaves in their original order, and
  centers each parent between its first and last child.
- Colors, fonts, borders, gaps, and corner radii belong in Theme. Themes do not
  change nodes, order, or weights.
- Tree Diagram and Icicle cycle through the palette per node in depth-first
  preorder, starting at the root and following outgoing edge order. Descendants
  do not inherit a fixed top-level branch color. Repeat colors when the palette
  is exhausted; a single-color custom palette remains valid. Both views use the
  same node colors regardless of vertex array order, layout direction, or sizing.
- Default styling uses a transparent background with black text in light mode,
  and a transparent background with white text in dark mode. Keep edges, borders,
  secondary surfaces, and error panels neutral. Use subdued gray edges and subtle
  borders so structure supports the colored nodes. Nodes use seven muted
  spectrum colors in red, blue, yellow, violet, green, orange, and cyan order.
  Interleave warm and cool hues to distinguish neighboring branches and nodes;
  keep saturation restrained, with soft, lighter variants in dark mode in the
  same order. All diagram labels share
  transparent text with no background boxes, outlines, or halos. Choose the higher
  contrast of pure black and white from the label's surface: Icicle cell fill,
  Tree/Graph/DAG canvas (including edge labels), or the composited Venn circles
  over the canvas in set paint order. Blend sRGB channels with circle fill opacity
  before calculating relative luminance and comparing contrast ratios. Label
  colors are derived independently of `foreground` and `muted`; those properties
  remain interface colors. Theme and mode changes recompute label contrast.
  Apply the style to standalone renderers, components, the gallery,
  the README supported-structures illustration, and generated repository diagrams.
  Transparent backgrounds use white in light mode and black in dark mode as the
  contrast reference for canvas labels and translucent set fills. Custom themes can set an opaque background to match
  their embedding surface. Keep pressed control text opaque.
- `tree.linkColor` and `tree.linkWidth` are renderer-specific visual properties.
- Graph views share `graph.edgeColor` and `graph.edgeWidth`, merged independently
  with the active color scheme. DAG supports downward and rightward ranks through
  the existing direction setting; general graph views transpose layout axes.
- Renderer configuration accepts `colorScheme`: `system` (default), `light`, or
  `dark`. System mode reacts to preference changes; explicit modes stay fixed.
  Custom theme properties override the selected mode's defaults and persist
  across mode changes; assigning an empty theme restores that mode's defaults.
  The gallery controls its own mode and its preview configurations together.
- README repository icicles use light and dark SVGs selected by a `picture`
  element. Export them through the same `createRenderer` implementation used by
  pages and components, with leaf-count sizing and a 1200 × 430 px viewport.
  Use the default theme typography and measured label fitting. The export script
  only builds repository data, invokes the renderer in Playwright, and serializes
  SVG with accessible metadata; it must not implement a separate drawing path.
  Both images share the same tree and geometry; only colors differ.
  Comparing these exports with live rendering on another OS must allow narrow labels
  to be omitted differently and enclosing text bounds to vary with local system font
  metrics. Leaf depth can also vary with system font widths. Partitions, layer origins,
  font settings, colors, canvas containment, shared label
  styling, and label contrast remain checked.
- Area calculation mode and direction are renderer settings in an editable JSON
  block near the top of each HTML file. `"direction": "down"` is the default,
  while `"direction": "right"` maps depth to the horizontal axis. A shared coordinate conversion maps nodes, rectangles,
  and link control points. Internal Icicle labels and other renderer labels stay
  horizontal; downward Icicle leaves use 90-degree labels. Child order and weights do not
  change. Unknown direction values produce a clear error.
  Phase one needs no separate configuration file and does not mix layout settings
  into Data or Theme.
- Measure label widths with browser font metrics and cache measurements per
  renderer instance. Reuse them across resizing, direction, and palette changes;
  invalidate them when font size/family changes or web fonts finish loading, and
  release font listeners on destruction. Fit Icicle labels along their text direction inside their rectangles
  with padding; measure font height before showing text in narrow leaf columns.
  Verify text-sized leaf depth against the Canvas measurement used by layout and
  check SVG text containment separately. Canvas and SVG text advances can differ
  across platforms; regression checks simulate a conservative Canvas width.
  Centered Tree, Graph, and DAG labels use the available viewport width, constrained by nearby
  labels and node shapes; short neighboring labels leave unused space available.
  Remove fixed 88/110/120 px label caps and fixed edge-label character limits.
  Include the ellipsis in the measured width and truncate at grapheme boundaries.
  Edge label placement uses measured text and existing occupied bounds.
- Apply initial data, theme, and configuration before drawing the first SVG.
  Skip config-triggered redraws when direction, sizing, and color scheme are unchanged,
  while still validating settings, clearing resolved errors, and loading changed theme URLs.
  Reject Icicle labels that cannot fit simple cell bounds before measuring font
  metrics, while retaining every node and its native tooltip. Skip label-space
  sorting entirely when circle labels are disabled.
- Use native scrolling for large trees. Omit crowded labels while retaining full
  labels, IDs, leaf counts, and weights in native hover information. Icicle uses
  the available width for downward layouts or height for rightward layouts, with
  64 px internal depth layers. Extend leaves at every depth to a common boundary,
  choosing the boundary from each leaf's depth plus its measured label length and
  padding, with at least 64 px per leaf. Do not stretch leaves to fill spare viewport
  depth; allow long labels to extend the drawing and scroll. Skip width measurement
  for leaf strips too thin to display labels. Downward leaf labels run top to bottom;
  rightward leaf cells extend horizontally and use horizontal labels. Tree Diagram keeps natural node spacing.
  Center each axis when the measured drawing fits, including labels.
  Otherwise start at the leading margin and scroll without shrinking text. Use
  24 px margins, reduced to 12 px at viewport widths of 600 px or less. Reposition
  on resize without changing child order. Canvas/WebGL rendering and virtualization
  are not implemented; do not claim smooth rendering at arbitrary scale.

## Minimal Rendering and Loading

Renderer pages show only the SVG visualization and necessary errors. Do not include
headers, toolbars, sidebars, forms, node selection, branch focus, zoom controls,
or export buttons. A separate index page displays all renderers with in-place controls.
Interactive application interfaces are deferred until requested.

Load data once per renderer instance from the initial `data` property or configured
`dataUrl`. A `.js` pathname selects a trusted classic script over file:// or HTTP(S);
other URLs load JSON over HTTP(S). Theme URLs remain JSON over HTTP(S). Remove
all drag/drop and paste handlers, including Shift-drop themes and dropped-script
Blob URL loading. Do not intercept clipboard or file events.

Snapshot and deeply freeze initial data without freezing caller-owned objects.
After the first connection, component `data` assignments (including null) throw
TypeError, and changes to `config.dataUrl` are rejected. Initial async requests may
complete, but no later data refresh or replacement is supported. Change data by
reloading the page or creating a new component. Theme, direction, sizing, and
viewport updates remain supported. File pickers, import dialogs, and export
controls remain deferred.

Pure layouts live in the flat `src/renderers/` directory, and the build
generates the small boot entries. The gallery template in `src/index.html` generates
only root `index.html`, using existing Web Components from `structviz.js`.
The root entry references `dist/structviz.js` and root `examples/`, with relative
paths supporting offline files and hosted repository subpaths. Omit a duplicate
gallery from `dist/`.

On every load, randomly select a data type, then randomly select a visualization
from that type's allowed list and render immediately. Sample each list uniformly
with `Math.random`. Omit empty placeholder options; users can change either
selector. Rooted trees offer Icicle, Tree, Layered DAG, directed force graph, and undirected force graph;
DAGs offer Layered DAG and both force graphs; general directed graphs offer the
directed force graph; undirected graphs offer the undirected force graph; Set
Family offers Venn and Euler; Tensor, Matrix, and Sequence offer Heatmap for at most two axes.
These choices require no data conversion; configured data still
undergoes renderer validation and resource limits. Changing the type removes the
current component, updates the allowed list, randomly selects an allowed
visualization, and renders it immediately.
Selecting a visualization mounts only that component and loads the selected type's
canonical `examples/<data-type>.js`, except Euler defaults to the six-set
`examples/set-family-multiple.js`. For Set Family, show an Example selector after
Visualization, with only compatible datasets. Selecting another visualization
resets its default example; selecting another example replaces the component.
Disable Transpose while no component is mounted.

Transpose updates only `config.direction` on the current instance, preserving its
identity, loaded data, theme, other settings, and pending source requests. A second
click restores `down`. Keep visible direction text and toggle state. The gallery
reads the system color scheme once per load; Dark mode changes page and preview
colors in place and ignores later system changes. Preserve initialized data, theme
overrides, and other settings during these control changes. Carry direction and
color mode into newly selected visualizations. Reloading randomizes both
selections and reads the system theme again. On desktop, use a flexible left rendering pane and
a 300 px right sidebar containing the branding, selectors, buttons, direction,
and selection status. Fill the available viewport height with the preview and
keep diagram overflow inside the component. At widths of 800 px or less, stack
the controls above a preview at least 60dvh tall to keep both usable without
horizontal page scrolling. Keep headings as plain text.
Bundle `src/gallery.js` into the gallery HTML and reuse the existing theme JSON
files. Standalone renderer pages retain their minimal interface and default
system-following behavior.
The generated root gallery is tracked in Git with `dist/` and
recreated on each build; its source template remains tracked.

Respect browser security restrictions: `file://` cannot read arbitrary local JSON
files. Reject relative local JSON paths with a clear error directing users to
configure an external JS data script. JSON requests follow CORS, omit credentials
and referrers, and enforce size and timeout limits. Remote data scripts use
anonymous CORS and omit referrers. Disconnection cancels pending source requests.
Invalid initial data leaves the instance empty; theme/config errors preserve valid state.
Data and theme errors remain independent. All user content enters the DOM as plain
text.

Renderer pages are suitable for embedding by default. Errors remain visible.
Address-bar parameters are not read. Users edit the JSON `structviz-config` block
in their HTML copy, save it, and reload without a build. The block contains
`direction`, `sizing`, `colorScheme`, `dataUrl`, and `themeUrl`; it is preserved as readable text
outside the bundled runtime. Unknown keys and invalid values are rejected. Data
and theme contents remain separate files; optional URL settings only refer
to them. No data is bundled into renderer HTML or structviz.js. Generated HTML defaults
`dataUrl` to a structure-named script resolved relative to the HTML: Tree and Icicle
share `../examples/rooted-tree.js`, while DAG, Digraph, and Graph use their matching
structure names. Double-clicking
the local HTML automatically loads the external example without a server. Components
retain a null data URL by default. Without supplied data,
the page stays empty, including while an initial request is pending or fails.
A null data URL with no initial data leaves the instance empty.
Developer builds fill the data URL placeholder in `src/shell.html` and overwrite
generated HTML customizations.

Data scripts synchronously assign `window.STRUCTVIZ_DATA` to a JSON-compatible
object. This is a transport wrapper, not a new logical data format or DSL. Keep
each default dataset only once, as a JS script in root `examples/`; JSON remains
the logical data contract. Builds do not generate or copy data scripts. The loader
captures assignments by the currently executing script so concurrent components
do not mix payloads, restores parent global state,
and applies the existing schemas after a JSON-compatible normalization. Missing
assignments, script errors, invalid payloads, cancellation, and the 15-second timeout
produce clear errors and leave the data instance empty. Remove script elements and listeners
when finished or cancelled. Themes do not use this wrapper.

Scripts execute with page privileges; load only trusted files. They are classic
scripts, not modules or sandboxed data. The 10 MiB payload limit is applied after
execution and does not limit script download size or execution. No dropped files
or clipboard text are processed.

## Standalone and Embedded Delivery

Keep all eight renderer HTML files fully standalone with their editable config
blocks. Also build a single classic `structviz.js` script defining
`structviz-icicle`, `structviz-tree`, `structviz-digraph`,
`structviz-graph`, `structviz-dag`, `structviz-venn`, `structviz-euler`, and `structviz-heatmap` custom elements. Both forms use the same
container-mounted rendering instance, validation, loading, themes, and layouts.
No framework or plugin registry is introduced.

Components accept initial `data`, `theme`, and `config` properties, plus a read-only
`error` and `structviz-error` events. Set data before first connection or component
registration; initial property data takes precedence over dataUrl. Later data
assignments throw, and dataUrl changes fail without changing the current config.
Theme/layout updates remain supported; an empty theme restores automatic colors.
Component state and styles are isolated by Shadow DOM. The parent sets dimensions
with CSS; components default to 360 px high. Disconnection cancels pending requests
and removes observers/listeners. Reconnection restores the existing snapshot
without reloading data or unlocking initialization. If disconnection interrupted
initial loading, the instance remains empty; create a new one to retry. Standalone
files remain embeddable through iframes.

Keep `docs/demos/embedded.html` in the source repository as a working integration
example referencing `../../dist/structviz.js`. The distribution contains
`rooted-tree-icicle.html`, `rooted-tree-tree.html`, `digraph-force-directed.html`, `graph-force-directed.html`,
`dag-layered.html`, `set-family-venn.html`, `set-family-euler.html`, `matrix-heatmap.html`, and `structviz.js`. Root
`examples/` contains `rooted-tree.js`,
`dag.js`, `digraph.js`, `graph.js`, `set-family.js`, `set-family-multiple.js`, `tensor.js`, `matrix.js`, and `sequence.js`.
Name examples by data structure, not renderer.
Name standalone HTML files `<data-type>-<visualization>.html`, using only the
broadest structure the renderer actually accepts. Direction defaults to `down`
and can be changed to `right` in the editable config block. The force-directed digraph
view accepts DAGs and rooted trees as well as general digraphs, so its prefix is
`digraph`. The layered view rejects directed cycles, so its prefix is `dag`.
Tree and Icicle require rooted trees and use `rooted-tree`. Keep internal renderer
identifiers and embedded element names independent of standalone filenames.
Maintain `examples/rooted-tree.js` as the single Tree and Icicle example source.
Keep the three distinct graph examples without changing their data contents.
Keep `examples/` limited to the nine user-facing JS data scripts. Use two-space
indentation, single-quoted strings, unquoted property names, and trailing commas
consistently; formatting changes must preserve the data payloads. Keep the minimal
tree test data in `tests/fixtures/minimal-tree.json`, repository preview source data
in `docs/assets/repository-tree.json`, and integration demonstrations in `docs/demos/`.
The repository preview generator writes its JSON beside the generated SVGs.
Keep the JSON payloads intact when moving them; do not add duplicate JS wrappers.
Do not copy data examples into the generated distribution. When distributing `dist/`
with automatic example loading, include root `examples/` beside it or adjust `dataUrl`.
Compile all artifacts before
replacing the output directory, remove stale output, and embed third-party dependency
license notices in all generated HTML files and the component script. Keep the
project's MIT notice only in root `LICENSE`, without embedding it in generated files. Other
examples, schemas, themes, and
standalone license files are not copied into `dist/`. GitHub Pages hosts the repository
directly, with `./index.html` as the gallery entry and artifacts under `./dist/`.

## Acceptance Criteria

- Tree and Icicle consume the shared example and minimal tree without requiring
  color or layout fields in data.
- Each final HTML loads its configured JS data script automatically from file://
  without a server. JSON data and theme URLs require HTTP(S).
- Schema and runtime structural validation agree. Duplicate IDs, invalid weights,
  and inputs exceeding limits produce clear errors.
- Icicle aggregates area correctly, layers nodes by depth, and preserves child
  order. Tree Diagram preserves topology.
- Renderer pages contain only the diagram and errors, with no application controls
  or interactive node state. Initial URL loading, native tooltips, and scrolling
  work. Drop and paste neither update data nor execute scripts. Configuration edits in the HTML take
  effect on reload, and address-bar parameters do not affect rendering.
- Tree and graph views share object-edge data; Tree specializes it, and each view interprets direction and validates endpoints,
  render arrows only in directed views, keep edge properties attached during reordering, and reject cycles in the DAG view.
- Set Family validates its universe and member references separately. Venn places
  each element in exactly its declared sets, supports empty regions and outside
  elements, and rejects initialization with more than three sets. Tests
  check label bounds against every circle in both directions, plus offline
  loading, ignored drop/paste, themes, mobile scrolling, dense regions, and components.
- Builds leave only eight standalone HTML files and one component script in dist/,
  with nine canonical JS data examples maintained in root examples/,
  including when stale output existed before the build. No sample data is embedded.
  The source ZIP includes these ready-to-use files without a build step;
  CI checks that generated files and root `index.html` match a fresh build. GitHub Pages publishes
  the checked-in repository directly, including the root gallery, `dist/` assets, and root `examples/` data.
- The primary README is English, with a Chinese translation in `README.zh-CN.md`.
  All other project files use English. Keep detailed data contracts, weight
  semantics, themes, and loading restrictions in the usage guide; keep essential
  build and verification commands in the README.
- Core tests cover contracts, layouts, and shared modules. Browser tests cover
  offline automatic script loading, invalid and missing scripts, concurrent instances,
  parent global restoration, cancelled initial requests, fixed data, and key interactions.
  Computed-style checks query labels and read their styles in one browser evaluation
  from the document or component host, so resize redraws cannot detach the sampled SVG nodes.

## Tensor v1, Matrix, Sequence, and Heatmap

- Use a single dense numeric declaration: required `shape` and flat `values`,
  optional `label`, `axes`, and domain `attributes`. Values follow row-major
  order, with the last axis varying fastest. Do not add a data type tag,
  coordinates, color, or renderer settings to the data.
- Matrix is the subset of Tensor with zero through two axes. Sequence is the
  subset of Matrix with exactly one axis. Define composable JSON Schemas for all
  three; use the same declaration without conversion. Here Tensor means an
  n-dimensional numeric array, without basis-transformation semantics.
- Shape `[]` denotes a scalar and requires one value. Shape `[n]` is a Sequence;
  `[rows, columns]` is a two-axis Matrix. Zero-sized axes are valid and require
  zero values. Reject nonfinite/nonnumeric values, negative or fractional axis
  sizes, unknown fields, and mismatched shape/value counts. Optional `axes` must
  match rank; each optional axis `labels` array must match that axis size. Axis
  names default to `Axis 0`, etc.; coordinate labels default to zero-based indices.
- Runtime limits are 32 axes, 20,000 entries per axis, and 20,000 values,
  independent of schema limits. JSON loading retains the shared 10 MiB limit.
  Accept higher-dimensional Tensor declarations for validation, but the Heatmap
  rejects rank greater than two before accepting data; do not silently slice,
  flatten, or aggregate them.
- Heatmap draws a scalar as one cell, a Sequence as one horizontal row, and a
  two-axis Matrix with axis 0 on rows and axis 1 on columns. Transpose swaps the
  displayed axes (a Sequence becomes a column), retaining original coordinates,
  numeric values, tooltips, and the immutable initialization snapshot. Empty
  matrices display an explicit empty state. Do not draw the dataset label as a
  title; retain it in data and the SVG accessibility label. Preserve axis headings
  and coordinate labels.
- Map the minimum-to-maximum range into equal-width discrete bins using the
  existing theme palette. The maximum belongs to the final bin; constant data
  uses the middle palette color. Place a compact vertical color scale to the right
  of the grid, vertically aligned with the cell grid's center, with high values
  at the top, only rounded minimum/maximum labels
  (one label for constant data), and exact interval tooltips. Measure text to size
  cells and row-label margins with bounded
  widths rather than reserving fixed wide gutters. Include native
  tooltips with exact cell coordinates and values. Use black/white cell labels
  selected for actual fill contrast. Numeric normalization must handle extreme
  finite values without overflowing. The palette, themes, offline loading,
  embedding, and lifecycle remain shared with existing renderers.
- Publish `dist/matrix-heatmap.html` (default `examples/matrix.js`) and
  `<structviz-heatmap>`. The gallery offers Tensor, Matrix, and Sequence with
  Heatmap labeled as supporting 0–2 axes. The Tensor gallery example has two axes
  so it is directly displayable. Keep canonical `tensor.js`, `matrix.js`, and
  `sequence.js` examples in root `examples/`.

## Future Boundaries

Design contracts for other structures, plus views such as
Treemap and Sunburst, when actual needs arise. Future schema changes need an
explicit compatibility strategy; the current contracts are vertex-edge data v4
(including the Tree specialization), Set Family v1, Tensor v1 (including Matrix
and Sequence specializations), and Theme v1.
Do not prebuild an abstract plugin system for future structures, automatically
publish the project, or create Git commits as part of this phase.
