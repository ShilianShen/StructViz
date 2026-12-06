# StructViz

English | [简体中文](README.zh-CN.md)

**One structure. Many perspectives.**

Declarative structure visualization: load a JS data script to view a diagram.
Works offline, with no installation or server required for viewing.
Data, rendering, and themes stay separate.

## Quick start

1. Download this repository using **Code → Download ZIP** and extract it.
2. Open [index.html](index.html) to explore the examples and switch views.
3. For your own data, edit an example JS data script or set `dataUrl` in a standalone
   HTML file to your trusted script, then reload the page.

The gallery also provides **Transpose** and **Dark mode** controls.
Both light and dark themes have transparent backgrounds; README diagrams use the same background style.
Each instance loads data only at initialization; file drop and data paste are unsupported.

## Currently supported data structures

![Euler diagram of the eight supported data structures](docs/assets/supported-structures.svg)

Contours show specializations of the supported structures; areas do not represent
counts. Rooted tree ⊂ DAG ⊂ Digraph, with tree edges directed from parent to child.
Graph means an undirected graph here and is shown separately. Sharing a data
format does not make Graph a subtype of Digraph. Sequence ⊂ Matrix ⊂ Tensor;
only 0–2 axes have a Heatmap view. Set family uses a separate data format.

## Views

| Visualization | Standalone HTML | Example data |
| --- | --- | --- |
| Icicle | [rooted-tree-icicle.html](dist/rooted-tree-icicle.html) | [Rooted tree](examples/rooted-tree.js) |
| Tree | [rooted-tree-tree.html](dist/rooted-tree-tree.html) | [Rooted tree](examples/rooted-tree.js) |
| Directed graph | [digraph-force-directed.html](dist/digraph-force-directed.html) | [Digraph](examples/digraph.js) |
| Undirected graph | [graph-force-directed.html](dist/graph-force-directed.html) | [Graph](examples/graph.js) |
| Layered DAG | [dag-layered.html](dist/dag-layered.html) | [DAG](examples/dag.js) |
| Venn (0–3 sets) | [set-family-venn.html](dist/set-family-venn.html) | [Set family](examples/set-family.js) |
| Euler (0–64 sets) | [set-family-euler.html](dist/set-family-euler.html) | [Six-set family](examples/set-family-multiple.js), [Three-set family](examples/set-family.js) |
| Heatmap (0–2 axes) | [matrix-heatmap.html](dist/matrix-heatmap.html) | [Matrix](examples/matrix.js), [Sequence](examples/sequence.js) |

Tensor uses a shared `shape` and flat numeric `values` format. Matrix is a Tensor
with 0–2 axes; Sequence is a one-axis Matrix. Heatmaps display scalars, sequences,
and two-axis matrices with discrete colors and a numeric legend. Higher-dimensional
Tensors can be validated but require a future visualization.

For set relationships, choose **Set family → Euler diagram**. Each nonempty set
has one connected filled region, using nested ellipses or joined circular arcs.
Equal sets share contours; empty sets have no
contour. Hover reveals set labels, IDs, and counts; no set legend is displayed.
Each set has a solid palette-colored boundary and translucent fill;
shared arcs interleave their owners' colors. Larger intersecting families first
try compact, complete ellipses, fitting their centers, axes, and label positions
together. Other families use connected circular-arc contours. Blank overlaps
do not imply additional members.
Areas do not represent cardinality. Venn keeps all Boolean regions instead.
Euler defaults to a six-set example with 21 animals: Mammals, Wild cats, Birds,
Pets, Flyers, and Aquatic animals. It combines strict inclusion, disjointness,
pairwise and triple intersections, and Spider outside every set. Its six sets
use six complete ellipses; the entire Wild cats ellipse is inside Mammals.
The gallery's **Example** selector also offers the original three-set family:
**Wild cats ⊂ Mammals**, **Mammals ∩ Birds = ∅**, and Goldfish outside all sets.
Venn uses this three-set example; switching to Venn selects a compatible example automatically.

Standalone files load their example data automatically. Keep `dist/` and
`examples/` together when copying them, or edit `dataUrl` in the HTML settings.
To embed a visualization, use `dist/structviz.js`; see the
[working example](docs/demos/embedded.html).

`examples/` contains only default JS data scripts. Integration demos live in
`docs/demos/`, test data in `tests/fixtures/`, and README preview assets in `docs/assets/`.

## Documentation

- [Usage guide](docs/GUIDE.md): data formats, embedding, themes, configuration, and limits.
- [JSON Schemas](schemas/): graph, tree, Set Family, Tensor/Matrix/Sequence, and theme contracts.
- [Project plan](docs/PROJECT.md): scope and technical decisions.
- [GitHub Pages setup](docs/GUIDE.md#github-pages).

## Development

Requires **Node.js 22+** and npm.

```sh
npm ci
npm run check                     # Core tests and build
npx playwright install chromium   # One-time browser setup
npm run test:browser              # Browser integration checks
```

Use `npm test` or `npm run build` separately when needed. The build regenerates
`index.html` and `dist/`; include these generated files with source changes.
The build precompiles schema validators. `npm test` checks their results and errors
against Ajv; browser checks cover redraw skipping and font measurement cache invalidation.
To use an installed Chrome, run `PLAYWRIGHT_CHANNEL=chrome npm run test:browser`.
For focused Euler verification, `node --test tests/euler.test.js` checks all 256
three-set region patterns, connected multi-set layouts up to 64 sets, compact
six-ellipse layouts, nesting, equality,
empty sets, and dense layouts.
See the [development guide](docs/GUIDE.md#develop) for details.

## Repository preview

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/repository-icicle-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/repository-icicle.svg">
  <img alt="Icicle of Git-tracked repository files" src="docs/assets/repository-icicle.svg">
</picture>

A repository snapshot rendered by StructViz; widths count files.
[Source data](docs/assets/repository-tree.json) · Regenerate with `npm run docs:repo`
(requires the Playwright browser installed above, or `PLAYWRIGHT_CHANNEL=chrome`).

[MIT License](LICENSE)
