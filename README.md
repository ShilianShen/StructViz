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
Each instance loads data only at initialization; file drop and data paste are unsupported.

## Views

| Visualization | Standalone HTML | Example data |
| --- | --- | --- |
| Icicle | [rooted-tree-icicle.html](dist/rooted-tree-icicle.html) | [Rooted tree](examples/rooted-tree.js) |
| Tree | [rooted-tree-tree.html](dist/rooted-tree-tree.html) | [Rooted tree](examples/rooted-tree.js) |
| Directed graph | [digraph-force-directed.html](dist/digraph-force-directed.html) | [Digraph](examples/digraph.js) |
| Undirected graph | [graph-force-directed.html](dist/graph-force-directed.html) | [Graph](examples/graph.js) |
| Layered DAG | [dag-layered.html](dist/dag-layered.html) | [DAG](examples/dag.js) |
| Venn (0–3 sets) | [set-family-venn.html](dist/set-family-venn.html) | [Set family](examples/set-family.js) |
| Heatmap (0–2 axes) | [matrix-heatmap.html](dist/matrix-heatmap.html) | [Matrix](examples/matrix.js), [Sequence](examples/sequence.js) |

Tensor uses a shared `shape` and flat numeric `values` format. Matrix is a Tensor
with 0–2 axes; Sequence is a one-axis Matrix. Heatmaps display scalars, sequences,
and two-axis matrices with discrete colors and a numeric legend. Higher-dimensional
Tensors can be validated but require a future visualization.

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
To use an installed Chrome, run `PLAYWRIGHT_CHANNEL=chrome npm run test:browser`.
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
