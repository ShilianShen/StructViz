import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const repo = fileURLToPath(new URL('../', import.meta.url));
const paths = [...new Set(execFileSync('git', ['ls-files', '-z'], {
  cwd: repo, encoding: 'utf8',
}).split('\0').filter(Boolean))];
if (!paths.length) throw new Error('The repository has no tracked files.');

const data = { id: '.', label: 'StructViz', attributes: { kind: 'directory' }, children: [] };
const directories = new Map([['', data]]);
for (const path of paths) {
  const parts = path.split('/');
  let parent = data;
  for (let index = 0; index < parts.length; index++) {
    const id = parts.slice(0, index + 1).join('/');
    const directory = index < parts.length - 1;
    let node = directory ? directories.get(id) : undefined;
    if (!node) {
      node = { id, label: parts[index], attributes: { kind: directory ? 'directory' : 'file' } };
      if (directory) {
        node.children = [];
        directories.set(id, node);
      }
      parent.children.push(node);
    }
    parent = node;
  }
}
for (const directory of directories.values()) {
  directory.children.sort((a, b) => {
    const byKind = Number(!a.children) - Number(!b.children);
    return byKind || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0);
  });
}

const structure = { vertices: [], edges: [] };
const stack = [{ node: data, parent: null }];
while (stack.length) {
  const { node, parent } = stack.pop();
  const { children = [], ...vertex } = node;
  structure.vertices.push(vertex);
  if (parent !== null) structure.edges.push({ source: parent, target: node.id });
  for (let index = children.length - 1; index >= 0; index--) stack.push({ node: children[index], parent: node.id });
}
// Export the same renderer used by standalone pages and components. The browser
// supplies real font metrics; no separate SVG layout or truncation rules live here.
const bundled = await build({
  stdin: {
    resolveDir: repo,
    sourcefile: 'repository-export.js',
    contents: `
      import { createRenderer } from './src/core/app.js';
      window.renderRepository = (data, colorScheme, count) => {
        const renderer = createRenderer('icicle', {
          viewer: document.getElementById('viewport'),
          errorBox: document.getElementById('error'),
          themeElement: document.documentElement,
          config: { sizing: 'leaves', colorScheme }, data,
        });
        if (renderer.error) throw renderer.error;
        const svg = document.querySelector('#viewport > svg');
        const title = document.createElementNS(svg.namespaceURI, 'title');
        title.id = 'title';
        title.textContent = 'StructViz repository icicle';
        const description = document.createElementNS(svg.namespaceURI, 'desc');
        description.id = 'description';
        description.textContent = count + ' Git-tracked files. Widths count files; leaf labels run from top to bottom.';
        svg.prepend(title, description);
        svg.removeAttribute('aria-label');
        svg.setAttribute('aria-labelledby', 'title description');
        const result = new XMLSerializer().serializeToString(svg);
        renderer.destroy();
        return result;
      };
    `,
  },
  bundle: true, write: false, format: 'iife', target: 'es2022',
});
const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
const images = new Map();
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 430 } });
  await page.setContent(`<!doctype html><html><head><style>${styles}</style></head><body>
    <main id="viewport" aria-label="Visualization"></main><p id="error" hidden></p>
  </body></html>`);
  await page.addScriptTag({ content: bundled.outputFiles[0].text });
  for (const colorScheme of ['light', 'dark']) {
    const svg = await page.evaluate(({ data, colorScheme, count }) =>
      window.renderRepository(data, colorScheme, count), { data: structure, colorScheme, count: paths.length });
    images.set(colorScheme, svg.replace(/></g, '>\n<') + '\n');
  }
} finally {
  await browser.close();
}

await mkdir(new URL('../docs/assets/', import.meta.url), { recursive: true });
await writeFile(new URL('../docs/assets/repository-tree.json', import.meta.url), `${JSON.stringify(structure, null, 2)}\n`);
await writeFile(new URL('../docs/assets/repository-icicle.svg', import.meta.url), images.get('light'));
await writeFile(new URL('../docs/assets/repository-icicle-dark.svg', import.meta.url), images.get('dark'));
console.log(`Generated repository Tree JSON and light/dark README icicles from ${paths.length} Git-tracked files using the shared renderer.`);
