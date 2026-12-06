import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { createServer } from 'node:http';
import { readFile, writeFile, readdir, mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { readExample } from './helpers/examples.js';
import { mergeTheme } from '../src/core/theme.js';
import { textColor } from '../src/core/svg.js';
import allRegionsFamily from './fixtures/set-family-all-regions.json' with { type: 'json' };
import { precompiledSchemasPlugin } from '../scripts/precompile-schemas.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const kinds = ['icicle', 'tree', 'digraph', 'graph', 'dag'];
const allKinds = [...kinds, 'venn', 'euler', 'heatmap'];
const graphKinds = ['digraph', 'graph', 'dag'];
const rendererFiles = {
  icicle: 'rooted-tree-icicle.html', tree: 'rooted-tree-tree.html',
  digraph: 'digraph-force-directed.html', graph: 'graph-force-directed.html', dag: 'dag-layered.html',
  venn: 'set-family-venn.html', euler: 'set-family-euler.html', heatmap: 'matrix-heatmap.html',
};
const exampleNames = { icicle: 'rooted-tree', tree: 'rooted-tree', digraph: 'digraph', graph: 'graph', dag: 'dag', venn: 'set-family', euler: 'set-family-multiple', heatmap: 'matrix' };
const exampleFiles = [...new Set([...Object.values(exampleNames), 'tensor', 'sequence'])];
const star = (id, vertices) => ({
  vertices: [{ id }, ...vertices], edges: vertices.map(vertex => ({ source: id, target: vertex.id })) });
const chainData = ids => ({ vertices: ids.map(id => ({ id })),
  edges: ids.slice(1).map((id, index) => ({ source: ids[index], target: id })) });
assert.deepEqual((await readdir(path.join(root, 'dist'))).sort(),
  ['structviz.js', ...Object.values(rendererFiles)].sort(),
  'The distribution must contain only eight standalone renderers and one component script');
assert.deepEqual((await readdir(path.join(root, 'examples'))).sort(), exampleFiles.map(name => `${name}.js`).sort(),
  'Examples must contain only structure-named JS data, with one shared rooted-tree dataset');
const graphSamples = Object.fromEntries(await Promise.all(graphKinds.map(async kind =>
  [kind, await readExample(kind)])));
const sample = await readExample('rooted-tree');
const familySample = await readExample('set-family');
const multiFamilySample = await readExample('set-family-multiple');
const matrixSample = await readExample('matrix');
const tensorSample = await readExample('tensor');
const sequenceSample = await readExample('sequence');
const isolated = await mkdtemp(path.join(tmpdir(), 'structviz-browser-'));
for (const kind of allKinds) {
  const file = path.join(root, 'dist', rendererFiles[kind]);
  const html = await readFile(file, 'utf8');
  const config = JSON.parse(html.match(/<script id="structviz-config" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(config.direction, 'down');
  assert.equal(config.dataUrl, `../examples/${exampleNames[kind]}.js`, 'Published defaults must reference the shared root example directory');
  assert.equal(config.themeUrl, null);
}
await cp(path.join(root, 'dist/structviz.js'), path.join(isolated, 'structviz.js'));
await cp(path.join(root, 'index.html'), path.join(isolated, 'index.html'));
await cp(path.join(root, 'dist'), path.join(isolated, 'dist'), { recursive: true });
await cp(path.join(root, 'examples'), path.join(isolated, 'examples'), { recursive: true });
const fixtures = new Map();
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (fixtures.has(pathname)) {
    response.setHeader('Content-Type', pathname.endsWith('.js') ? 'text/javascript' : 'text/html');
    response.end(fixtures.get(pathname));
    return;
  }
  let directory = path.join(root, 'dist');
  let relative = decodeURIComponent(pathname);
  if (relative === '/index.html') {
    directory = path.resolve(root);
  } else if (relative.startsWith('/site/')) {
    directory = path.resolve(root);
    relative = relative.slice('/site'.length);
  } else for (const folder of ['examples', 'schemas', 'themes', 'dist', 'docs', 'tests']) {
    if (relative.startsWith(`/${folder}/`)) {
      directory = path.join(root, folder);
      relative = relative.slice(folder.length + 1);
      break;
    }
  }
  const file = path.resolve(directory, `.${relative}`);
  if (!file.startsWith(directory + path.sep)) { response.writeHead(403).end(); return; }
  if (pathname === '/slow.json') {
    setTimeout(() => { response.setHeader('Content-Type', 'application/json'); response.end('{"vertices":[{"id":"late"}],"edges":[]}'); }, 500);
    return;
  }
  if (pathname === '/slow.js') {
    setTimeout(() => { response.setHeader('Content-Type', 'text/javascript'); response.end('window.STRUCTVIZ_DATA = {"vertices":[{"id":"late-script"}],"edges":[]};'); }, 500);
    return;
  }
  try {
    const bytes = await readFile(file);
    response.setHeader('Content-Type', file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'text/javascript' : 'application/json');
    response.end(bytes);
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  const context = await browser.newContext({ colorScheme: 'light' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /<svg>|<rect>|<path>|<circle>/.test(message.text())) errors.push(message.text());
  });
  const requests = [];
  page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });

  // Test fixtures expose the real renderer only to destroy and recreate instances
  // with different initialization data. Production pages expose no update hook.
  const runtime = await build({
    stdin: { contents: "export { boot, createRenderer } from './src/core/app.js';", resolveDir: root },
    bundle: true, write: false, format: 'iife', globalName: 'fixtureRuntime', target: 'es2022',
    plugins: [precompiledSchemasPlugin()],
  });
  const fixtureRuntime = runtime.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  let fixtureId = 0;
  async function rendererURL(kind, config = {}, transport = 'file') {
    const template = await readFile(path.join(isolated, 'dist', rendererFiles[kind]), 'utf8');
    const block = /(<script id="structviz-config" type="application\/json">)[\s\S]*?(<\/script>)/;
    assert.ok(block.test(template), 'The standalone HTML must retain its editable config block');
    const text = typeof config === 'string' ? config : JSON.stringify(config, null, 2);
    const html = template.replace(block, (_, open, close) => `${open}\n${text}\n${close}`)
      .replace(/<script>[\s\S]*?<\/script>/, () =>
        `<script>${fixtureRuntime}\nwindow.fixtureKind = ${JSON.stringify(kind)}; window.fixtureRenderer = fixtureRuntime.boot(window.fixtureKind);</script>`);
    const name = `${kind}-config-${++fixtureId}.html`;
    if (transport === 'http') {
      fixtures.set(`/${name}`, html);
      return `${base}/${name}`;
    }
    const file = path.join(isolated, name);
    await writeFile(file, html);
    return pathToFileURL(file).href;
  }

  async function ensureFixture() {
    if (await page.evaluate(() => Boolean(window.fixtureRenderer))) return;
    const settings = await page.evaluate(() => ({
      config: JSON.parse(document.getElementById('structviz-config').textContent),
      base: location.href,
    }));
    const kind = Object.keys(rendererFiles).find(kind => settings.base.includes(rendererFiles[kind]));
    assert.ok(kind, `Unknown standalone fixture: ${settings.base}`);
    for (const key of ['dataUrl', 'themeUrl']) {
      if (settings.config[key]) settings.config[key] = new URL(settings.config[key], settings.base).href;
    }
    await page.goto(await rendererURL(kind, settings.config));
    if (settings.config.dataUrl) await page.waitForFunction(() => fixtureRenderer.data || fixtureRenderer.error);
  }

  async function initializeData(value) {
    await ensureFixture();
    await page.evaluate(data => {
      const config = { ...fixtureRenderer.config, dataUrl: null };
      const theme = fixtureRenderer.theme;
      fixtureRenderer.destroy();
      document.getElementById('viewport').replaceChildren();
      document.getElementById('error').textContent = '';
      window.fixtureRenderer = fixtureRuntime.createRenderer(window.fixtureKind, {
        viewer: document.getElementById('viewport'), errorBox: document.getElementById('error'),
        themeElement: document.documentElement, config, data, theme,
      });
    }, typeof value === 'string' ? JSON.parse(value) : value);
  }

  async function setTheme(value) {
    await ensureFixture();
    await page.evaluate(theme => fixtureRenderer.setTheme(theme), value);
  }

  async function openWithSample(url) {
    await page.goto(url);
    const dataUrl = await page.locator('#structviz-config').evaluate(element => JSON.parse(element.textContent).dataUrl);
    if (dataUrl) {
      await page.waitForSelector('[data-node="structviz"]');
      assert.equal(await page.locator('#error').isVisible(), false);
    } else {
      assert.equal(await page.locator('#viewport > svg').count(), 0, 'Renderers must start empty without a data source');
      assert.equal(await page.locator('#error').isVisible(), false);
    }
    await initializeData(sample);
    await page.waitForSelector('[data-node="structviz"]');
  }

  async function assertMinimalPage() {
    assert.equal(await page.locator('button, input, select, textarea, aside, header, footer, dialog, [role="button"], [tabindex]').count(), 0);
    assert.equal(await page.locator('body > *:not(main):not(script):not(#error)').count(), 0);
    assert.equal(await page.locator('#viewport > svg').count(), 1);
  }

  async function assertBackground(color, scheme) {
    if (scheme) await page.waitForFunction(expected => document.documentElement.style.colorScheme === expected, scheme);
    await page.waitForFunction(expected => document.querySelector('#viewport > svg > rect')?.getAttribute('fill') === expected, color);
    if (color === 'transparent') {
      assert.equal(await page.locator('body').evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)');
    }
  }

  async function assertViewportLayout() {
    const geometry = await page.evaluate(() => {
      const viewer = document.getElementById('viewport');
      const viewport = viewer.getBoundingClientRect();
      const diagram = viewer.querySelector('svg > g').getBoundingClientRect();
      return {
        x: diagram.left - viewport.left + viewer.scrollLeft,
        y: diagram.top - viewport.top + viewer.scrollTop,
        width: diagram.width, height: diagram.height,
        viewportWidth: viewer.clientWidth, viewportHeight: viewer.clientHeight,
      };
    });
    const padding = geometry.viewportWidth <= 600 ? 12 : 24;
    assert.ok(Math.abs(geometry.x - Math.max(padding, (geometry.viewportWidth - geometry.width) / 2)) < 1,
      `Unexpected horizontal placement: ${JSON.stringify(geometry)}`);
    assert.ok(Math.abs(geometry.y - Math.max(padding, (geometry.viewportHeight - geometry.height) / 2)) < 1,
      `Unexpected vertical placement: ${JSON.stringify(geometry)}`);
    return geometry;
  }

  async function assertPlainLabels(scope) {
    const styles = await scope.evaluate(element => {
      // Query and read styles together: a resize can replace SVG nodes between protocol calls.
      const root = element?.shadowRoot ?? element ?? document;
      return [...root.querySelectorAll('svg text')].map(node => {
        const style = getComputedStyle(node);
        return { fill: node.getAttribute('fill'), stroke: style.stroke, filter: style.filter };
      });
    });
    assert.ok(styles.length > 0);
    assert.ok(styles.every(style => ['#000000', '#ffffff'].includes(style.fill) && style.stroke === 'none' && style.filter === 'none'),
      `All diagram labels must be plain black/white text without outlines or filters: ${JSON.stringify(styles)}`);
    assert.equal(await scope.locator('[data-element] rect').count(), 0, 'Venn labels must not have background rectangles');
  }

  async function assertIcicleContrast(scope) {
    const labels = await scope.locator('[data-node]').evaluateAll(nodes => nodes.flatMap(node => {
      const fill = node.querySelector('[data-shape]').getAttribute('fill');
      return [...node.querySelectorAll('text')].map(label => ({ fill, text: label.getAttribute('fill') }));
    }));
    assert.ok(labels.length > 0);
    for (const label of labels) assert.equal(label.text, textColor(label.fill), 'Icicle labels must contrast with their actual cell fill');
  }

  async function assertSetLabelContrast(scheme) {
    const { sets, labels } = await page.locator('svg').evaluate(svg => ({
      sets: [...svg.querySelectorAll('[data-set]')].map(group => {
        const shape = group.querySelector('circle, [data-contour]');
        return shape ? { color: shape.getAttribute('fill'), opacity: Number(shape.getAttribute('fill-opacity')) } : null;
      }),
      labels: [...svg.querySelectorAll('[data-element]')].flatMap(group => {
        const text = group.querySelector('text');
        return text ? [{ mask: Number(group.dataset.membership), fill: text.getAttribute('fill') }] : [];
      }),
    }));
    assert.ok(labels.length > 0);
    const background = scheme === 'dark' ? '#000000' : '#ffffff';
    for (const label of labels) {
      const overlays = sets.filter((set, index) => set && (label.mask & (1 << index)));
      assert.equal(label.fill, textColor(background, overlays),
        `Set labels must composite their painted regions over the ${scheme} mode background`);
    }
  }

  const deepTreeIds = Array.from({ length: 16 }, (_, index) => `level-${index}`);
  const deepTree = chainData(deepTreeIds);
  async function treeFills() {
    return page.locator('[data-node] [data-shape]').evaluateAll(nodes => nodes.map(node => node.getAttribute('fill')));
  }
  for (const kind of ['icicle', 'tree']) {
    for (const direction of ['down', 'right']) {
      await page.goto(await rendererURL(kind, { direction }));
      await initializeData(deepTree);
      for (const scheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: scheme });
        await assertBackground('transparent', scheme);
        const { palette } = mergeTheme({}, scheme);
        const fills = await treeFills();
        assert.deepEqual(fills.slice(0, palette.length), palette,
          `${kind} must continue cycling through colors at every depth in ${direction} mode`);
        for (let index = 1; index < fills.length; index++) {
          assert.notEqual(fills[index], fills[index - 1], 'A deep chain must not inherit one color from its top-level branch');
        }
        assert.equal(fills[palette.length], fills[0], 'Tree colors must repeat when the palette is exhausted');
        await initializeData({ ...deepTree, vertices: [...deepTree.vertices].reverse() });
        assert.deepEqual(await treeFills(), fills, 'Vertex array order must not change rooted-tree colors');
      }
      await setTheme({ palette: ['#123456', '#abcdef'] });
      assert.deepEqual(await treeFills(), deepTreeIds.map((_, index) => index % 2 ? '#abcdef' : '#123456'));
      await setTheme({ palette: ['#abc'] });
      assert.deepEqual([...new Set(await treeFills())], ['#abc'], 'A single-color custom palette must remain valid');
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR) {
        await setTheme({});
        await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-deep-colors-${direction}.png`) });
      }
    }
  }
  await page.emulateMedia({ colorScheme: 'light' });

  for (const direction of ['down', 'right']) {
    await page.goto(await rendererURL('icicle', { direction, dataUrl: 'examples/rooted-tree.js' }));
    await page.locator('[data-node="structviz"] text').waitFor();
    for (const scheme of ['light', 'dark', 'light']) {
      await page.emulateMedia({ colorScheme: scheme });
      await assertBackground('transparent', scheme);
      await assertIcicleContrast(page);
      await assertPlainLabels(page);
    }
    await setTheme({ foreground: '#123456', palette: ['#000000', '#ffffff'] });
    await page.emulateMedia({ colorScheme: 'dark' });
    await assertBackground('transparent', 'dark');
    assert.deepEqual(await page.locator('[data-node] text').evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('fill')))].sort()),
      ['#000000', '#ffffff'], 'Icicle must choose black and white from cell contrast, independently of foreground');
    assert.equal(await page.locator('[data-node="structviz"] text').getAttribute('fill'), '#ffffff');
    await setTheme({});
    assert.equal(await page.locator('[data-node="structviz"] text').getAttribute('fill'), textColor(mergeTheme({}, 'dark').palette[0]));
  }
  await page.emulateMedia({ colorScheme: 'light' });

  for (const kind of ['tree', ...graphKinds]) {
    await page.goto(await rendererURL(kind, { dataUrl: `examples/${exampleNames[kind]}.js` }));
    await page.locator('[data-node] text').first().waitFor();
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await assertBackground('transparent', scheme);
      assert.deepEqual(await page.locator('svg text').evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('fill')))]),
        [scheme === 'dark' ? '#ffffff' : '#000000'], 'Transparent canvases retain the active mode label contrast');
    }
    for (const [background, color] of [['#ffffff', '#000000'], ['#000000', '#ffffff']]) {
      await setTheme({ background, foreground: '#ff00ff', muted: '#ff00ff' });
      await assertPlainLabels(page);
      assert.deepEqual(await page.locator('svg text').evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('fill')))]), [color],
        `${kind} node and edge labels must use contrast against the canvas`);
    }
  }
  await page.emulateMedia({ colorScheme: 'light' });

  // Matrix is a Tensor specialization; heatmaps preserve coordinates across transposition.
  async function assertHeatmapLegend() {
    const geometry = await page.locator('svg').evaluate(svg => {
      const cells = [...svg.querySelectorAll('[data-cell] rect')].map(cell => cell.getBoundingClientRect());
      const legend = svg.querySelector('[data-legend]').getBoundingClientRect();
      const bins = [...svg.querySelectorAll('[data-bin] rect')].map(bin => bin.getBoundingClientRect());
      const values = [...svg.querySelectorAll('[data-cell]')].map(cell => Number(cell.dataset.value));
      return { right: Math.max(...cells.map(cell => cell.right)),
        gridCenter: (Math.min(...cells.map(cell => cell.top)) + Math.max(...cells.map(cell => cell.bottom))) / 2,
        scaleCenter: (Math.min(...bins.map(bin => bin.top)) + Math.max(...bins.map(bin => bin.bottom))) / 2,
        legendLeft: legend.left,
        min: Math.min(...values), max: Math.max(...values),
        ticks: [...svg.querySelectorAll('[data-legend] > text > title')].map(title => Number(title.textContent)),
        cellWidth: cells[0].width, bins: bins.map(bin => ({ x: bin.x, y: bin.y })) };
    });
    assert.ok(geometry.legendLeft >= geometry.right + 12, 'Color scale must sit beside the right edge of the grid');
    assert.ok(Math.abs(geometry.gridCenter - geometry.scaleCenter) < 0.5,
      'Color scale and heatmap grid must share the same vertical center');
    assert.ok(geometry.bins.every(bin => bin.x === geometry.bins[0].x), 'Color bins form one vertical column');
    assert.deepEqual(geometry.ticks, geometry.min === geometry.max ? [geometry.min] : [geometry.min, geometry.max],
      'Color scale labels show only the minimum and maximum, combining equal endpoints');
    for (let index = 1; index < geometry.bins.length; index++) {
      assert.ok(geometry.bins[index].y < geometry.bins[index - 1].y, 'Higher-value bins must appear above lower-value bins');
    }
    return geometry;
  }
  await context.setOffline(true);
  await page.goto(pathToFileURL(path.join(isolated, 'dist', rendererFiles.heatmap)).href);
  await page.locator('[data-cell]').first().waitFor();
  assert.equal(await page.locator('[data-cell]').count(), matrixSample.values.length);
  assert.equal(await page.locator('svg text').filter({ hasText: matrixSample.label }).count(), 0,
    'Heatmap must not display the dataset label as a title');
  assert.ok((await page.locator('svg').getAttribute('aria-label')).includes(matrixSample.label),
    'Dataset label remains available to assistive technology');
  await assertMinimalPage();
  await assertViewportLayout();
  assert.ok((await assertHeatmapLegend()).cellWidth < 64, 'Short labels should produce compact cells');
  const matrixGeometry = await page.locator('[data-cell="1"] rect').evaluate(rect => [rect.x.baseVal.value, rect.y.baseVal.value]);
  await page.goto(await rendererURL('heatmap', { direction: 'right' }));
  await initializeData(matrixSample);
  assert.notDeepEqual(await page.locator('[data-cell="1"] rect').evaluate(rect => [rect.x.baseVal.value, rect.y.baseVal.value]), matrixGeometry);
  assert.deepEqual(await page.locator('[data-cell]').evaluateAll(cells => cells.map(cell => Number(cell.dataset.value))), matrixSample.values);
  assert.match(await page.locator('[data-cell="1"] title').textContent(), /Sensor: North, Day: Tue/);
  assert.equal(await page.locator('[data-cell="1"]').getAttribute('data-coordinates'), '0,1');
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of [1200, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(150);
      await assertBackground('transparent', scheme);
      await assertViewportLayout();
      await assertPlainLabels(page);
      await assertHeatmapLegend();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({
        path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-heatmap-${scheme}-${width}.png`),
      });
    }
  }
  await setTheme({ palette: ['#000', '#fff'] });
  for (const cell of await page.locator('[data-cell]').evaluateAll(cells => cells.map(cell => ({
    fill: cell.querySelector('rect').getAttribute('fill'), text: cell.querySelector('text').getAttribute('fill'),
  })))) assert.equal(cell.text, textColor(cell.fill));
  assert.deepEqual(await page.locator('[data-legend] rect').evaluateAll(rects => rects.map(rect => rect.getAttribute('fill'))), ['#000', '#fff']);
  await setTheme({});
  if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, 'structviz-heatmap-mobile.png') });
  for (const data of [{ shape: [], values: [42] }, sequenceSample, { shape: [2, 2], values: [7, 7, 7, 7] },
    { shape: [1, 3], values: [-Number.MAX_VALUE, 0, Number.MAX_VALUE] }]) {
    await initializeData(data);
    assert.equal(await page.locator('#error').isVisible(), false);
    assert.equal(await page.locator('[data-cell]').count(), data.values.length);
    assert.equal(await page.locator('svg').evaluate(svg => /NaN|Infinity/.test(svg.innerHTML)), false);
    await assertHeatmapLegend();
    if (data === sequenceSample) {
      assert.equal(await page.locator('svg text').filter({ hasText: data.label }).count(), 0);
      assert.equal(await page.locator('svg text').filter({ hasText: /^Index$/ }).count(), 1,
        'Removing the dataset title must preserve the axis heading');
    }
  }
  for (const shape of [[0], [0, 3], [3, 0]]) {
    await initializeData({ shape, values: [] });
    assert.equal(await page.locator('[data-empty]').textContent(), 'Empty Matrix');
    assert.equal(await page.locator('#error').isVisible(), false);
  }
  for (const data of [{ shape: [1, 1, 1], values: [1] }, { shape: [2, 2], values: [1] },
    { shape: [1], values: [1], axes: [{ labels: [] }] }]) {
    await initializeData(data);
    assert.equal(await page.locator('#error').isVisible(), true);
    assert.equal(await page.locator('[data-cell]').count(), 0);
  }
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.emulateMedia({ colorScheme: 'light' });

  // Venn uses its own data contract while sharing input, theme, and lifecycle code.
  await context.setOffline(true);
  await page.goto(pathToFileURL(path.join(isolated, 'dist', rendererFiles.venn)).href);
  await page.locator('[data-element="g"]').waitFor();
  await assertMinimalPage();
  assert.equal(await page.locator('[data-set]').count(), 3);
  assert.equal(await page.locator('[data-element]').count(), 8);
  assert.equal(await page.locator('[data-element="a"]').getAttribute('data-membership'), '3');
  assert.equal(await page.locator('[data-element="d"]').getAttribute('data-membership'), '1');
  assert.equal(await page.locator('[data-element="g"]').getAttribute('data-membership'), '4');
  assert.equal(await page.locator('[data-element="h"]').getAttribute('data-membership'), '0');
  await assertPlainLabels(page);
  await assertViewportLayout();
  const fourSets = { ...familySample, sets: [...familySample.sets, { id: 'D', members: [] }] };
  await initializeData(fourSets);
  assert.match(await page.locator('#error').textContent(), /at most 3 sets/);
  assert.equal(await page.locator('[data-element]').count(), 0, 'Invalid initial data must leave the instance empty');
  await initializeData({ ...familySample, sets: [{ id: 'bad', members: ['missing'] }] });
  assert.match(await page.locator('#error').textContent(), /unknown element/);
  assert.equal(await page.locator('[data-set]').count(), 0);
  await initializeData(familySample);
  assert.equal(await page.locator('#error').isVisible(), false);
  await setTheme({ palette: ['#abc'], fontFamily: 'monospace' });
  assert.equal(await page.locator('[data-set] circle').first().getAttribute('stroke'), '#abc');
  await setTheme({});
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await assertBackground('transparent', scheme);
    await assertSetLabelContrast(scheme);
    for (const width of [1200, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(150);
      await assertViewportLayout();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-venn-${scheme}-${width}.png`) });
    }
  }
  await initializeData(allRegionsFamily);
  await setTheme({ background: '#5a5a5a', foreground: '#ff00ff', palette: ['#fff'] });
  assert.equal(await page.locator('[data-element="a"] text').getAttribute('fill'), '#ffffff');
  assert.equal(await page.locator('[data-element="d"] text').getAttribute('fill'), '#000000');
  assert.equal(await page.locator('[data-element="g"] text').getAttribute('fill'), '#000000');
  assert.equal(await page.locator('[data-element="h"] text').getAttribute('fill'), '#ffffff');
  await assertPlainLabels(page);
  await setTheme({});
  for (let count = 0; count <= 3; count++) {
    await initializeData({ elements: [], sets: familySample.sets.slice(0, count).map(set => ({ ...set, members: [] })) });
    assert.equal(await page.locator('#error').isVisible(), false);
    assert.equal(await page.locator('[data-universe]').count(), 1);
    assert.equal(await page.locator('[data-set]').count(), count);
  }
  await initializeData({ elements: [{ id: '<img src=x onerror=alert(1)>', label: '<script>alert(1)</script>' }], sets: [] });
  assert.equal(await page.locator('svg script, svg img').count(), 0);
  assert.equal(await page.locator('[data-element] title').textContent(), '<script>alert(1)</script>\nID: <img src=x onerror=alert(1)>\nSets: None (outside all sets)');
  const denseFamily = { elements: Array.from({ length: 1000 }, (_, index) => ({ id: String(index) })), sets: [] };
  await initializeData(denseFamily);
  assert.equal(await page.locator('[data-element]').count(), 1000);
  await assertViewportLayout();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(pathToFileURL(path.join(isolated, 'index.html')).href);
  await page.locator('#data-type').selectOption('set-family');
  await page.locator('#visualization').selectOption('venn');
  const venn = page.locator('structviz-venn');
  await venn.locator('[data-element]').first().waitFor();
  assert.equal(await venn.evaluate((element, data) => {
    try { element.data = data; } catch (error) { return /fixed after initialization/.test(error.message); }
    return false;
  }, fourSets), true);
  assert.deepEqual(await venn.evaluate(element => element.data), familySample);
  await venn.evaluate(element => { element.theme = { palette: ['#abc'] }; });
  const downVenn = await venn.locator('[data-set] circle').evaluateAll(circles => circles.map(circle => [circle.getAttribute('cx'), circle.getAttribute('cy')]));
  await page.getByRole('button', { name: 'Transpose visualization' }).click();
  assert.notDeepEqual(await venn.locator('[data-set] circle').evaluateAll(circles => circles.map(circle => [circle.getAttribute('cx'), circle.getAttribute('cy')])), downVenn);
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click();
  assert.equal(await venn.locator('svg > rect').getAttribute('fill'), 'transparent');
  assert.equal(await venn.locator('[data-set] circle').first().getAttribute('stroke'), '#abc');
  await venn.evaluate(element => {
    const parent = element.parentElement;
    element.remove();
    parent.append(element);
  });
  assert.equal(await venn.locator('[data-element]').count(), 8);
  assert.equal(await venn.locator('#error').isVisible(), false);
  assert.equal(await venn.evaluate(element => {
    try { element.data = null; } catch { return true; }
    return false;
  }), true);
  assert.equal(await venn.locator('[data-element]').count(), 8);
  // Euler contours must represent topology as well as element placement.
  await page.goto(pathToFileURL(path.join(isolated, 'dist', rendererFiles.euler)).href);
  await page.locator('[data-element="g"]').waitFor();
  await assertMinimalPage();
  const eulerColors = await page.locator('[data-set]').evaluateAll(groups => groups.map(group => ({
    stroke: group.querySelector('[data-contour]').getAttribute('stroke'),
    fill: group.querySelector('[data-contour]').getAttribute('fill'),
    opacity: Number(group.querySelector('[data-contour]').getAttribute('fill-opacity')),
    dash: group.querySelector('[data-contour]').getAttribute('stroke-dasharray'),
  })));
  assert.equal(new Set(eulerColors.map(color => color.fill)).size, 6, 'Default Euler sets must have distinct palette colors');
  assert.ok(eulerColors.every(color => color.fill === color.stroke && color.opacity > 0.1 && !color.dash),
    'Sets must use visible colored fills and matching solid curves');
  assert.equal(await page.locator('[data-set-label], [data-set-swatch]').count(), 0, 'Euler must not show a set legend');
  assert.deepEqual(await page.locator('[data-set] > title').allTextContents(),
    multiFamilySample.sets.map(set => `${set.label}\nID: ${set.id}\nMembers: ${set.members.length}`),
    'Set identities and cardinalities must remain available on hover');
  async function assertEulerMembership(scope = page) {
    const contours = await scope.locator('[data-contour]').evaluateAll(paths => paths.map(path => path.getAttribute('d')));
    assert.ok(contours.every(path => path.includes('A ') && !/[LHQVCST]/.test(path)), 'Every Euler contour must consist of elliptic arcs');
    const components = await scope.locator('[data-contour]').evaluateAll(paths => paths.map(path => {
      const areas = path.getAttribute('d').split(/(?=M )/).filter(Boolean).map(d => {
        const loop = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        loop.setAttribute('d', d);
        const length = loop.getTotalLength();
        let area = 0;
        let previous = loop.getPointAtLength(0);
        for (let index = 1; index <= 512; index++) {
          const point = loop.getPointAtLength(length * index / 512);
          area += previous.x * point.y - point.x * previous.y;
          previous = point;
        }
        return area;
      });
      const sign = Math.sign(areas.reduce((sum, area) => sum + area, 0));
      return areas.filter(area => area * sign > 1e-3).length;
    }));
    assert.ok(components.every(count => count === 1), 'Each nonempty Euler set must have one connected filled region; holes do not count as components');
    const results = await scope.locator('[data-element]').evaluateAll(groups => groups.map(group => {
      const label = group.querySelector('text');
      const box = label.getBBox();
      const paths = [...group.parentElement.querySelectorAll('[data-set]')].map(set => ({
        id: set.dataset.set, path: set.querySelector('[data-contour]'),
      }));
      return { expected: group.dataset.membership,
        masks: [-0.5, 0, 0.5].flatMap(dx => [-0.5, 0, 0.5].map(dy => {
          const point = new DOMPoint(box.x + box.width * (dx + 0.5), box.y + box.height * (dy + 0.5));
          return String(paths.reduce((mask, { path }, index) => path?.isPointInFill(point) ? mask | (1n << BigInt(index)) : mask, 0n));
        })) };
    }));
    assert.ok(results.length > 0);
    for (const result of results) assert.ok(result.masks.every(mask => mask === result.expected), 'Rendered Euler labels must stay inside their exact contours');
    await assertPlainLabels(scope);
  }
  await assertEulerMembership();
  await assertViewportLayout();
  assert.equal(await page.locator('[data-element]').count(), multiFamilySample.elements.length);
  assert.equal(await page.locator('[data-euler-layout]').getAttribute('data-euler-layout'), 'ellipses');
  if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({
    path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, 'structviz-euler-six-sets.png'), fullPage: true,
  });
  await initializeData(fourSets);
  assert.equal(await page.locator('#error').isVisible(), false);
  assert.equal(await page.locator('[data-element]').count(), familySample.elements.length);
  await assertEulerMembership();
  await initializeData({ ...familySample, sets: [{ id: 'bad', members: ['missing'] }] });
  assert.match(await page.locator('#error').textContent(), /unknown element/);
  const eulerCases = {
    nested: [0, 1, 3, 7], disjoint: [0, 1, 2, 4], equal: [0, 7],
    partition: [0, 3, 5], 'pairwise-only': [0, 3, 5, 6], mixed: [0, 2, 3, 6, 7],
  };
  for (const direction of ['down', 'right']) {
    await page.goto(await rendererURL('euler', { direction }));
    for (const [name, masks] of Object.entries(eulerCases)) {
      const data = { elements: masks.map(mask => ({ id: String(mask), label: `Element ${mask}` })),
        sets: [0, 1, 2].map(index => ({ id: String(index), label: `Set ${index}`,
          members: masks.filter(mask => mask & (1 << index)).map(String) })) };
      await initializeData(data);
      assert.equal(await page.locator('#error').isVisible(), false);
      await assertEulerMembership();
      if (name === 'equal') {
        assert.deepEqual(await page.locator('[data-shared-boundary]').evaluateAll(paths => [...new Set(paths.map(path => path.dataset.owner))]),
          ['0', '1', '2'], 'Coincident boundaries must retain all three set colors');
      }
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR && direction === 'down') await page.screenshot({
        path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-euler-${name}.png`), fullPage: true,
      });
    }
  }
  await initializeData(familySample);
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await assertBackground('transparent', scheme);
    await assertSetLabelContrast(scheme);
    for (const width of [1200, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(150);
      await assertEulerMembership();
      await assertViewportLayout();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({
        path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-euler-${scheme}-${width}.png`), fullPage: true,
      });
    }
  }
  // Multi-set geometry and label contrast must survive both orientations and
  // narrow viewports, as well as the default desktop rendering.
  await initializeData(multiFamilySample);
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const direction of ['down', 'right']) {
      await page.evaluate(direction => fixtureRenderer.setConfig({ ...fixtureRenderer.config, direction }), direction);
      for (const width of [1200, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await page.waitForTimeout(150);
        await assertEulerMembership();
        await assertSetLabelContrast(scheme);
        assert.equal(await page.locator('[data-euler-layout]').getAttribute('data-euler-layout'), 'ellipses',
          'The six-set example must use complete ellipses in both orientations');
        await assertViewportLayout();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({
          path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-euler-six-${scheme}-${direction}-${width}.png`), fullPage: true,
        });
      }
    }
  }
  await initializeData({
    elements: [{ id: 'low' }, { id: 'high' }, { id: 'both' }, { id: 'outside' }],
    sets: Array.from({ length: 64 }, (_, index) => ({ id: String(index),
      members: index === 0 ? ['low', 'both'] : index === 63 ? ['high', 'both'] : [] })),
  });
  await assertEulerMembership();
  assert.equal(await page.locator('[data-element="high"]').getAttribute('data-membership'), String(1n << 63n));
  await page.evaluate(() => fixtureRenderer.setConfig({ ...fixtureRenderer.config, direction: 'down' }));
  for (let count = 0; count <= 3; count++) {
    await initializeData({ elements: [], sets: familySample.sets.slice(0, count).map(set => ({ ...set, members: [] })) });
    assert.equal(await page.locator('#error').isVisible(), false);
    assert.equal(await page.locator('[data-set]').count(), count);
    assert.equal(await page.locator('[data-contour]').count(), 0, 'Empty sets must not introduce enclosed regions');
    assert.equal(await page.locator('[data-set-label], [data-set-swatch]').count(), 0);
    assert.ok((await page.locator('[data-set] > title').allTextContents()).every(title => title.includes('Empty set (no contour)')));
  }
  await initializeData(denseFamily);
  assert.equal(await page.locator('[data-element]').count(), 1000);
  await assertEulerMembership();
  await assertViewportLayout();
  await initializeData({ elements: [{ id: '<img src=x onerror=alert(1)>', label: '<script>alert(1)</script>' }], sets: [] });
  assert.equal(await page.locator('svg script, svg img').count(), 0);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(pathToFileURL(path.join(isolated, 'index.html')).href);
  await page.locator('#data-type').selectOption('set-family');
  await page.locator('#visualization').selectOption('euler');
  const euler = page.locator('structviz-euler');
  await euler.locator('[data-element]').first().waitFor();
  assert.deepEqual(await euler.evaluate(element => element.data), multiFamilySample);
  assert.deepEqual(await page.locator('#example option').evaluateAll(options => options.map(option => option.value)),
    ['set-family-multiple', 'set-family']);
  await assertEulerMembership(euler);
  if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({
    path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, 'structviz-gallery-six-sets.png'), fullPage: true,
  });
  await page.locator('#example').selectOption('set-family');
  await euler.locator('[data-element]').first().waitFor();
  await assertEulerMembership(euler);
  const downEuler = await euler.locator('[data-contour]').evaluateAll(paths => paths.map(path => path.getAttribute('d')));
  await page.getByRole('button', { name: 'Transpose visualization' }).click();
  assert.notDeepEqual(await euler.locator('[data-contour]').evaluateAll(paths => paths.map(path => path.getAttribute('d'))), downEuler);
  await assertEulerMembership(euler);
  await euler.evaluate(element => { element.theme = { palette: ['#abc'] }; });
  assert.equal(await euler.locator('[data-contour]').first().getAttribute('stroke'), '#abc');
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click();
  assert.equal(await euler.locator('svg > rect').getAttribute('fill'), 'transparent');
  await euler.evaluate(element => { const parent = element.parentElement; element.remove(); parent.append(element); });
  assert.deepEqual(await euler.evaluate(element => element.data), familySample);
  assert.equal(await euler.evaluate(element => element.error), null);
  await assertEulerMembership(euler);
  await page.locator('#example').selectOption('set-family-multiple');
  await euler.locator('[data-element]').first().waitFor();
  assert.deepEqual(await euler.evaluate(element => [element.config.direction, element.config.colorScheme]), ['right', 'dark']);
  await assertEulerMembership(euler);
  await page.locator('#visualization').selectOption('venn');
  await page.locator('structviz-venn [data-element]').first().waitFor();
  assert.deepEqual(await page.locator('#example option').evaluateAll(options => options.map(option => option.value)), ['set-family']);
  assert.deepEqual(await page.locator('structviz-venn').evaluate(element => element.data), familySample);
  assert.equal(await page.locator('structviz-venn').evaluate(element => element.error), null);
  await page.locator('#data-type').selectOption('rooted-tree');
  assert.equal(await page.locator('#example-control').isVisible(), false);
  await context.setOffline(false);

  await page.goto(pathToFileURL(path.join(isolated, 'index.html')).href);
  const initialization = await page.evaluate(data => {
    const element = document.createElement('structviz-icicle');
    element.style.cssText = 'width:800px;height:400px';
    element.data = data;
    element.config = { colorScheme: 'light' };
    let drawings = 0, measurements = 0;
    const createElementNS = document.createElementNS;
    const measureText = CanvasRenderingContext2D.prototype.measureText;
    document.createElementNS = function(namespace, tag, ...args) {
      if (tag === 'svg') drawings++;
      return createElementNS.call(this, namespace, tag, ...args);
    };
    CanvasRenderingContext2D.prototype.measureText = function(...args) {
      measurements++;
      return measureText.apply(this, args);
    };
    try {
      document.body.append(element);
      return { drawings, measurements, nodes: element.shadowRoot.querySelectorAll('[data-node]').length,
        labels: [...element.shadowRoot.querySelectorAll('[data-node] text')].map(text => text.textContent),
        error: element.error?.message ?? null };
    } finally {
      document.createElementNS = createElementNS;
      CanvasRenderingContext2D.prototype.measureText = measureText;
      element.remove();
    }
  }, star('performance-root', Array.from({ length: 4999 }, (_, index) => ({ id: `performance-${index}` }))));
  assert.equal(initialization.error, null);
  assert.equal(initialization.nodes, 5000);
  assert.deepEqual(initialization.labels, ['performance-root']);
  assert.equal(initialization.drawings, 1, `Initialization must draw once: ${JSON.stringify(initialization)}`);
  assert.ok(initialization.measurements <= 2, `Hidden leaf labels must not be measured: ${JSON.stringify(initialization)}`);
  console.log(`Dense Icicle initialization: ${initialization.drawings} SVG draw, ${initialization.measurements} font measurements, ${initialization.nodes} nodes.`);

  const redraws = await page.evaluate(data => {
    const element = document.createElement('structviz-tree');
    element.style.cssText = 'width:800px;height:400px';
    element.data = data;
    element.config = { colorScheme: 'light' };
    let measurements = 0;
    const measureText = CanvasRenderingContext2D.prototype.measureText;
    CanvasRenderingContext2D.prototype.measureText = function(...args) {
      if (String(args[0]).startsWith('cache-')) measurements++;
      return measureText.apply(this, args);
    };
    const svg = () => element.shadowRoot.querySelector('svg');
    try {
      document.body.append(element);
      const initialMeasurements = measurements;
      const original = svg();
      const config = element.config;
      element.config = { ...config };
      const unchangedSVG = svg() === original;
      element.config = { ...config, direction: 'up' };
      element.config = config;
      const clearedError = element.error === null && svg() === original;
      measurements = 0;
      element.config = { ...config, direction: 'right' };
      const transposed = svg() !== original;
      element.theme = { palette: ['#abc'] };
      const reusedMeasurements = measurements;
      const color = element.shadowRoot.querySelector('[data-shape]').getAttribute('fill');
      measurements = 0;
      element.theme = { fontSize: 17 };
      const resizedFontMeasurements = measurements;
      measurements = 0;
      element.theme = { fontSize: 17, fontFamily: 'serif' };
      const changedFamilyMeasurements = measurements;
      measurements = 0;
      document.fonts.dispatchEvent(new Event('loadingdone'));
      const loadedFontMeasurements = measurements;
      element.remove();
      measurements = 0;
      document.fonts.dispatchEvent(new Event('loadingdone'));
      return { initialMeasurements, unchangedSVG, clearedError, transposed, reusedMeasurements,
        color, resizedFontMeasurements, changedFamilyMeasurements, loadedFontMeasurements,
        destroyedMeasurements: measurements };
    } finally {
      CanvasRenderingContext2D.prototype.measureText = measureText;
      element.remove();
    }
  }, star('cache-root', Array.from({ length: 5 }, (_, index) => ({ id: `cache-node-${index}` }))));
  assert.ok(redraws.initialMeasurements > 0);
  assert.equal(redraws.unchangedSVG, true, 'Identical config must preserve the existing SVG');
  assert.equal(redraws.clearedError, true, 'Unchanged valid config must still clear a previous config error');
  assert.equal(redraws.transposed, true, 'Direction changes must still redraw');
  assert.equal(redraws.reusedMeasurements, 0, 'Direction and palette changes must reuse font metrics');
  assert.equal(redraws.color, '#abc');
  assert.ok(redraws.resizedFontMeasurements > 0, 'Font size changes must invalidate measurements');
  assert.ok(redraws.changedFamilyMeasurements > 0, 'Font family changes must invalidate measurements');
  assert.ok(redraws.loadedFontMeasurements > 0, 'Loaded web fonts must invalidate measurements');
  assert.equal(redraws.destroyedMeasurements, 0, 'Disconnected components must release font listeners');

  const minimal = JSON.parse(await readFile(path.join(root, 'tests/fixtures/minimal-tree.json'), 'utf8'));
  const unequalDepths = {
    vertices: ['root', 'shallow.txt', 'branch', 'deep.txt'].map(id => ({ id })),
    edges: [{ source: 'root', target: 'shallow.txt' }, { source: 'root', target: 'branch' }, { source: 'branch', target: 'deep.txt' }],
  };
  for (const direction of ['down', 'right']) {
    await page.goto(await rendererURL('icicle', { direction }));
    await initializeData(unequalDepths);
    await page.locator('[data-node="deep.txt"] text').waitFor();
    const leaves = await page.locator('[data-node="shallow.txt"], [data-node="deep.txt"]').evaluateAll((elements, direction) => elements.map(element => {
      const shape = element.querySelector('[data-shape]');
      const text = element.querySelector('text');
      const rectangle = shape.getBoundingClientRect();
      const label = text.getBoundingClientRect();
      return { boundary: Number(shape.getAttribute(direction === 'down' ? 'y' : 'x')) + Number(shape.getAttribute(direction === 'down' ? 'height' : 'width')),
        length: Number(shape.getAttribute(direction === 'down' ? 'height' : 'width')),
        rotated: text.getAttribute('transform')?.includes('rotate(90)') ?? false,
        contained: label.left >= rectangle.left && label.right <= rectangle.right && label.top >= rectangle.top && label.bottom <= rectangle.bottom };
    }), direction);
    assert.ok(Math.abs(leaves[0].boundary - leaves[1].boundary) < 0.001, 'All leaves must extend to one boundary');
    for (const leaf of leaves) {
      assert.equal(leaf.rotated, direction === 'down');
      assert.ok(leaf.contained, 'Leaf text must fit within its extended cell');
    }
    assert.equal(await page.locator('[data-node="branch"] text[transform]').count(), 0, 'Internal labels stay horizontal');
    assert.ok(leaves[1].length < 160, 'Short leaf labels must not retain the old 160px minimum or fill the viewport');
    const originalViewport = page.viewportSize();
    await page.setViewportSize(direction === 'down' ? { ...originalViewport, height: originalViewport.height + 300 } :
      { ...originalViewport, width: originalViewport.width + 300 });
    await page.waitForTimeout(100);
    const resizedLength = await page.locator('[data-node="deep.txt"] [data-shape]').getAttribute(direction === 'down' ? 'height' : 'width');
    assert.ok(Math.abs(Number(resizedLength) - leaves[1].length) < 0.001, 'Spare viewport depth must not stretch leaf cells');
    const longLabel = 'A complete leaf label that needs more room than the old terminal layer allowed'.repeat(2);
    for (const extraWidth of [0, 8]) {
      if (extraWidth) await page.evaluate(extra => {
        // Canvas and SVG advances can differ across platforms. Keep SVG text
        // unchanged while exercising a conservative Canvas width measurement.
        const original = CanvasRenderingContext2D.prototype.measureText;
        CanvasRenderingContext2D.prototype.measureText = function(text) {
          const metrics = original.call(this, text);
          return new Proxy(metrics, { get(target, key) {
            const value = Reflect.get(target, key, target);
            return key === 'width' ? value + extra : value;
          } });
        };
      }, extraWidth);
      await initializeData({ ...unequalDepths, vertices: unequalDepths.vertices.map(vertex =>
        vertex.id === 'deep.txt' ? { ...vertex, label: longLabel } : vertex) });
      await page.waitForFunction(label => document.querySelector('[data-node="deep.txt"] text')?.textContent === label, longLabel);
      const fitted = await page.locator('[data-node="deep.txt"]').evaluate((element, direction) => {
        const text = element.querySelector('text');
        const shape = element.querySelector('[data-shape]');
        const style = getComputedStyle(text);
        const context = document.createElement('canvas').getContext('2d');
        context.font = `${style.fontSize} ${style.fontFamily}`;
        return { length: Number(shape.getAttribute(direction === 'down' ? 'height' : 'width')),
          measured: context.measureText(text.textContent).width, text: text.getComputedTextLength() };
      }, direction);
      assert.ok(Math.abs(fitted.length - fitted.measured - 20) < 0.001,
        `Terminal depth must follow the Canvas measurement plus padding: ${JSON.stringify(fitted)}`);
      assert.ok(fitted.text <= fitted.length - 20 + 0.5,
        `The complete SVG label must fit inside the padded terminal cell: ${JSON.stringify(fitted)}`);
    }
    await page.setViewportSize(originalViewport);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const kind of kinds) {
    for (const direction of ['down', 'right']) {
      await page.goto(await rendererURL(kind, { direction }));
      const label = kind === 'icicle' ? 'iiiiiiiiii' : 'An isolated vertex with a complete descriptive label';
      await initializeData({ vertices: [{ id: 'label-fit', label }], edges: [] });
      await page.locator('[data-node="label-fit"] text').waitFor();
      assert.equal(await page.locator('[data-node="label-fit"] text').textContent(), label,
        `${kind}/${direction} must show the complete label when its measured width fits`);
      await assertViewportLayout();
      for (const fontFamily of ['system-ui', 'monospace', 'serif']) {
        await setTheme({ fontFamily, fontSize: 20 });
        const longLabel = 'WWW 中文 e\u0301 👩‍🔬 '.repeat(80);
        await initializeData({ vertices: [{ id: 'label-fit', label: longLabel }], edges: [] });
        const fit = await page.locator('[data-node="label-fit"]').evaluate((element, kind) => {
          const text = element.querySelector('text');
          const shape = element.querySelector('[data-shape]');
          const viewport = document.getElementById('viewport');
          return { text: text.textContent, width: text.getComputedTextLength(),
            available: kind === 'icicle' ? Number(shape.getAttribute(text.hasAttribute('transform') ? 'height' : 'width')) - 20 : viewport.clientWidth - 48 };
        }, kind);
        if (kind === 'icicle') assert.equal(fit.text, longLabel, 'Leaf depth must adapt to the complete label in every font');
        else assert.ok(fit.text.endsWith('…'), 'Oversized labels must still be shortened');
        assert.ok(fit.width <= fit.available + 0.5, `Measured ${fontFamily} text must stay inside its available width`);
        if (kind === 'icicle') {
          await initializeData({ vertices: [{ id: 'internal-root', label: longLabel }, { id: 'leaf' }],
            edges: [{ source: 'internal-root', target: 'leaf' }] });
          assert.ok((await page.locator('[data-node] text').first().textContent()).endsWith('…'),
            'Internal labels must still fit the fixed layer bounds');
        }
      }
      if (kind !== 'icicle') {
        await setTheme({});
        await initializeData(star('label-group', Array.from({ length: 4 }, (_, index) => ({
          id: `neighbor-${index}`, label: 'A long descriptive label beside another vertex',
        }))));
        const labels = await page.locator('[data-node] text').evaluateAll(elements => elements.map(element => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y, width, height };
        }));
        for (let first = 0; first < labels.length; first++) {
          for (let second = first + 1; second < labels.length; second++) {
            const a = labels[first], b = labels[second];
            assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y,
              `${kind}/${direction} node labels must not overlap`);
          }
        }
      }
    }
  }
  for (const kind of ['icicle', 'tree']) {
    await context.setOffline(true);
    const url = pathToFileURL(path.join(isolated, 'dist', rendererFiles[kind])).href;
    await openWithSample(url);
    await initializeData(minimal);
    await page.reload();
    await page.waitForSelector('svg [data-node="structviz"]');
    assert.equal(await page.locator('[data-node="root"]').count(), 0, 'Reloading must reload external data rather than session imports');
    await initializeData(sample);
    await page.waitForSelector('svg [data-node="structviz"]');
    assert.equal(await page.locator('svg [data-node]').count(), 13);
    await assertMinimalPage();
    await assertBackground('transparent', 'light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await assertBackground('transparent', 'dark');
    assert.equal(await page.locator('[data-node="structviz"] [data-shape]').getAttribute('fill'), mergeTheme({}, 'dark').palette[0]);
    assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), 'dark');
    await setTheme({ palette: ['#abc'], tree: { linkWidth: 3 } });
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('transparent', 'light');
    assert.equal(await page.locator('[data-node="structviz"] [data-shape]').getAttribute('fill'), '#abc');
    if (kind === 'tree') {
      assert.equal(await page.locator('svg path').first().getAttribute('stroke'), '#a3a3a3');
      assert.equal(await page.locator('svg path').first().getAttribute('stroke-width'), '3');
    }
    await page.emulateMedia({ colorScheme: 'dark' });
    await assertBackground('transparent', 'dark');
    assert.equal(await page.locator('[data-node="structviz"] [data-shape]').getAttribute('fill'), '#abc');
    if (kind === 'tree') assert.equal(await page.locator('svg path').first().getAttribute('stroke'), '#737373');
    await setTheme({ background: '#121212', foreground: '#fafafa' });
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('#121212');
    assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), 'dark');
    await setTheme({});
    await assertBackground('transparent', 'light');
    await initializeData(minimal);
    await page.waitForSelector('svg [data-node="root"]');
    assert.equal(await page.locator('svg [data-node]').count(), 6);
    assert.match(await page.locator('[data-node="A"] title').textContent(), /ID: A.*Leaves: 2/s);
    const beforeClick = await page.locator('#viewport').innerHTML();
    await page.locator('[data-node="A"] [data-shape]').dblclick();
    assert.equal(await page.locator('#viewport').innerHTML(), beforeClick, 'Nodes must not select or focus subtrees');
    await initializeData({ vertices: [{ id: '<script>alert(1)</script>', label: '<img src=x onerror=alert(1)>' }], edges: [] });
    assert.match(await page.locator('svg title').textContent(), /<img src=x onerror=alert\(1\)>/);
    assert.equal(await page.locator('#viewport img').count(), 0);
    await initializeData(minimal);
    await initializeData({ vertices: [{ id: 'bad' }, { id: 'bad' }], edges: [] });
    assert.match(await page.locator('#error').textContent(), /Duplicate/);
    await setTheme({ background: '#000000' });
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--background') === '#000000');
    assert.equal(await page.locator('svg').count(), 0);
    assert.match(await page.locator('#error').textContent(), /Duplicate/, 'A theme must not clear a data error');
    await initializeData(minimal);
    assert.equal(await page.locator('#error').isVisible(), false);
    await setTheme({ background: 'invalid' });
    await page.waitForSelector('#error:not([hidden])');
    assert.match(await page.locator('#error').textContent(), /Invalid theme/);
    assert.equal(await page.locator('svg>rect').getAttribute('fill'), '#000000');
    await setTheme({});
    assert.equal(await page.locator('#error').isVisible(), false);
    assert.equal(requests.length, 0, 'Standalone renderer must make no HTTP requests');
    await assertMinimalPage();
  }

  for (const kind of ['icicle', 'tree']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    const url = pathToFileURL(path.join(isolated, 'dist', rendererFiles[kind])).href;
    await openWithSample(url);
    const defaultShapes = await page.locator('[data-shape]').evaluateAll(elements => elements.map(element => [...element.attributes].map(attribute => [attribute.name, attribute.value])));
    await openWithSample(await rendererURL(kind, { direction: 'down' }));
    const explicitShapes = await page.locator('[data-shape]').evaluateAll(elements => elements.map(element => [...element.attributes].map(attribute => [attribute.name, attribute.value])));
    assert.deepEqual(explicitShapes, defaultShapes, 'Explicit down mode must preserve the default geometry');
    const rightURL = await rendererURL(kind, { direction: 'right' });
    await openWithSample(rightURL);
    await page.waitForTimeout(150);
    await assertViewportLayout();
    await assertMinimalPage();
    const positions = await page.locator('[data-node="structviz"] [data-shape], [data-node="data"] [data-shape], [data-node="renderers"] [data-shape], [data-node="themes"] [data-shape]').evaluateAll(elements =>
      elements.map(element => ({
        x: Number(element.getAttribute(element.tagName === 'circle' ? 'cx' : 'x')),
        y: Number(element.getAttribute(element.tagName === 'circle' ? 'cy' : 'y')),
      })));
    assert.ok(positions[1].x > positions[0].x, 'Children must be right of their parent');
    assert.ok(positions[1].y < positions[2].y && positions[2].y < positions[3].y, 'Sibling order must run top to bottom');
    assert.equal(await page.locator('svg text[transform]').count(), 0, 'Labels must stay upright');
    if (kind === 'icicle') {
      const heights = await page.locator('[data-node="tree"] [data-shape], [data-node="graph"] [data-shape]').evaluateAll(elements => elements.map(element => Number(element.getAttribute('height'))));
      assert.ok(Math.abs((heights[0] + 3) / (heights[1] + 3) - 2) < 1e-8, 'Weights must control heights in rightward mode');
      const before = await page.locator('[data-node="structviz"] [data-shape]').getAttribute('height');
      await page.setViewportSize({ width: 1440, height: 600 });
      await page.waitForTimeout(150);
      const after = await page.locator('[data-node="structviz"] [data-shape]').getAttribute('height');
      assert.ok(Number(after) < Number(before), 'Rightward icicles must adapt to the available height');
      await assertViewportLayout();
    }
    await initializeData(star('dense', Array.from({ length: 4999 }, (_, index) => ({ id: `dense-${index}` }))));
    assert.equal(await page.locator('[data-node]').count(), 5000);
    await assertViewportLayout();
    if (kind === 'icicle') assert.equal(await page.locator('[data-node="dense-0"] text').count(), 0, 'Thin horizontal strips must omit crowded labels');

    const deep = chainData([...Array.from({ length: 29 }, (_, index) => `depth-${index}`), 'last-depth']);
    await initializeData(deep);
    await page.locator('#viewport').evaluate(element => element.scrollTo(0, 0));
    const geometry = await assertViewportLayout();
    assert.ok(geometry.width > geometry.viewportWidth, 'Deep rightward trees must overflow horizontally');
    await page.locator('#viewport').evaluate(element => { element.scrollLeft = element.scrollWidth; });
    const lastRight = await page.locator('[data-node="last-depth"]').evaluate(element => element.getBoundingClientRect().right);
    const viewportRight = await page.locator('#viewport').evaluate(element => element.getBoundingClientRect().left + element.clientWidth);
    assert.ok(lastRight <= viewportRight - 23, 'The deepest rightward node must remain reachable');

    for (const scheme of ['light', 'dark']) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await openWithSample(rightURL);
      await page.emulateMedia({ colorScheme: scheme });
      await assertBackground('transparent', scheme);
      await page.waitForTimeout(150);
      await assertViewportLayout();
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-right-${scheme}.png`) });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    await assertViewportLayout();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-right-dark-mobile.png`) });
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('transparent', 'light');
  }
  assert.equal(requests.length, 0, 'Both directions must work offline without HTTP requests');
  await page.goto(await rendererURL('icicle', { direction: 'left' }));
  await page.waitForSelector('#error:not([hidden])');
  assert.match(await page.locator('#error').textContent(), /direction must be down or right/);

  const configured = await rendererURL('icicle', { direction: 'right' });
  await openWithSample(`${configured}?direction=down&data=missing.json&theme=missing.json&embed=invalid&sizing=invalid`);
  assert.equal(await page.locator('#error').isVisible(), false, 'Address-bar parameters must not configure the renderer');
  const rootBox = await page.locator('[data-node="structviz"] [data-shape]').evaluate(element => ({
    width: Number(element.getAttribute('width')), height: Number(element.getAttribute('height')),
  }));
  assert.ok(rootBox.height > rootBox.width, 'The saved HTML config must control direction');
  assert.equal(requests.length, 0, 'Ignored address parameters must not trigger URL requests');

  for (const kind of graphKinds) {
    const data = graphSamples[kind];
    const url = pathToFileURL(path.join(isolated, 'dist', rendererFiles[kind])).href;
    await page.setViewportSize({ width: 1200, height: 800 });
    await page.goto(url);
    await page.locator(`[data-node="${data.vertices[0].id}"]`).waitFor();
    assert.equal(await page.locator('#error').isVisible(), false, 'Local data scripts must load automatically');
    assert.equal(await page.locator('[data-node]').count(), data.vertices.length);
    assert.equal(await page.locator('[data-edge]').count(), data.edges.length);
    assert.equal(await page.locator('[data-edge] path[marker-end]').count(), kind === 'graph' ? 0 : data.edges.length);
    await assertMinimalPage();
    await assertViewportLayout();
    assert.match(await page.locator('[data-node] title').first().textContent(), /ID:/);
    assert.match(await page.locator('[data-edge] title').first().textContent(), kind === 'graph' ? /—/ : /→/);
    if (kind === 'digraph') {
      const routes = await page.locator('[data-source="client"][data-target="gateway"] path, [data-source="gateway"][data-target="client"] path').evaluateAll(paths => paths.map(element => element.getAttribute('d')));
      assert.equal(new Set(routes).size, 2, 'Reciprocal edges must have different routes');
      assert.match(await page.locator('[data-source="events"][data-target="events"] path').getAttribute('d'), /C/);
      assert.match(await page.locator('[data-source="client"][data-target="gateway"] title').textContent(), /request/);
      assert.match(await page.locator('[data-source="events"][data-target="events"] title').textContent(), /retry/);
      await initializeData({ ...data, edges: data.edges.map((edge, index) => index === 0 ? { ...edge, label: 42 } : edge) });
      assert.match(await page.locator('#error').textContent(), /Invalid graph/);
      assert.equal(await page.locator('[data-edge]').count(), 0);
      await initializeData(data);
    }
    const coordinates = await page.locator('[data-shape]').evaluateAll(nodes => nodes.map(node => [node.getAttribute('cx'), node.getAttribute('cy')]));
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await assertBackground('transparent', scheme);
      assert.deepEqual(await page.locator('[data-shape]').evaluateAll(nodes => nodes.map(node => [node.getAttribute('cx'), node.getAttribute('cy')])), coordinates,
        'Theme changes must not rerun graph layout');
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-${scheme}.png`) });
    }
    await setTheme({ graph: { edgeColor: '#abc', edgeWidth: 3 } });
    assert.equal(await page.locator('[data-edge] path').first().getAttribute('stroke'), '#abc');
    assert.equal(await page.locator('[data-edge] path').first().getAttribute('stroke-width'), '3');
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('transparent', 'light');
    assert.equal(await page.locator('[data-edge] path').first().getAttribute('stroke'), '#abc');
    await setTheme({});
    await initializeData({ vertices: data.vertices, edges: [{ source: data.vertices[0].id, target: 'missing' }] });
    assert.match(await page.locator('#error').textContent(), /unknown node/);
    assert.equal(await page.locator('[data-edge]').count(), 0, 'Invalid initial data must leave the graph empty');
    if (kind === 'dag') {
      await initializeData(graphSamples['digraph']);
      assert.match(await page.locator('#error').textContent(), /directed cycle/);
      assert.equal(await page.locator('[data-node]').count(), 0);
    }
    await initializeData({ vertices: [{ id: '<script>', label: '<img src=x onerror=alert(1)>' }], edges: kind === 'dag' ? [] : [{ source: '<script>', target: '<script>', label: '<svg onload=alert(1)>' }] });
    assert.equal(await page.locator('[data-node]').count(), 1);
    assert.equal(await page.locator('#viewport img, #viewport script, #viewport svg svg').count(), 0);
    await initializeData({ vertices: [], edges: [] });
    assert.equal(await page.locator('svg').count(), 0, 'An empty graph clears the drawing');
    await initializeData(data);
    assert.equal(await page.locator('#error').isVisible(), false);
    await page.setViewportSize({ width: 390, height: 650 });
    await page.waitForTimeout(150);
    await assertViewportLayout();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-mobile.png`) });
    await page.reload();
    await page.locator(`[data-node="${data.vertices[0].id}"]`).waitFor();
    assert.equal(await page.locator('#error').isVisible(), false);

    await page.goto(await rendererURL(kind, { direction: 'right' }));
    await initializeData(data);
    if (kind === 'dag') {
      const positions = await page.locator('[data-shape]').evaluateAll(nodes => Object.fromEntries(nodes.map(node => [node.parentNode.getAttribute('data-node'), Number(node.getAttribute('cx'))])));
      for (const edge of data.edges) assert.ok(positions[edge.target] > positions[edge.source], 'Every DAG edge must advance in the selected direction');
      const chain = { vertices: Array.from({ length: 300 }, (_, index) => ({ id: `chain-${index}` })), edges: Array.from({ length: 299 }, (_, index) => ({ source: `chain-${index}`, target: `chain-${index + 1}` })) };
      await initializeData(chain);
      assert.equal(await page.locator('[data-node]').count(), 300);
      await page.locator('#viewport').evaluate(element => { element.scrollLeft = element.scrollWidth; });
      assert.equal(await page.locator('[data-node="chain-299"]').evaluate(element => {
        const box = element.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth;
      }), true);
    }
    await page.emulateMedia({ colorScheme: 'light' });
  }
  assert.equal(requests.length, 0, 'Graph renderers must load external data scripts offline without HTTP requests');

  for (const kind of ['dag', 'digraph', 'graph']) {
    await page.goto(await rendererURL(kind, { dataUrl: 'examples/rooted-tree.js' }));
    await page.locator('[data-node="structviz"]').waitFor();
    assert.equal(await page.locator('[data-node]').count(), sample.vertices.length);
    assert.equal(await page.locator('[data-edge]').count(), sample.edges.length);
    assert.equal(await page.locator('#error').isVisible(), false, 'Tree JS data must be directly compatible with all graph views');
  }
  await page.goto(await rendererURL('tree', { dataUrl: null }));
  await initializeData('{"id":"legacy","children":[{"id":"child"}]}');
  await page.waitForSelector('#error:not([hidden])');
  assert.match(await page.locator('#error').textContent(), /Invalid tree data/);
  await initializeData(sample);
  await page.locator('[data-node="structviz"]').waitFor();
  assert.equal(await page.locator('#error').isVisible(), false);

  const scriptFixtures = {
    'no-data.js': 'void 0;',
    'invalid-data.js': 'window.STRUCTVIZ_DATA = {vertices:[{id:"duplicate"},{id:"duplicate"}],edges:[]};',
    'non-json.js': 'window.STRUCTVIZ_DATA = {vertices:[{id:"non-json",attributes:{value:Infinity}}],edges:[]};',
    'syntax-error.js': 'window.STRUCTVIZ_DATA = ;',
    'runtime-error.js': 'throw new Error("Example data failed");',
    'first-data.js': 'window.initialScriptLoads = (window.initialScriptLoads ?? 0) + 1; window.STRUCTVIZ_DATA = {vertices:[{id:"first-script"}],edges:[]};',
    'second-data.js': 'window.STRUCTVIZ_DATA = {vertices:[{id:"second-script"},{id:"second-child"}],edges:[{"source": "second-script", "target": "second-child"}]};',
  };
  for (const [name, source] of Object.entries(scriptFixtures)) await writeFile(path.join(isolated, name), source);
  async function assertIgnoresImports(scope, expectedData = null) {
    const result = await scope.evaluate(element => {
      const target = element ?? document;
      const root = element?.shadowRoot ?? document;
      const before = root.querySelector('#viewport').innerHTML;
      window.droppedScriptExecuted = false;
      const transfer = new DataTransfer();
      transfer.items.add(new File(['window.droppedScriptExecuted = true; window.STRUCTVIZ_DATA = {vertices:[{id:"replacement"}],edges:[]};'], 'data.js'));
      const drop = new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true });
      const pasteData = new DataTransfer();
      pasteData.setData('text/plain', '{"vertices":[{"id":"replacement"}],"edges":[]}');
      const paste = new ClipboardEvent('paste', { clipboardData: pasteData, bubbles: true, cancelable: true });
      const dragover = new DragEvent('dragover', { dataTransfer: transfer, bubbles: true, cancelable: true });
      target.dispatchEvent(dragover);
      target.dispatchEvent(drop);
      target.dispatchEvent(paste);
      const themeDrop = new DragEvent('drop', { dataTransfer: transfer, shiftKey: true, bubbles: true, cancelable: true });
      target.dispatchEvent(themeDrop);
      return { before, consumed: [dragover, drop, paste, themeDrop].some(event => event.defaultPrevented) };
    });
    await page.waitForTimeout(30);
    assert.equal(result.consumed, false, 'The renderer must not consume drop or paste events');
    assert.equal(await page.evaluate(() => droppedScriptExecuted), false, 'Dropped JS must never execute');
    const current = scope === page ? page.locator('#viewport') : scope.locator('#viewport');
    assert.equal(await current.innerHTML(), result.before, 'Drop and paste must leave the diagram unchanged');
    if (expectedData) assert.deepEqual(await scope.evaluate(element => element.data), expectedData);
  }
  for (const kind of allKinds) {
    await page.goto(pathToFileURL(path.join(isolated, 'dist', rendererFiles[kind])).href);
    await page.locator(kind === 'heatmap' ? '[data-cell]' : ['venn', 'euler'].includes(kind) ? '[data-element]' : '[data-node]').first().waitFor();
    await assertIgnoresImports(page);
    assert.equal(await page.locator('#error').isVisible(), false);
    assert.equal(await page.evaluate(() => 'STRUCTVIZ_DATA' in window), false, 'Initial scripts must release their captured global');
  }
  for (const [name, message] of [
    ['missing.js', /Could not load data script/],
    ['no-data.js', /must assign window.STRUCTVIZ_DATA/],
    ['invalid-data.js', /Duplicate/],
    ['non-json.js', /JSON-compatible/],
    ['syntax-error.js', /Data script failed/],
    ['runtime-error.js', /Data script failed/],
  ]) {
    await page.goto(await rendererURL('tree', { dataUrl: name }));
    await page.waitForSelector('#error:not([hidden])');
    assert.match(await page.locator('#error').textContent(), message);
    assert.equal(await page.locator('svg').count(), 0, 'Failed scripts must not reuse other script payloads');
    await initializeData(minimal);
    await page.locator('[data-node="root"]').waitFor();
    assert.equal(await page.locator('#error').isVisible(), false);
  }
  await page.goto(await rendererURL('tree', { dataUrl: null }));
  assert.equal(await page.locator('svg').count(), 0, 'A standalone copy with no source remains empty');
  assert.equal(await page.locator('#error').isVisible(), false);
  await initializeData(minimal);
  await page.locator('[data-node="root"]').waitFor();

  await context.setOffline(false);
  for (const kind of kinds) {
    await page.goto(`${base}/${rendererFiles[kind]}`);
    await page.waitForSelector(`[data-node="${graphSamples[kind]?.vertices[0].id ?? 'structviz'}"]`);
    assert.equal(await page.locator('[data-node]').count(), graphSamples[kind]?.vertices.length ?? 13);
    assert.equal(await page.locator('#error').isVisible(), false);
  }
  for (const kind of ['icicle', 'tree']) {
    await page.goto(await rendererURL(kind, { dataUrl: 'tests/fixtures/minimal-tree.json', themeUrl: 'themes/dark.json' }, 'http'));
    await page.waitForSelector('[data-node="root"]');
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--background') === 'transparent' && document.documentElement.style.getPropertyValue('--foreground') === '#ffffff');
    await assertMinimalPage();
    assert.equal(await page.locator('#error').isVisible(), false);
  }
  await page.goto(await rendererURL('tree', { dataUrl: 'missing.json', themeUrl: 'themes/dark.json' }, 'http'));
  await page.waitForSelector('#error:not([hidden])');
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--background') === 'transparent' && document.documentElement.style.getPropertyValue('--foreground') === '#ffffff');
  assert.match(await page.locator('#error').textContent(), /HTTP 404/);
  assert.equal(await page.locator('#viewport > svg').count(), 0, 'Failed data loading must not show fallback data');
  await page.goto(await rendererURL('icicle', '{'));
  await page.waitForSelector('#error:not([hidden])');
  assert.match(await page.locator('#error').textContent(), /Renderer config is not valid JSON/);
  await page.goto(await rendererURL('icicle', { direciton: 'right' }));
  await page.waitForSelector('#error:not([hidden])');
  assert.match(await page.locator('#error').textContent(), /Unknown renderer setting: direciton/);
  await page.goto(await rendererURL('icicle', { dataUrl: 'tree.json' }));
  await page.waitForSelector('#error:not([hidden])');
  assert.match(await page.locator('#error').textContent(), /HTTP\(S\).*local JS/s);
  for (const [source, id] of [['slow.json', 'late'], ['slow.js', 'late-script']]) {
    await page.goto(await rendererURL('icicle', { dataUrl: source }, 'http'), { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('#viewport > svg').count(), 0, 'Initial source loading may be asynchronous');
    await assertIgnoresImports(page);
    await page.locator(`[data-node="${id}"]`).waitFor();
    assert.equal(await page.locator('[data-node="replacement"]').count(), 0);
  }

  for (const kind of ['icicle', 'tree']) {
    await openWithSample(`${base}/${rendererFiles[kind]}`);
    await initializeData(star('large', Array.from({ length: 4999 }, (_, index) => ({ id: `node-${index}` }))));
    assert.equal(await page.locator('svg [data-node]').count(), 5000);
    await assertMinimalPage();
    await openWithSample(`${base}/${rendererFiles[kind]}`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);
    await assertViewportLayout();
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}.png`) });
    await page.emulateMedia({ colorScheme: 'dark' });
    await assertBackground('transparent', 'dark');
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-dark.png`) });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Scrolling must stay inside the diagram');
    await assertMinimalPage();
    await assertViewportLayout();
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-dark-mobile.png`) });
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('transparent', 'light');
  }

  for (const kind of ['icicle', 'tree']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openWithSample(`${base}/${rendererFiles[kind]}`);
    await page.waitForTimeout(150);
    await assertViewportLayout();
    const original = await page.locator('[data-node="light"] [data-shape]').evaluate(element => ({
      x: element.getAttribute('cx'), y: element.getAttribute('y'), height: element.getAttribute('height'),
    }));
    await page.setViewportSize({ width: 800, height: 500 });
    await page.waitForTimeout(150);
    await assertViewportLayout();
    const resized = await page.locator('[data-node="light"] [data-shape]').evaluate(element => ({
      x: element.getAttribute('cx'), y: element.getAttribute('y'), height: element.getAttribute('height'),
    }));
    if (kind === 'tree') assert.deepEqual(resized, original, 'Resize must preserve tree spacing');
    else {
      assert.equal(resized.height, original.height, 'Leaf depth must follow text rather than viewport depth');
      assert.equal(await page.locator('[data-node="structviz"] [data-shape]').getAttribute('height'), '61', 'Internal layers must retain their height');
    }

    await initializeData({ vertices: [{ id: 'single', label: 'A single node with a long label' }], edges: [] });
    await assertViewportLayout();
    await assertMinimalPage();

    const deep = chainData(Array.from({ length: 30 }, (_, index) => `deep-${index}`));
    await initializeData(deep);
    const deepGeometry = await assertViewportLayout();
    assert.ok(deepGeometry.height > deepGeometry.viewportHeight);
    assert.ok(Math.abs(deepGeometry.y - 24) < 1, 'Deep trees must start at the top margin');
    await page.locator('#viewport').evaluate(element => { element.scrollTop = element.scrollHeight; });
    const lastBottom = await page.locator('[data-node="deep-29"]').evaluate(element => element.getBoundingClientRect().bottom);
    const viewportBottom = await page.locator('#viewport').evaluate(element => element.getBoundingClientRect().top + element.clientHeight);
    assert.ok(lastBottom <= viewportBottom - 23, 'The final node must be reachable with its bottom margin');

    await initializeData(star('wide', Array.from({ length: 30 }, (_, index) => ({ id: `wide-${index}` }))));
    await page.locator('#viewport').evaluate(element => element.scrollTo(0, 0));
    const wideGeometry = await assertViewportLayout();
    if (kind === 'tree') {
      assert.ok(wideGeometry.width > wideGeometry.viewportWidth);
      assert.ok(Math.abs(wideGeometry.x - 24) < 1, 'Wide trees must start at the left margin');
      await page.locator('#viewport').evaluate(element => { element.scrollLeft = element.scrollWidth; });
      const lastRight = await page.locator('[data-node="wide-29"]').evaluate(element => element.getBoundingClientRect().right);
      const viewportRight = await page.locator('#viewport').evaluate(element => element.getBoundingClientRect().left + element.clientWidth);
      assert.ok(lastRight <= viewportRight - 23, 'The final node must be reachable with its right margin');
      const before = await page.locator('#viewport').evaluate(element => element.scrollLeft);
      await page.emulateMedia({ colorScheme: 'dark' });
      await assertBackground('transparent', 'dark');
      assert.equal(await page.locator('#viewport').evaluate(element => element.scrollLeft), before, 'Theme changes must preserve the scroll position');
      await page.emulateMedia({ colorScheme: 'light' });
      await assertBackground('transparent', 'light');
    } else assert.ok(wideGeometry.width <= wideGeometry.viewportWidth, 'Icicle must retain the available width');
  }
  await openWithSample(await rendererURL('icicle', { sizing: 'leaves' }));
  const boxes = await page.locator('[data-node="light"] [data-shape], [data-node="tree"] [data-shape]').evaluateAll(nodes => nodes.map(node => Number(node.getAttribute('width'))));
  assert.ok(Math.abs(boxes[0] - boxes[1]) < 0.001, 'Leaf-count sizing must ignore explicit weights');

  const embeddingPage = `<!doctype html><html><head><style>
    body { margin:20px; background:#fff0f0; }
    svg, #viewport { display:none; }
    p { color:red; }
    .views { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:20px; }
    structviz-icicle, structviz-tree { height:320px; }
  </style></head><body>
    <h1>Parent page</h1><p id="parent-text">Parent text</p>
    <div id="viewport">Parent viewport</div><textarea id="notes"></textarea>
    <div class="views"><structviz-icicle id="first"></structviz-icicle><structviz-tree id="second"></structviz-tree></div>
    <script>
      window.widgetErrors = [];
      document.addEventListener('structviz-error', event => widgetErrors.push({id:event.target.id,...event.detail}));
      window.first = document.getElementById('first');
      window.second = document.getElementById('second');
      first.data = ${JSON.stringify(minimal)};
      first.config = {direction:'right'};
      first.theme = {palette:['#abc']};
      second.data = ${JSON.stringify(minimal)};
    </script>
    <script src="./structviz.js"></script>
  </body></html>`;
  const embeddedFile = path.join(isolated, 'embedded.html');
  await writeFile(embeddedFile, embeddingPage);
  await context.setOffline(true);
  const requestsBeforeEmbedding = requests.length;
  await page.goto(pathToFileURL(embeddedFile).href);
  await page.locator('#first').locator('[data-node="root"]').waitFor();
  assert.equal(await page.locator('#first').locator('[data-node]').count(), 6);
  assert.equal(await page.locator('#second').locator('[data-node]').count(), 6);
  assert.equal(await page.locator('#first').locator('svg').isVisible(), true, 'Parent SVG styles must not hide embedded graphics');
  assert.equal(await page.locator('#first').evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)');
  assert.equal(await page.locator('#first').locator('svg > rect').getAttribute('fill'), 'transparent');
  assert.equal(await page.locator('#parent-text').evaluate(element => getComputedStyle(element).color), 'rgb(255, 0, 0)');
  assert.equal(await page.evaluate(() => document.documentElement.style.cssText), '', 'Components must not change the document theme');
  assert.equal(await page.evaluate(() => first.config.direction), 'right', 'Properties assigned before registration must survive upgrade');
  assert.equal(await page.locator('#first').locator('[data-node="root"] [data-shape]').getAttribute('fill'), '#abc');
  for (const value of [{ vertices: [{ id: 'updated' }], edges: [] }, null]) {
    assert.equal(await page.evaluate(data => {
      try { first.data = data; } catch (error) { return /fixed after initialization/.test(error.message); }
      return false;
    }, value), true);
  }
  assert.deepEqual(await page.evaluate(() => first.data), minimal);
  assert.equal(await page.locator('#first').locator('[data-node]').count(), 6);
  assert.equal(await page.locator('#second').locator('[data-node]').count(), 6);
  assert.equal(await page.locator('#first').getAttribute('tabindex'), null);
  assert.equal(await page.evaluate(() => Object.isFrozen(first.data) && Object.isFrozen(first.data.vertices[0])), true);
  assert.equal(await page.evaluate(() => {
    const original = first.data.vertices[0].label;
    Reflect.set(first.data.vertices[0], 'label', 'mutated');
    first.config = { ...first.config, direction: 'down' };
    return first.data.vertices[0].label === original;
  }), true, 'Nested mutations must not change the data snapshot');
  const ownedSnapshot = await page.evaluate(() => {
    const original = { vertices: [{ id: 'owned', label: 'Original', attributes: { value: 1 } }], edges: [] };
    const element = document.createElement('structviz-tree');
    element.data = original;
    element.config = { dataUrl: 'missing.js' };
    document.body.append(element);
    original.vertices[0].label = 'Changed';
    original.vertices[0].attributes.value = 2;
    element.config = { ...element.config, direction: 'right' };
    const result = { label: element.data.vertices[0].label, value: element.data.vertices[0].attributes.value,
      callerFrozen: Object.isFrozen(original.vertices[0]), error: element.error,
      title: element.shadowRoot.querySelector('[data-node] title').textContent };
    element.remove();
    return result;
  });
  assert.equal(ownedSnapshot.label, 'Original');
  assert.equal(ownedSnapshot.value, 1);
  assert.equal(ownedSnapshot.callerFrozen, false, 'Snapshotting must not freeze the caller object');
  assert.equal(ownedSnapshot.error, null, 'Initial property data must take precedence over dataUrl');
  assert.match(ownedSnapshot.title, /^Original/);
  await assertIgnoresImports(page.locator('#first'), minimal);
  await assertIgnoresImports(page.locator('#second'), minimal);
  await page.evaluate(() => { first.config = { ...first.config, direction: 'right' }; });
  await page.evaluate(() => { first.config = {direction:'up'}; });
  assert.match(await page.locator('#first').locator('#error').textContent(), /direction must/);
  assert.equal(await page.evaluate(() => first.config.direction), 'right', 'Invalid config must preserve the previous layout');
  assert.equal(await page.locator('#second').locator('#error').isVisible(), false);
  assert.equal(await page.evaluate(() => widgetErrors.at(-1).id), 'first');
  await page.evaluate(() => { first.config = {direction:'down',sizing:'leaves',dataUrl:'first-data.js'}; });
  assert.match(await page.evaluate(() => first.error.message), /dataUrl is fixed/);
  assert.deepEqual(await page.evaluate(() => first.data), minimal);
  await page.evaluate(() => { first.config = {direction:'down',sizing:'leaves'}; });
  assert.equal(await page.locator('#first').locator('#error').isVisible(), false);
  assert.equal(await page.evaluate(() => first.error), null);
  await page.evaluate(() => {
    const theme = {palette:['#abc']};
    first.theme = theme;
    theme.palette.length = 0;
    const returned = first.theme;
    returned.palette.length = 0;
  });
  await page.emulateMedia({ colorScheme:'dark' });
  await page.waitForFunction(() => second.style.colorScheme === 'dark' && second.shadowRoot.querySelector('svg > rect').getAttribute('fill') === 'transparent');
  assert.equal(await page.locator('#first').locator('[data-node="root"] [data-shape]').getAttribute('fill'), '#abc');
  await page.evaluate(() => { second.theme = {background:'#fff',foreground:'#111'}; });
  assert.equal(await page.locator('#second').locator('svg > rect').getAttribute('fill'), '#fff');
  assert.equal(await page.evaluate(() => second.style.colorScheme), 'light');
  await page.evaluate(() => { second.theme = {}; });
  assert.equal(await page.locator('#second').locator('svg > rect').getAttribute('fill'), 'transparent');

  await page.evaluate(() => { first.style.display='none'; });
  await page.evaluate(() => { first.style.display='block'; first.style.height='240px'; });
  await page.locator('#first').locator('[data-node="root"]').waitFor();
  assert.equal(await page.locator('#first').evaluate(element => element.shadowRoot.getElementById('viewport').clientHeight), 240);
  assert.equal(await page.evaluate(() => {
    first.remove();
    let rejected = false;
    try { first.data = null; } catch { rejected = true; }
    document.querySelector('.views').append(first);
    return rejected;
  }), true, 'Disconnecting must not unlock the data setter');
  await page.locator('#first').locator('[data-node="root"]').waitFor();
  assert.equal(await page.locator('#first').locator('[data-node]').count(), 6);
  await page.evaluate(() => {
    window.rejectedWidget = document.createElement('structviz-icicle');
    rejectedWidget.data = {vertices:[{id:'duplicate'},{id:'duplicate'}],edges:[]};
    rejectedWidget.addEventListener('structviz-error', () => rejectedWidget.remove());
    document.body.append(rejectedWidget);
  });
  assert.equal(await page.evaluate(() => rejectedWidget.isConnected),false);
  assert.equal(await page.evaluate(() => rejectedWidget.error),null,'An error handler removing a new component must leave no live renderer');
  await page.evaluate(() => { second.config={direction:'right'}; });
  await page.setViewportSize({width:1100,height:700});
  await page.waitForTimeout(150);
  if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR,'structviz-components.png')});
  assert.equal(requests.length, requestsBeforeEmbedding, 'Embedded components must work offline from one local script');

  await page.evaluate(() => {
    window.STRUCTVIZ_DATA = { owner: 'parent' };
    for (const [id, url] of [['script-first', 'first-data.js'], ['script-second', 'second-data.js']]) {
      const element = document.createElement('structviz-tree');
      element.id = id;
      element.config = { dataUrl: url };
      document.querySelector('.views').append(element);
    }
  });
  await page.locator('#script-first [data-node="first-script"]').waitFor();
  await page.locator('#script-second [data-node="second-script"]').waitFor();
  assert.deepEqual(await page.evaluate(() => window.STRUCTVIZ_DATA), { owner: 'parent' }, 'Concurrent initial loads must restore the parent global');
  assert.equal(await page.locator('#script-first [data-node]').count(), 1);
  assert.equal(await page.locator('#script-second [data-node]').count(), 2);
  const loadsBeforeReconnect = await page.evaluate(() => initialScriptLoads);
  await page.locator('#script-first').evaluate(element => {
    const parent = element.parentElement;
    element.remove();
    parent.append(element);
  });
  await page.locator('#script-first [data-node="first-script"]').waitFor();
  assert.equal(await page.evaluate(() => initialScriptLoads), loadsBeforeReconnect, 'Reconnection must not rerun the data script');
  await assertIgnoresImports(page.locator('#script-first'));
  await assertIgnoresImports(page.locator('#script-second'));
  await page.evaluate(() => { delete window.STRUCTVIZ_DATA; });

  for (const kind of graphKinds) {
    await page.evaluate(({ kind, data }) => {
      const element = document.createElement(`structviz-${kind}`);
      element.id = 'graph-component';
      element.style.height = '400px';
      element.data = data;
      document.body.append(element);
    }, { kind, data: graphSamples[kind] });
    const component = page.locator('#graph-component');
    await component.locator('[data-node]').first().waitFor();
    assert.equal(await component.locator('[data-edge]').count(), graphSamples[kind].edges.length);
    await assertIgnoresImports(component, graphSamples[kind]);
    await component.evaluate(element => { element.remove(); });
  }
  // Even an empty initial component is fixed; setting data later requires a new instance.
  assert.equal(await page.evaluate(() => {
    const element = document.createElement('structviz-tree');
    document.body.append(element);
    let rejected = false;
    try { element.data = { vertices: [{ id: 'late-data' }], edges: [] }; } catch { rejected = true; }
    const empty = !element.shadowRoot.querySelector('svg');
    element.remove();
    return rejected && empty;
  }), true);

  const iframeFile = path.join(isolated,'iframes.html');
  await writeFile(iframeFile, `<!doctype html><html><body>${kinds.map(kind => `<iframe id="frame-${kind}" title="${kind}" src="./dist/${rendererFiles[kind]}" style="width:400px;height:260px;border:0"></iframe>`).join('')}</body></html>`);
  await page.goto(pathToFileURL(iframeFile).href);
  for (const kind of kinds) {
    const frame = page.frameLocator(`#frame-${kind}`);
    await frame.locator('[data-node]').first().waitFor();
    assert.equal(await frame.locator('#error').isVisible(), false, 'Local iframes must load their external data scripts');
    assert.equal(await frame.locator('[data-node]').count(), graphSamples[kind]?.vertices.length ?? 13);
    assert.equal(await frame.locator('#viewport').evaluate(element => element.clientHeight),260);
  }

  const allowedViews = {
    'rooted-tree': ['icicle', 'tree', 'dag', 'digraph', 'graph'],
    dag: ['dag', 'digraph', 'graph'], digraph: ['digraph'], graph: ['graph'], 'set-family': ['venn', 'euler'],
    tensor: ['heatmap'], matrix: ['heatmap'], sequence: ['heatmap'],
  };
  const galleryData = { 'rooted-tree': sample, ...graphSamples, 'set-family': familySample,
    tensor: tensorSample, matrix: matrixSample, sequence: sequenceSample };
  async function assertAutomaticView() {
    const type = await page.locator('#data-type').inputValue();
    const kind = await page.locator('#visualization').inputValue();
    assert.ok(allowedViews[type]?.includes(kind), 'Defaults must select a valid data type and compatible visualization');
    assert.equal(await page.locator('select option[value=""]').count(), 0, 'Selectors must have no empty placeholders');
    const preview = page.locator(`structviz-${kind}`);
    await preview.locator(kind === 'heatmap' ? '[data-cell]' : ['venn', 'euler'].includes(kind) ? '[data-element]' : '[data-node]').first().waitFor();
    assert.equal(await page.locator('.preview').count(), 1);
    assert.equal(await preview.evaluate(element => element.error), null);
    assert.deepEqual(await preview.evaluate(element => element.data), type === 'set-family' && kind === 'euler'
      ? multiFamilySample : galleryData[type]);
    return { type, kind };
  }
  async function chooseView(type, kind) {
    await page.locator('#data-type').selectOption(type);
    assert.deepEqual(await page.locator('#visualization option').evaluateAll(options => options.map(option => option.value)),
      allowedViews[type], 'Only views supported by the selected type may be offered');
    assert.equal((await assertAutomaticView()).type, type, 'Changing data type must immediately render an allowed view');
    await page.locator('#visualization').selectOption(kind);
    if (type === 'set-family') await page.locator('#example').selectOption('set-family');
    const preview = page.locator('.gallery .preview');
    await preview.locator(kind === 'heatmap' ? '[data-cell]' : ['venn', 'euler'].includes(kind) ? '[data-element]' : '[data-node]').first().waitFor();
    assert.equal(await preview.count(), 1, 'Only the selected visualization may be mounted');
    assert.equal(await preview.evaluate(element => element.localName), `structviz-${kind}`);
    assert.equal(await preview.evaluate(element => element.error), null);
    assert.deepEqual(await preview.evaluate(element => element.data), galleryData[type], 'All views must use the selected data type example');
    assert.equal(await page.locator('#transpose').isDisabled(), false);
    return preview;
  }
  await context.setOffline(true);
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: scheme === 'light' ? 1440 : 390, height: 900 });
    const galleryRequests = [];
    const recordGalleryRequest = request => galleryRequests.push(request.url());
    page.on('request', recordGalleryRequest);
    await page.goto(pathToFileURL(path.join(isolated, 'index.html')).href);
    await assertAutomaticView();
    assert.equal(await page.locator('#visualization').isDisabled(), false);
    const transpose = page.getByRole('button', { name: 'Transpose visualization' });
    const themeToggle = page.getByRole('button', { name: 'Dark mode', exact: true });
    const oppositeScheme = scheme === 'light' ? 'dark' : 'light';
    await themeToggle.click();
    const preview = await chooseView('rooted-tree', 'icicle');
    async function assertGalleryScheme(expected) {
      assert.equal(await themeToggle.getAttribute('aria-pressed'), String(expected === 'dark'));
      assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), expected);
      assert.equal(await page.locator('body').evaluate(element => getComputedStyle(element).backgroundColor),
        'rgba(0, 0, 0, 0)');
      assert.equal(await preview.evaluate(element => element.config.colorScheme), expected);
      assert.equal(await preview.locator('svg > rect').first().getAttribute('fill'), 'transparent');
      await assertPlainLabels(preview);
      await assertIcicleContrast(preview);
    }
    await assertGalleryScheme(oppositeScheme);
    await themeToggle.press('Space');
    await assertGalleryScheme(scheme);
    const loadedRequests = [...galleryRequests];
    await page.evaluate(() => {
      const preview = document.querySelector('.preview');
      window.galleryState = { preview, data: preview.data };
    });
    const geometry = () => preview.locator('[data-shape]').evaluateAll(nodes => nodes.map(node =>
      ['x', 'y', 'width', 'height'].map(attribute => node.getAttribute(attribute))));
    const down = await geometry();
    await transpose.click();
    assert.equal(await transpose.getAttribute('aria-pressed'), 'true');
    assert.equal(await preview.evaluate(element => element.config.direction), 'right');
    assert.notDeepEqual(await geometry(), down);
    await transpose.press('Space');
    assert.deepEqual(await geometry(), down, 'Transposing twice must restore the layout');
    assert.equal(await page.evaluate(() => galleryState.preview === document.querySelector('.preview') &&
      galleryState.data === galleryState.preview.data), true);
    await page.emulateMedia({ colorScheme: oppositeScheme });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await assertGalleryScheme(scheme);
    await themeToggle.click();
    await assertGalleryScheme(oppositeScheme);
    await page.emulateMedia({ colorScheme: scheme });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await assertGalleryScheme(oppositeScheme);
    await themeToggle.press('Space');
    await assertGalleryScheme(scheme);
    const ignored = star('gallery-import', [{ id: 'first' }, { id: 'second' }]);
    await preview.evaluate((element, data) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', JSON.stringify(data));
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
      element.theme = { palette: ['#abc'] };
      element.config = { ...element.config, sizing: 'leaves' };
    }, ignored);
    await preview.locator('[data-node="structviz"] [data-shape][fill="#abc"]').waitFor();
    assert.equal(await preview.locator('[data-node="gallery-import"]').count(), 0);
    await transpose.click();
    await themeToggle.click();
    assert.deepEqual(await preview.evaluate(element => [element.data, element.theme, element.config.sizing, element.config.direction]),
      [sample, { palette: ['#abc'] }, 'leaves', 'right']);
    assert.deepEqual(galleryRequests, loadedRequests, 'Transpose and theme toggles must not reload sources');
    for (const [type, views] of Object.entries(allowedViews)) {
      for (const kind of views) {
        await chooseView(type, kind);
        assert.deepEqual(await page.locator('.preview').evaluate(element => [element.config.direction, element.config.colorScheme]),
          ['right', oppositeScheme], 'New selections must retain the gallery direction and color mode');
      }
    }
    await chooseView('rooted-tree', 'icicle');
    await page.locator('#visualization').selectOption('tree');
    await page.locator('structviz-tree [data-node]').first().waitFor();
    assert.equal(await page.locator('.preview').count(), 1, 'Changing visualization must replace the previous component');
    const layout = await page.evaluate(() => {
      const sidebar = document.querySelector('.sidebar').getBoundingClientRect();
      const gallery = document.querySelector('.gallery').getBoundingClientRect();
      return {
        sidebar: { x: sidebar.x, y: sidebar.y, width: sidebar.width, bottom: sidebar.bottom },
        gallery: { x: gallery.x, y: gallery.y, right: gallery.right, height: gallery.height },
        controlsInsideSidebar: [...document.querySelectorAll('button, select')].every(control =>
          document.querySelector('.sidebar').contains(control)),
      };
    });
    assert.equal(layout.controlsInsideSidebar, true, 'All selection and action controls must be grouped in the sidebar');
    if (scheme === 'light') {
      assert.equal(layout.sidebar.width, 300);
      assert.ok(layout.gallery.right < layout.sidebar.x, 'Desktop rendering must be to the left of the controls');
      assert.ok(Math.abs(layout.gallery.y - layout.sidebar.y) < 1);
      assert.ok(layout.gallery.height >= 850, 'The desktop rendering pane must use the viewport height');
      const originalWidth = await page.locator('.preview').evaluate(element => element.clientWidth);
      await page.setViewportSize({ width: 2400, height: 900 });
      assert.ok(await page.locator('.preview').evaluate(element => element.clientWidth) > originalWidth + 400);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    } else {
      assert.ok(layout.gallery.y >= layout.sidebar.bottom, 'Narrow screens must place controls above the rendering pane');
      assert.ok(layout.gallery.height >= 540, 'Mobile rendering must retain at least 60dvh');
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.getByRole('link').count(), 0);
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({
      path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-gallery-${scheme}.png`), fullPage: true,
    });
    page.off('request', recordGalleryRequest);
    await page.reload();
    assert.equal(await page.locator('#dark-mode').getAttribute('aria-pressed'), String(scheme === 'dark'));
    await assertAutomaticView();
  }
  // Exercise both ends of each random selection range without probabilistic assertions.
  for (const draw of [0, 0.999999]) {
    const randomPage = await context.newPage();
    await randomPage.addInitScript(value => { Math.random = () => value; }, draw);
    await randomPage.goto(pathToFileURL(path.join(isolated, 'index.html')).href);
    const type = draw === 0 ? 'rooted-tree' : 'sequence';
    const kind = draw === 0 ? 'icicle' : 'heatmap';
    assert.equal(await randomPage.locator('#data-type').inputValue(), type);
    assert.equal(await randomPage.locator('#visualization').inputValue(), kind);
    await randomPage.locator(`structviz-${kind}`).locator(kind === 'heatmap' ? '[data-cell]' : ['venn', 'euler'].includes(kind) ? '[data-element]' : '[data-node]').first().waitFor();
    await randomPage.locator('#data-type').selectOption('rooted-tree');
    const nextKind = draw === 0 ? 'icicle' : 'graph';
    assert.equal(await randomPage.locator('#visualization').inputValue(), nextKind);
    await randomPage.locator(`structviz-${nextKind} [data-node]`).first().waitFor();
    assert.equal(await randomPage.locator('.preview').evaluate(element => element.error), null);
    await randomPage.close();
  }
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const kind of allKinds) {
    await context.setOffline(false);
    await page.goto(`${base}/site/dist/${rendererFiles[kind]}`);
    const shape = kind === 'heatmap' ? '[data-cell]' : ['venn', 'euler'].includes(kind) ? '[data-element]' : '[data-node]';
    await page.locator(shape).first().waitFor();
    assert.equal(await page.locator(shape).count(), kind === 'heatmap' ? matrixSample.values.length : ['venn', 'euler'].includes(kind)
      ? (kind === 'euler' ? multiFamilySample : familySample).elements.length : (graphSamples[kind] ?? sample).vertices.length);
    assert.equal(await page.locator('#error').isVisible(), false,
      'Hosted renderers must load shared examples through ../examples/ under a repository subpath');
  }
  for (const url of [pathToFileURL(path.join(root, 'index.html')).href, `${base}/site/index.html`, `${base}/index.html`]) {
    await context.setOffline(url.startsWith('file:'));
    await page.goto(url);
    for (const [type, views] of Object.entries(allowedViews)) {
      for (const kind of views) await chooseView(type, kind);
    }
    await page.getByRole('button', { name: 'Transpose visualization' }).click();
    await page.getByRole('button', { name: 'Dark mode', exact: true }).click();
    await page.locator('.gallery h2').click();
    assert.equal(page.url(), url);
    assert.equal(await page.getByRole('link').count(), 0);
    assert.deepEqual(await page.locator('.preview').evaluate(element =>
      [element.config.direction, element.config.colorScheme]), ['right', 'dark']);
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR && url === `${base}/site/index.html`) {
      await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, 'structviz-root-gallery.png'), fullPage: true });
    }
  }
  fixtures.set('/components.html', embeddingPage.replace('./structviz.js','/structviz.js'));
  await page.goto(`${base}/components.html`);
  await page.locator('#first').locator('[data-node="root"]').waitFor();
  for (const source of ['slow.json', 'slow.js']) {
    await page.evaluate(url => {
      window.pending = document.createElement('structviz-tree');
      pending.id = 'pending';
      pending.config = { dataUrl: url };
      document.querySelector('.views').append(pending);
      pending.remove();
    }, source);
    await page.waitForTimeout(650);
    assert.equal(await page.evaluate(() => pending.shadowRoot.querySelector('svg')), null, 'Disconnected instances must not apply late initial requests');
    await page.evaluate(() => { document.querySelector('.views').append(pending); });
    await page.waitForTimeout(650);
    assert.equal(await page.locator('#pending svg').count(), 0, 'Reconnection must not restart the initial request');
    await page.evaluate(() => pending.remove());
  }
  await page.evaluate(() => { first.config={...first.config,themeUrl:'themes/dark.json'}; });
  await page.waitForFunction(() => first.style.getPropertyValue('--foreground') === '#ffffff' && first.shadowRoot.querySelector('svg > rect').getAttribute('fill') === 'transparent');
  for (const url of [pathToFileURL(path.join(root, 'docs/demos/embedded.html')).href,
    `${base}/docs/demos/embedded.html`, `${base}/site/docs/demos/embedded.html`]) {
    await context.setOffline(url.startsWith('file:'));
    await page.goto(url);
    await page.locator('#icicle').locator('[data-node="root"]').waitFor();
    assert.equal(await page.locator('#tree').locator('[data-node]').count(), 6);
    assert.equal(await page.locator('#icicle').evaluate(element => element.error), null);
    assert.equal(await page.locator('#tree').evaluate(element => element.error), null);
  }
  await context.setOffline(false);

  const repository = JSON.parse(await readFile(path.join(root, 'docs/assets/repository-tree.json'), 'utf8'));
  await page.setViewportSize({ width: 1200, height: 430 });
  for (const colorScheme of ['light', 'dark']) {
    await page.goto(await rendererURL('icicle', { sizing: 'leaves', colorScheme }));
    const exported = await readFile(path.join(root, `docs/assets/repository-icicle${colorScheme === 'dark' ? '-dark' : ''}.svg`), 'utf8');
    assert.match(exported, /<rect fill="transparent"/, 'Both README repository previews must have transparent canvases');
    for (const extraFontHeight of [0, 64]) {
      if (extraFontHeight) await page.evaluate(extra => {
        // System font metrics vary by OS. Exercise label omission without changing layout or theme.
        const original = CanvasRenderingContext2D.prototype.measureText;
        CanvasRenderingContext2D.prototype.measureText = function(text) {
          const metrics = original.call(this, text);
          return new Proxy(metrics, { get(target, key) {
            const value = Reflect.get(target, key, target);
            return key === 'actualBoundingBoxAscent' ? value + extra : value;
          } });
        };
      }, extraFontHeight);
      await initializeData(repository);
      await page.locator('[data-node="."] [data-shape]').waitFor();
      const snapshots = await page.evaluate(source => {
        const snapshot = svg => {
          const matrix = svg.querySelector(':scope > g').transform.baseVal.consolidate().matrix;
          return {
            frame: { width: Number(svg.getAttribute('width')), height: Number(svg.getAttribute('height')),
              viewBox: svg.getAttribute('viewBox'), translation: [matrix.e, matrix.f] },
            typography: ['font-family', 'font-size'].map(key => svg.getAttribute(key)),
            nodes: [...svg.querySelectorAll('[data-node]')].map(group => ({
              id: group.getAttribute('data-node'),
              shape: [...group.querySelector('[data-shape]').attributes].map(attribute => [attribute.name, attribute.value]),
              textStyle: group.querySelector('text') ? [...group.querySelector('text').attributes].map(attribute => [attribute.name, attribute.value]) : [],
            })),
          };
        };
        return { live: snapshot(document.querySelector('#viewport > svg')),
          exported: snapshot(new DOMParser().parseFromString(source, 'image/svg+xml').documentElement) };
      }, exported);
      // System font widths determine leaf depth; partitioning and layer origins remain stable.
      const layout = ({ typography, nodes }) => ({
        typography, nodes: nodes.map(({ textStyle, ...node }) => ({ ...node,
          shape: node.shape.filter(([key]) => key !== 'height' || repository.edges.some(edge => edge.source === node.id)),
        })),
      });
      assert.deepEqual(layout(snapshots.exported), layout(snapshots.live),
        'README SVG must use the same partitions, layer origins, font settings, and colors as the live Icicle renderer');
      for (const { frame, nodes } of Object.values(snapshots)) {
        const leafEnds = nodes.filter(node => !repository.edges.some(edge => edge.source === node.id)).map(node => {
          const shape = Object.fromEntries(node.shape);
          assert.ok(Number(shape.height) >= 64 - mergeTheme({}, colorScheme).gap, 'README and live leaves retain their minimum depth');
          return Number(shape.y) + Number(shape.height);
        });
        assert.ok(Math.max(...leafEnds) - Math.min(...leafEnds) < 1e-6, 'README and live leaf boundaries stay aligned');
        assert.ok(Number.isFinite(frame.width) && frame.width > 0 && Number.isFinite(frame.height) && frame.height > 0);
        assert.equal(frame.viewBox, `0 0 ${frame.width} ${frame.height}`);
        for (const node of nodes) {
          const shape = Object.fromEntries(node.shape);
          const x = Number(shape.x) + frame.translation[0];
          const y = Number(shape.y) + frame.translation[1];
          assert.ok(x >= 24 - 1e-6 && y >= 24 - 1e-6 &&
            x + Number(shape.width) <= frame.width - 24 + 1e-6 &&
            y + Number(shape.height) <= frame.height - 24 + 1e-6,
            `README and live canvases must contain ${node.id} with padding`);
        }
      }
      for (let index = 0; index < snapshots.live.nodes.length; index++) {
        const live = snapshots.live.nodes[index];
        const saved = snapshots.exported.nodes[index];
        if (live.textStyle.length && saved.textStyle.length) assert.deepEqual(saved.textStyle, live.textStyle,
          `README label placement and styling must match for ${live.id}`);
        for (const node of [saved, live]) {
          if (!node.textStyle.length) continue;
          const style = Object.fromEntries(node.textStyle);
          assert.equal(style.fill, textColor(Object.fromEntries(node.shape).fill),
            `README and live labels must contrast with their cell for ${node.id}`);
        }
      }
      if (extraFontHeight) assert.ok(snapshots.live.nodes.some((node, index) =>
        Boolean(node.textStyle.length) !== Boolean(snapshots.exported.nodes[index].textStyle.length)),
        'The font metrics regression must exercise different label visibility');
    }
  }

  for (const readme of ['README.md', 'README.zh-CN.md']) {
    const source = await readFile(path.join(root, readme), 'utf8');
    const picture = source.match(/<picture>[\s\S]*?<\/picture>/)?.[0];
    assert.ok(picture, 'README must provide themed image sources');
    const preview = path.join(isolated, `${readme}.html`);
    const supported = await readFile(path.join(root, 'docs/assets/supported-structures.svg'), 'utf8');
    await writeFile(preview, `<!doctype html><html><head><base href="${pathToFileURL(root + path.sep).href}"><style>body{margin:0;background:#fff0f0}img{display:block;width:100%}@media(prefers-color-scheme:dark){body{background:#30343b}}</style></head><body><div id="supported">${supported}</div>${picture}</body></html>`);
    await page.goto(pathToFileURL(preview).href);
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      const filename = scheme === 'dark' ? 'repository-icicle-dark.svg' : 'repository-icicle.svg';
      await page.waitForFunction(expected => {
        const image = document.querySelector('picture img');
        return image.currentSrc.endsWith(expected) && image.complete && image.naturalWidth > 0;
      }, filename);
      assert.equal(await page.locator('#supported svg').evaluate(svg => getComputedStyle(svg).backgroundColor), 'rgba(0, 0, 0, 0)',
        'The README structure illustration must remain transparent in both modes');
      assert.equal(await page.locator('#supported text').first().evaluate(text => getComputedStyle(text).fill),
        scheme === 'dark' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)');
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR && readme === 'README.md') {
        await page.locator('#supported').screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-supported-transparent-${scheme}.png`) });
        await page.setViewportSize({ width: 1200, height: 430 });
        await page.locator('picture img').screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-repository-${scheme}.png`) });
      }
    }
  }
  assert.deepEqual(errors, [], 'No uncaught browser errors');
  console.log('Browser checks passed: fixed initialization data, ignored drop/paste, immutable snapshots, offline and HTTP loading, concurrent scripts, eight renderers, themes, transposition, layouts, labels, 5,000-node trees, mobile, embedding, reconnection, gallery, and README images.');
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await rm(isolated, { recursive: true, force: true });
}
