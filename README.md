# StructViz

English | [Chinese](README.zh-CN.md)

**One structure. Many perspectives.**

A small, open-source toolkit for declarative structure visualization. Give it JSON;
open an HTML file. No installation, server, CDN, or remote runtime is required by
the person viewing a diagram.

- **Data** describes what is.
- **Renderer** describes how to see it.
- **Theme** describes how it looks.

The first release supports **Icicle Plot** and **Tree Diagram**, using exactly the
same ordered Tree data format. SVG is the rendering format. Other structures and
renderers remain future work; see [project scope](docs/PROJECT.md).

## Open a renderer

Download the built distribution from the `structviz-standalone` GitHub Actions
artifact, or build it locally using the developer commands below. Unzip it and open
`dist/index.html`. You may also copy **just `icicle.html` or `tree.html`** anywhere
and open it directly. The built-in example and default theme work offline.

1. Click **Open data** to select a local JSON file, or drag a file onto the page.
2. Alternatively, choose **Paste / URL** to paste JSON text or request a JSON URL.
3. Optionally choose **Open theme**. Partial themes override the default theme.
4. Select a node to inspect it. Hover for its label, ID, leaf count, and weight.
5. Double-click a branch, or use **Focus this branch**, to view its subtree.
6. Use **All nodes** to return, search by label or exact ID, or export SVG / PNG.

The **Drop as** control explicitly selects Data or Theme; filenames do not determine
file meaning. Invalid input shows an error and preserves the last valid diagram.
Keyboard users can Tab to the selected SVG node and use arrows, Home, and End to
move through the visible nodes. Enter or Space selects a node.

Local file contents stay in the browser. The application has no analytics or
automatic remote requests. URL loading only requests the JSON URLs you supply,
without cookies or a referrer. It requires the remote server to permit CORS.

## Tree data v1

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

The root object is itself a node. There is no renderer-specific envelope.

| Property | Meaning |
| --- | --- |
| `id` | Required nonempty string, unique across the entire tree. |
| `label` | Optional display label; defaults to `id`. Plain text only. |
| `children` | Optional ordered array of child nodes. Missing or empty means leaf. |
| `weight` | Optional finite, nonnegative **leaf** weight; defaults to 1. |
| `attributes` | Optional object containing logical domain metadata. |

Internal nodes cannot declare `weight`: their area is the sum of their descendant
leaf weights. The total tree weight must be positive and finite. Icicle's default
width mode is **Leaf weight**; **Leaf count** ignores weights and assigns each leaf
one unit. Zero-weight leaves have no width in weighted mode; choose Leaf count to
display them. Tree Diagram shows every node and uses topological position, not
weight, for spacing. Both renderers preserve `children` order.

No color, coordinate, font, direction, or other presentation key belongs in data.
Unknown node keys are rejected. Put domain-specific values in `attributes`; they
are shown as JSON and never interpreted as styling or markup.

The portable [Tree JSON Schema](schemas/tree.schema.json) uses JSON Schema draft-07.
Runtime validation also checks global ID uniqueness, resource limits, and aggregate
weights, which the schema alone does not express. Runtime node validation derives
from the same schema and traverses the tree iteratively.

See [the shared example](examples/tree.json) and
[the minimal example](examples/minimal-tree.json).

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

Each import merges with [the default](themes/default.json), including nested `tree`
properties. It replaces the previous override rather than accumulating overrides.
Palettes replace the default array. Both renderers accept the same
[Theme Schema](schemas/theme.schema.json); only Tree Diagram uses `tree.linkColor`
and `tree.linkWidth`. [A dark theme](themes/dark.json) is included.

Shared properties are `background`, `foreground`, `muted`, `surface`, `border`,
`fontFamily`, `fontSize`, `palette`, `borderRadius`, and `gap`. Colors use `#RGB` or
`#RRGGBB`. Font families use local generic fonts: `system-ui`, `monospace`, `serif`,
or `sans-serif`. `gap` is the visual separation between Icicle rectangles;
`borderRadius` rounds their corners. Node text color is calculated for contrast
against the palette. External fonts, CSS strings, and unknown keys are rejected.

Layout and interaction settings are renderer controls or URL options, separate
from both data and theme. Phase one does not introduce a configuration file.

## URL loading and embedding

```text
icicle.html?data=examples/tree.json
tree.html?data=examples/tree.json&theme=themes/dark.json
icicle.html?data=examples/tree.json&embed=true&sizing=leaves
```

| Parameter | Values / behavior |
| --- | --- |
| `data` | Relative or absolute HTTP(S) JSON URL. |
| `theme` | Optional relative or absolute HTTP(S) theme URL. |
| `embed` | `true` hides application controls; default `false`. Errors remain visible. |
| `sizing` | Icicle: `weight` (default) or `leaves`. Tree Diagram accepts but ignores it. |

URL-encode parameter values containing `&`, `#`, or other reserved characters.
Relative URLs resolve against the HTML URL. Switching renderers preserves URL
parameters; imported local files and transient UI state are not transferred.

Browsers do **not** allow arbitrary local filesystem access. On a `file://` page,
relative `data=tree.json` cannot load another local file. Use the picker, drop, or
paste instead. HTTP(S) URL loading from `file://` also needs server CORS permission
for that origin. For same-origin examples or iframe embedding, host `dist/` on
GitHub Pages or another static HTTP server. No backend is needed.

## Limits and exports

- JSON inputs: at most **10 MiB** each; at most **20,000 nodes** and **256 edges of
  depth** from the root. These are explicit operational limits, not schema limits.
- Validation, aggregation, and layouts use iterative traversals. SVG elements are
  created per visible node. Narrow Icicle cells and dense tree levels omit labels;
  selection, tooltips, search, and branch focus remain available. Very large SVGs
  can still be slow; Canvas/WebGL and virtualization are outside phase one.
- Zoom changes the scrollable drawing size. Fit scales a Tree Diagram to its
  available width; focusing a branch is more useful for reading a wide tree.
- Exports contain the **currently focused branch**, with an explicit background,
  text styling, and theme colors. SVG remains vector. PNG is automatically bounded
  to 16 megapixels and an 8,192-pixel maximum side, so large exports are downscaled.
- Modern browsers with ES2022, SVG, native dialogs, and ResizeObserver are required.
  Chromium is covered by automated integration tests; other browsers need further
  compatibility verification.

## Develop

Use Node.js **22 or newer** and npm:

```sh
npm ci
npm run check
```

`check` runs core tests and produces `dist/`. The build embeds the JavaScript,
dependencies, CSS, default theme, example data, and license notices directly in
each renderer. `dist/index.html` links to the two renderers. Sample JSON, themes,
schemas, and license files are also copied into `dist/` for static hosting.
Generated files and dependencies are ignored by Git.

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

Browser tests exercise both renderers opened as offline `file://` pages, local
imports, paste, drop, unsafe text, validation failures, themes, focus, keyboard
navigation, SVG/PNG downloads, HTTP URL loading, embed mode, stale-request handling,
5,000-node SVG rendering, mobile sizing, and navigation. They start a temporary
loopback server only for HTTP tests. Set `STRUCTVIZ_SCREENSHOT_DIR` to an existing
directory to save desktop and mobile screenshots.

Development dependencies are deliberately small: [Ajv](https://ajv.js.org/) validates
the shared schemas, [esbuild](https://esbuild.github.io/) bundles each renderer,
and [Playwright](https://playwright.dev/) drives browser verification. Core tests use
Node's built-in runner. There are no installed end-user dependencies or frontend
frameworks.

```text
src/core/              Shared loading, validation, themes, UI, SVG, exports
src/renderers/         Renderer entry points and pure layout functions
src/shell.html         Shared renderer interface
src/index.html         Navigation page
schemas/               Portable JSON Schema contracts
themes/                Default and example theme
examples/              Shared logical data
scripts/build.mjs      Self-contained HTML build
tests/                 Core and browser tests
dist/                  Generated release / GitHub Pages content
```

For a new compatible Tree renderer, reuse the Tree schema, normalized tree,
loaders, and themes. Add a renderer entry point and build target; avoid defining
a new data format for a different view of the same structure.

## GitHub Pages

The Verify workflow tests changes and uploads `dist/` as a downloadable artifact.
To publish, select **GitHub Actions** as the repository's Pages source, then run
the **Publish GitHub Pages** workflow manually. It builds and verifies the project,
uploads `dist/`, and deploys it. No deployment occurs until that workflow is run.
Each renderer also works when downloaded from the published site and opened alone.

## License

[MIT](LICENSE). Bundled dependencies retain their license notices inside each
renderer and in `dist/THIRD_PARTY_NOTICES.txt`.
