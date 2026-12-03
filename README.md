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

The renderer page shows only the visualization, with no toolbar, sidebar, forms,
or node selection controls. The navigation page is a short list of renderer links.

- Drop a local JSON data file onto the diagram, or paste JSON directly into the
  page using Ctrl+V / Cmd+V.
- Hold **Shift** while dropping a JSON file to load it as a theme. Drop `{}` as a
  theme to restore the default. Filenames do not determine file meaning.
- Use the `data` and optional `theme` URL parameters when serving the HTML over
  HTTP(S), as shown below.
- Hover a node for its label, ID, leaf count, and weight. Large diagrams scroll
  naturally inside the page.

Invalid input shows an error and preserves the last valid diagram. File pickers,
import dialogs, search, branch focus, zoom controls, and export buttons are deferred.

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
mode uses leaf weights; `sizing=leaves` ignores weights and assigns each leaf
one unit. Zero-weight leaves have no width in weighted mode; use `sizing=leaves` to
display them. Tree Diagram shows every node and uses topological position, not
weight, for spacing. Both renderers preserve `children` order.

No color, coordinate, font, direction, or other presentation key belongs in data.
Unknown node keys are rejected. Put domain-specific values in `attributes`; they
remain metadata and are never interpreted as styling or markup.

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

Renderers and navigation follow the system's light or dark preference automatically.
An open renderer updates when that preference changes, without adding any controls.
Each import merges with the active mode's defaults ([light](themes/default.json),
[dark](themes/dark.json)), including nested `tree` properties. Custom properties
take precedence and remain applied when the system mode changes. Importing `{}`
removes custom overrides and restores automatic colors. Each import replaces the
previous override rather than accumulating overrides. Palettes replace the default
array. Both renderers accept the same
[Theme Schema](schemas/theme.schema.json); only Tree Diagram uses `tree.linkColor`
and `tree.linkWidth`. Loading the dark theme explicitly keeps its colors in either mode.

Shared properties are `background`, `foreground`, `muted`, `surface`, `border`,
`fontFamily`, `fontSize`, `palette`, `borderRadius`, and `gap`. Colors use `#RGB` or
`#RRGGBB`. Font families use local generic fonts: `system-ui`, `monospace`, `serif`,
or `sans-serif`. `gap` is the visual separation between Icicle rectangles;
`borderRadius` rounds their corners. Node text color is calculated for contrast
against the palette. External fonts, CSS strings, and unknown keys are rejected.

Layout settings use URL options, separate from both data and theme. Phase one
does not introduce a configuration file or interactive configuration controls.

## URL loading and embedding

```text
icicle.html?data=examples/tree.json
tree.html?data=examples/tree.json&theme=themes/dark.json
icicle.html?data=examples/tree.json&embed=true&sizing=leaves
tree.html?direction=right
icicle.html?direction=right&sizing=leaves
```

| Parameter | Values / behavior |
| --- | --- |
| `data` | Relative or absolute HTTP(S) JSON URL. |
| `theme` | Optional relative or absolute HTTP(S) theme URL. |
| `embed` | Accepted for compatibility; all renderer pages already show only the diagram. Errors remain visible. |
| `sizing` | Icicle: `weight` (default) or `leaves`. Tree Diagram accepts but ignores it. |
| `direction` | `down` (default) places descendants below their parents; `right` places them to the right. Both renderers support it. |

Direction is a renderer setting, separate from data and theme. Child order runs
left to right in `down` mode and top to bottom in `right` mode. Labels stay upright.
The direction parameter also works on local HTML files; only URL-based JSON
loading requires HTTP(S).

URL-encode parameter values containing `&`, `#`, or other reserved characters.
Relative URLs resolve against the HTML URL. Each renderer loads its own data;
local imports are not transferred when navigating to another renderer.

Browsers do **not** allow arbitrary local filesystem access. On a `file://` page,
relative `data=tree.json` cannot load another local file. Drop or paste JSON
instead. HTTP(S) URL loading from `file://` also needs server CORS permission
for that origin. For same-origin examples or iframe embedding, host `dist/` on
GitHub Pages or another static HTTP server. No backend is needed.

## Rendering limits

- JSON inputs: at most **10 MiB** each; at most **20,000 nodes** and **256 edges of
  depth** from the root. These are explicit operational limits, not schema limits.
- Validation, aggregation, and layouts use iterative traversals. SVG elements are
  created per visible node. Narrow Icicle cells and dense tree levels omit labels;
  native hover information remains available. Very large SVGs can still be slow;
  Canvas/WebGL and virtualization are outside phase one.
- The window is the canvas, with 24 px margins (12 px at widths of 600 px or less).
  Diagrams center on each axis when they fit; an overflowing axis starts at its
  leading margin and scrolls, without scaling down the text.
- Icicle uses the available width in `down` mode or height in `right` mode, with
  fixed 64 px depth layers. Tree Diagram keeps its natural node spacing instead
  of stretching to fill the window.
  Resizing repositions the drawing while preserving child order. Labels are
  included when measuring the space needed by a diagram.
- Modern browsers with ES2022, SVG, and ResizeObserver are required. Chromium is
  covered by automated integration tests; other browsers need further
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

Browser tests exercise both renderers opened alone as offline `file://` pages,
verify that no application controls remain, and cover drop, paste, Shift-drop
themes, unsafe text, validation failures, HTTP URL loading, compatibility with
`embed`, stale-request handling, 5,000-node SVG rendering, mobile sizing, and navigation.
They also verify live light/dark changes, persistent custom overrides, and both
README image sources, plus both layout directions and their scroll boundaries.
They start a temporary loopback server only for HTTP tests.
Set `STRUCTVIZ_SCREENSHOT_DIR` to an existing directory to save screenshots.

Development dependencies are deliberately small: [Ajv](https://ajv.js.org/) validates
the shared schemas, [esbuild](https://esbuild.github.io/) bundles each renderer,
and [Playwright](https://playwright.dev/) drives browser verification. Core tests use
Node's built-in runner. There are no installed end-user dependencies or frontend
frameworks.

```text
src/core/              Shared loading, validation, themes, SVG, export helpers
src/renderers/         Renderer entry points and pure layout functions
src/shell.html         Minimal diagram page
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

## Repository structure

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/repository-icicle-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/repository-icicle.svg">
  <img alt="Icicle of Git-tracked repository files" src="docs/assets/repository-icicle.svg">
</picture>

A snapshot of `git ls-files`: widths count files, not bytes.
The image selects light or dark colors to match the viewing theme.
[Tree JSON](examples/repository-tree.json) · Regenerate with `npm run docs:repo`.
