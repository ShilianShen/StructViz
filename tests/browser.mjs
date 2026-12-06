import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, readdir, mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { readExample } from './helpers/examples.js';
import { mergeTheme } from '../src/core/theme.js';
import { textColor } from '../src/core/svg.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const kinds = ['icicle', 'tree', 'digraph', 'graph', 'dag'];
const allKinds = [...kinds, 'venn'];
const graphKinds = ['digraph', 'graph', 'dag'];
const rendererFiles = {
  icicle: 'rooted-tree-icicle.html', tree: 'rooted-tree-tree.html',
  digraph: 'digraph-force-directed.html', graph: 'graph-force-directed.html', dag: 'dag-layered.html',
  venn: 'set-family-venn.html',
};
const exampleNames = { icicle: 'rooted-tree', tree: 'rooted-tree', digraph: 'digraph', graph: 'graph', dag: 'dag', venn: 'set-family' };
const exampleFiles = [...new Set(Object.values(exampleNames))];
const star = (id, vertices) => ({
  vertices: [{ id }, ...vertices], edges: vertices.map(vertex => ({ source: id, target: vertex.id })) });
const chainData = ids => ({ vertices: ids.map(id => ({ id })),
  edges: ids.slice(1).map((id, index) => ({ source: ids[index], target: id })) });
assert.deepEqual((await readdir(path.join(root, 'dist'))).sort(),
  ['structviz.js', ...Object.values(rendererFiles)].sort(),
  'The distribution must contain only six standalone renderers and one component script');
assert.deepEqual((await readdir(path.join(root, 'examples'))).filter(name => name.endsWith('.js')).sort(), exampleFiles.map(name => `${name}.js`).sort(),
  'Examples must be named by structure, with one shared rooted-tree dataset');
const graphSamples = Object.fromEntries(await Promise.all(graphKinds.map(async kind =>
  [kind, await readExample(kind)])));
const sample = await readExample('rooted-tree');
const familySample = await readExample('set-family');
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
  } else for (const folder of ['examples', 'schemas', 'themes', 'dist']) {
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

  let fixtureId = 0;
  async function rendererURL(kind, config = {}, transport = 'file') {
    const template = await readFile(path.join(isolated, 'dist', rendererFiles[kind]), 'utf8');
    const block = /(<script id="structviz-config" type="application\/json">)[\s\S]*?(<\/script>)/;
    assert.ok(block.test(template), 'The standalone HTML must retain its editable config block');
    const text = typeof config === 'string' ? config : JSON.stringify(config, null, 2);
    const html = template.replace(block, (_, open, close) => `${open}\n${text}\n${close}`);
    const name = `${kind}-config-${++fixtureId}.html`;
    if (transport === 'http') {
      fixtures.set(`/${name}`, html);
      return `${base}/${name}`;
    }
    const file = path.join(isolated, name);
    await writeFile(file, html);
    return pathToFileURL(file).href;
  }

  async function paste(value) {
    await page.evaluate(text => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', text);
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    }, typeof value === 'string' ? value : JSON.stringify(value));
  }

  async function drop(value, theme = false, name = theme ? 'theme.json' : 'input.js') {
    await page.evaluate(({ json, theme, name }) => new Promise(resolve => {
      // File loading is asynchronous; wait for the resulting drawing or error.
      const observer = new MutationObserver(() => { observer.disconnect(); resolve(); });
      observer.observe(document.getElementById('viewport'), { childList: true });
      observer.observe(document.getElementById('error'), { childList: true, attributes: true });
      const transfer = new DataTransfer();
      transfer.items.add(new File([json], name, { type: /\.js$/i.test(name) ? 'text/javascript' : 'application/json' }));
      document.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer, shiftKey: theme }));
    }), { json: typeof value === 'string' ? value : !theme && /\.js$/i.test(name) ?
      `window.STRUCTVIZ_DATA = ${JSON.stringify(value)};` : JSON.stringify(value), theme, name });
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
    await drop(sample);
    await page.waitForSelector('[data-node="structviz"]');
  }

  async function assertMinimalPage() {
    assert.equal(await page.locator('button, input, select, textarea, aside, header, footer, dialog, [role="button"], [tabindex]').count(), 0);
    assert.equal(await page.locator('body > *:not(main):not(script):not(#error)').count(), 0);
    assert.equal(await page.locator('#viewport > svg').count(), 1);
  }

  async function assertBackground(color) {
    await page.waitForFunction(expected => document.querySelector('#viewport > svg > rect')?.getAttribute('fill') === expected, color);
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

  const deepTreeIds = Array.from({ length: 16 }, (_, index) => `level-${index}`);
  const deepTree = chainData(deepTreeIds);
  async function treeFills() {
    return page.locator('[data-node] [data-shape]').evaluateAll(nodes => nodes.map(node => node.getAttribute('fill')));
  }
  for (const kind of ['icicle', 'tree']) {
    for (const direction of ['down', 'right']) {
      await page.goto(await rendererURL(kind, { direction }));
      await drop(deepTree);
      for (const scheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: scheme });
        await assertBackground(scheme === 'light' ? '#ffffff' : '#000000');
        const { palette } = mergeTheme({}, scheme);
        const fills = await treeFills();
        assert.deepEqual(fills.slice(0, palette.length), palette,
          `${kind} must continue cycling through colors at every depth in ${direction} mode`);
        for (let index = 1; index < fills.length; index++) {
          assert.notEqual(fills[index], fills[index - 1], 'A deep chain must not inherit one color from its top-level branch');
        }
        assert.equal(fills[palette.length], fills[0], 'Tree colors must repeat when the palette is exhausted');
        await drop({ ...deepTree, vertices: [...deepTree.vertices].reverse() });
        assert.deepEqual(await treeFills(), fills, 'Vertex array order must not change rooted-tree colors');
      }
      await drop({ palette: ['#123456', '#abcdef'] }, true);
      assert.deepEqual(await treeFills(), deepTreeIds.map((_, index) => index % 2 ? '#abcdef' : '#123456'));
      await drop({ palette: ['#abc'] }, true);
      assert.deepEqual([...new Set(await treeFills())], ['#abc'], 'A single-color custom palette must remain valid');
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR) {
        await drop({}, true);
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
      await assertBackground(scheme === 'light' ? '#ffffff' : '#000000');
      await assertIcicleContrast(page);
      await assertPlainLabels(page);
    }
    await drop({ foreground: '#123456', palette: ['#000000', '#ffffff'] }, true);
    await page.emulateMedia({ colorScheme: 'dark' });
    await assertBackground('#000000');
    assert.deepEqual(await page.locator('[data-node] text').evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('fill')))].sort()),
      ['#000000', '#ffffff'], 'Icicle must choose black and white from cell contrast, independently of foreground');
    assert.equal(await page.locator('[data-node="structviz"] text').getAttribute('fill'), '#ffffff');
    await drop({}, true);
    assert.equal(await page.locator('[data-node="structviz"] text').getAttribute('fill'), textColor(mergeTheme({}, 'dark').palette[0]));
  }
  await page.emulateMedia({ colorScheme: 'light' });

  for (const kind of ['tree', ...graphKinds]) {
    await page.goto(await rendererURL(kind, { dataUrl: `examples/${exampleNames[kind]}.js` }));
    await page.locator('[data-node] text').first().waitFor();
    for (const [background, color] of [['#ffffff', '#000000'], ['#000000', '#ffffff']]) {
      await drop({ background, foreground: '#ff00ff', muted: '#ff00ff' }, true);
      await assertPlainLabels(page);
      assert.deepEqual(await page.locator('svg text').evaluateAll(nodes => [...new Set(nodes.map(node => node.getAttribute('fill')))]), [color],
        `${kind} node and edge labels must use contrast against the canvas`);
    }
  }

  // Venn uses its own data contract while sharing input, theme, and lifecycle code.
  await context.setOffline(true);
  await page.goto(pathToFileURL(path.join(isolated, 'dist', rendererFiles.venn)).href);
  await page.locator('[data-element="g"]').waitFor();
  await assertMinimalPage();
  assert.equal(await page.locator('[data-set]').count(), 3);
  assert.equal(await page.locator('[data-element]').count(), 8);
  assert.equal(await page.locator('[data-element="g"]').getAttribute('data-membership'), '7');
  assert.equal(await page.locator('[data-element="h"]').getAttribute('data-membership'), '0');
  await assertPlainLabels(page);
  await assertViewportLayout();
  const fourSets = { ...familySample, sets: [...familySample.sets, { id: 'D', members: [] }] };
  await paste(fourSets);
  assert.match(await page.locator('#error').textContent(), /at most 3 sets/);
  assert.equal(await page.locator('[data-element]').count(), 8, 'Unsupported Venn data must retain the last valid drawing');
  await drop({ ...familySample, sets: [{ id: 'bad', members: ['missing'] }] });
  assert.match(await page.locator('#error').textContent(), /unknown element/);
  assert.equal(await page.locator('[data-set]').count(), 3);
  await paste(familySample);
  assert.equal(await page.locator('#error').isVisible(), false);
  await drop({ palette: ['#abc'], fontFamily: 'monospace' }, true);
  assert.equal(await page.locator('[data-set] circle').first().getAttribute('stroke'), '#abc');
  await drop({}, true);
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    await assertBackground(scheme === 'light' ? '#ffffff' : '#000000');
    for (const width of [1200, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(150);
      await assertViewportLayout();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-venn-${scheme}-${width}.png`) });
    }
  }
  await drop({ background: '#5a5a5a', foreground: '#ff00ff', palette: ['#fff'] }, true);
  assert.equal(await page.locator('[data-element="a"] text').getAttribute('fill'), '#ffffff');
  assert.equal(await page.locator('[data-element="d"] text').getAttribute('fill'), '#000000');
  assert.equal(await page.locator('[data-element="g"] text').getAttribute('fill'), '#000000');
  assert.equal(await page.locator('[data-element="h"] text').getAttribute('fill'), '#ffffff');
  await assertPlainLabels(page);
  await drop({}, true);
  for (let count = 0; count <= 3; count++) {
    await paste({ elements: [], sets: familySample.sets.slice(0, count).map(set => ({ ...set, members: [] })) });
    assert.equal(await page.locator('#error').isVisible(), false);
    assert.equal(await page.locator('[data-universe]').count(), 1);
    assert.equal(await page.locator('[data-set]').count(), count);
  }
  await paste({ elements: [{ id: '<img src=x onerror=alert(1)>', label: '<script>alert(1)</script>' }], sets: [] });
  assert.equal(await page.locator('svg script, svg img').count(), 0);
  assert.equal(await page.locator('[data-element] title').textContent(), '<script>alert(1)</script>\nID: <img src=x onerror=alert(1)>\nSets: None (outside all sets)');
  const denseFamily = { elements: Array.from({ length: 1000 }, (_, index) => ({ id: String(index) })), sets: [] };
  await paste(denseFamily);
  assert.equal(await page.locator('[data-element]').count(), 1000);
  await assertViewportLayout();
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(pathToFileURL(path.join(isolated, 'index.html')).href);
  await page.locator('#data-type').selectOption('set-family');
  await page.locator('#visualization').selectOption('venn');
  const venn = page.locator('structviz-venn');
  await venn.locator('[data-element]').first().waitFor();
  await venn.evaluate(element => { element.config = { ...element.config, dataUrl: null }; });
  await venn.evaluate((element, data) => { element.data = data; }, fourSets);
  assert.match(await venn.locator('#error').textContent(), /at most 3 sets/);
  assert.deepEqual(await venn.evaluate(element => element.data), familySample, 'Rejected updates must retain the valid data property');
  await venn.evaluate((element, data) => { element.data = data; element.theme = { palette: ['#abc'] }; }, familySample);
  const downVenn = await venn.locator('[data-set] circle').evaluateAll(circles => circles.map(circle => [circle.getAttribute('cx'), circle.getAttribute('cy')]));
  await page.getByRole('button', { name: 'Transpose visualization' }).click();
  assert.notDeepEqual(await venn.locator('[data-set] circle').evaluateAll(circles => circles.map(circle => [circle.getAttribute('cx'), circle.getAttribute('cy')])), downVenn);
  await page.getByRole('button', { name: 'Dark mode', exact: true }).click();
  assert.equal(await venn.locator('svg > rect').getAttribute('fill'), '#000000');
  assert.equal(await venn.locator('[data-set] circle').first().getAttribute('stroke'), '#abc');
  await venn.evaluate(element => {
    const parent = element.parentElement;
    element.remove();
    parent.append(element);
  });
  assert.equal(await venn.locator('[data-element]').count(), 8);
  assert.equal(await venn.locator('#error').isVisible(), false);
  await venn.evaluate(element => { element.data = null; });
  assert.equal(await venn.locator('svg').count(), 0);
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

  const minimal = JSON.parse(await readFile(path.join(root, 'examples/minimal-tree.json'), 'utf8'));
  const unequalDepths = {
    vertices: ['root', 'shallow.txt', 'branch', 'deep.txt'].map(id => ({ id })),
    edges: [{ source: 'root', target: 'shallow.txt' }, { source: 'root', target: 'branch' }, { source: 'branch', target: 'deep.txt' }],
  };
  for (const direction of ['down', 'right']) {
    await page.goto(await rendererURL('icicle', { direction }));
    await paste(unequalDepths);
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
      await paste({ ...unequalDepths, vertices: unequalDepths.vertices.map(vertex =>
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
      await paste({ vertices: [{ id: 'label-fit', label }], edges: [] });
      await page.locator('[data-node="label-fit"] text').waitFor();
      assert.equal(await page.locator('[data-node="label-fit"] text').textContent(), label,
        `${kind}/${direction} must show the complete label when its measured width fits`);
      await assertViewportLayout();
      for (const fontFamily of ['system-ui', 'monospace', 'serif']) {
        await drop({ fontFamily, fontSize: 20 }, true);
        const longLabel = 'WWW 中文 e\u0301 👩‍🔬 '.repeat(80);
        await paste({ vertices: [{ id: 'label-fit', label: longLabel }], edges: [] });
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
          await paste({ vertices: [{ id: 'internal-root', label: longLabel }, { id: 'leaf' }],
            edges: [{ source: 'internal-root', target: 'leaf' }] });
          assert.ok((await page.locator('[data-node] text').first().textContent()).endsWith('…'),
            'Internal labels must still fit the fixed layer bounds');
        }
      }
      if (kind !== 'icicle') {
        await drop({}, true);
        await paste(star('label-group', Array.from({ length: 4 }, (_, index) => ({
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
    await paste(minimal);
    await page.reload();
    await page.waitForSelector('svg [data-node="structviz"]');
    assert.equal(await page.locator('[data-node="root"]').count(), 0, 'Reloading must reload external data rather than session imports');
    await drop(sample);
    await page.waitForSelector('svg [data-node="structviz"]');
    assert.equal(await page.locator('svg [data-node]').count(), 13);
    await assertMinimalPage();
    await assertBackground('#ffffff');
    await page.emulateMedia({ colorScheme: 'dark' });
    await assertBackground('#000000');
    assert.equal(await page.locator('[data-node="structviz"] [data-shape]').getAttribute('fill'), mergeTheme({}, 'dark').palette[0]);
    assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), 'dark');
    await drop({ palette: ['#abc'], tree: { linkWidth: 3 } }, true);
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('#ffffff');
    assert.equal(await page.locator('[data-node="structviz"] [data-shape]').getAttribute('fill'), '#abc');
    if (kind === 'tree') {
      assert.equal(await page.locator('svg path').first().getAttribute('stroke'), '#a3a3a3');
      assert.equal(await page.locator('svg path').first().getAttribute('stroke-width'), '3');
    }
    await page.emulateMedia({ colorScheme: 'dark' });
    await assertBackground('#000000');
    assert.equal(await page.locator('[data-node="structviz"] [data-shape]').getAttribute('fill'), '#abc');
    if (kind === 'tree') assert.equal(await page.locator('svg path').first().getAttribute('stroke'), '#737373');
    await drop({ background: '#121212', foreground: '#fafafa' }, true);
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('#121212');
    assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), 'dark');
    await drop({}, true);
    await assertBackground('#ffffff');
    await drop(minimal);
    await page.waitForSelector('svg [data-node="root"]');
    assert.equal(await page.locator('svg [data-node]').count(), 6);
    assert.match(await page.locator('[data-node="A"] title').textContent(), /ID: A.*Leaves: 2/s);
    const beforeClick = await page.locator('#viewport').innerHTML();
    await page.locator('[data-node="A"] [data-shape]').dblclick();
    assert.equal(await page.locator('#viewport').innerHTML(), beforeClick, 'Nodes must not select or focus subtrees');
    await paste({ vertices: [{ id: '<script>alert(1)</script>', label: '<img src=x onerror=alert(1)>' }], edges: [] });
    assert.match(await page.locator('svg title').textContent(), /<img src=x onerror=alert\(1\)>/);
    assert.equal(await page.locator('#viewport img').count(), 0);
    await paste(minimal);
    await paste('{');
    await page.waitForSelector('#error:not([hidden])');
    assert.match(await page.locator('#error').textContent(), /not valid JSON/);
    assert.equal(await page.locator('svg [data-node]').count(), 6);
    await page.emulateMedia({ colorScheme: 'dark' });
    await assertBackground('#000000');
    assert.match(await page.locator('#error').textContent(), /not valid JSON/);
    assert.equal(await page.locator('#error').evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(26, 26, 26)');
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('#ffffff');
    await paste({ vertices: [{ id: 'bad' }, { id: 'bad' }], edges: [] });
    assert.match(await page.locator('#error').textContent(), /Duplicate/);
    await drop({ background: '#000000' }, true);
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--background') === '#000000');
    assert.equal(await page.locator('svg>rect').getAttribute('fill'), '#000000');
    assert.match(await page.locator('#error').textContent(), /Duplicate/, 'A theme must not clear a data error');
    await drop(minimal);
    assert.equal(await page.locator('#error').isVisible(), false);
    await drop({ background: 'invalid' }, true);
    await page.waitForSelector('#error:not([hidden])');
    assert.match(await page.locator('#error').textContent(), /Invalid theme/);
    assert.equal(await page.locator('svg>rect').getAttribute('fill'), '#000000');
    await drop({}, true);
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
    await paste(star('dense', Array.from({ length: 4999 }, (_, index) => ({ id: `dense-${index}` }))));
    assert.equal(await page.locator('[data-node]').count(), 5000);
    await assertViewportLayout();
    if (kind === 'icicle') assert.equal(await page.locator('[data-node="dense-0"] text').count(), 0, 'Thin horizontal strips must omit crowded labels');

    const deep = chainData([...Array.from({ length: 29 }, (_, index) => `depth-${index}`), 'last-depth']);
    await paste(deep);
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
      await assertBackground(scheme === 'dark' ? '#000000' : '#ffffff');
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
    await assertBackground('#ffffff');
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
      await paste({ ...data, edges: data.edges.map((edge, index) => index === 0 ? { ...edge, label: 42 } : edge) });
      assert.match(await page.locator('#error').textContent(), /Invalid graph/);
      assert.equal(await page.locator('[data-edge]').count(), data.edges.length);
      await paste(data);
    }
    const coordinates = await page.locator('[data-shape]').evaluateAll(nodes => nodes.map(node => [node.getAttribute('cx'), node.getAttribute('cy')]));
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      await assertBackground(scheme === 'light' ? '#ffffff' : '#000000');
      assert.deepEqual(await page.locator('[data-shape]').evaluateAll(nodes => nodes.map(node => [node.getAttribute('cx'), node.getAttribute('cy')])), coordinates,
        'Theme changes must not rerun graph layout');
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-${scheme}.png`) });
    }
    await drop({ graph: { edgeColor: '#abc', edgeWidth: 3 } }, true);
    assert.equal(await page.locator('[data-edge] path').first().getAttribute('stroke'), '#abc');
    assert.equal(await page.locator('[data-edge] path').first().getAttribute('stroke-width'), '3');
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('#ffffff');
    assert.equal(await page.locator('[data-edge] path').first().getAttribute('stroke'), '#abc');
    await drop({}, true);
    await paste({ vertices: data.vertices, edges: [{ source: data.vertices[0].id, target: 'missing' }] });
    assert.match(await page.locator('#error').textContent(), /unknown node/);
    assert.equal(await page.locator('[data-edge]').count(), data.edges.length, 'Invalid data must retain the graph');
    if (kind === 'dag') {
      await paste(graphSamples['digraph']);
      assert.match(await page.locator('#error').textContent(), /directed cycle/);
      assert.equal(await page.locator('[data-node]').count(), data.vertices.length);
    }
    await paste({ vertices: [{ id: '<script>', label: '<img src=x onerror=alert(1)>' }], edges: kind === 'dag' ? [] : [{ source: '<script>', target: '<script>', label: '<svg onload=alert(1)>' }] });
    assert.equal(await page.locator('[data-node]').count(), 1);
    assert.equal(await page.locator('#viewport img, #viewport script, #viewport svg svg').count(), 0);
    await paste({ vertices: [], edges: [] });
    assert.equal(await page.locator('svg').count(), 0, 'An empty graph clears the drawing');
    await paste(data);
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
    await paste(data);
    if (kind === 'dag') {
      const positions = await page.locator('[data-shape]').evaluateAll(nodes => Object.fromEntries(nodes.map(node => [node.parentNode.getAttribute('data-node'), Number(node.getAttribute('cx'))])));
      for (const edge of data.edges) assert.ok(positions[edge.target] > positions[edge.source], 'Every DAG edge must advance in the selected direction');
      const chain = { vertices: Array.from({ length: 300 }, (_, index) => ({ id: `chain-${index}` })), edges: Array.from({ length: 299 }, (_, index) => ({ source: `chain-${index}`, target: `chain-${index + 1}` })) };
      await paste(chain);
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
  await paste('{"id":"legacy","children":[{"id":"child"}]}');
  await page.waitForSelector('#error:not([hidden])');
  assert.match(await page.locator('#error').textContent(), /Invalid tree data/);
  await paste(sample);
  await page.locator('[data-node="structviz"]').waitFor();
  assert.equal(await page.locator('#error').isVisible(), false);

  const scriptFixtures = {
    'no-data.js': 'void 0;',
    'invalid-data.js': 'window.STRUCTVIZ_DATA = {vertices:[{id:"duplicate"},{id:"duplicate"}],edges:[]};',
    'non-json.js': 'window.STRUCTVIZ_DATA = {vertices:[{id:"non-json",attributes:{value:Infinity}}],edges:[]};',
    'syntax-error.js': 'window.STRUCTVIZ_DATA = ;',
    'runtime-error.js': 'throw new Error("Example data failed");',
    'first-data.js': 'window.STRUCTVIZ_DATA = {vertices:[{id:"first-script"}],edges:[]};',
    'second-data.js': 'window.STRUCTVIZ_DATA = {vertices:[{id:"second-script"},{id:"second-child"}],edges:[{"source": "second-script", "target": "second-child"}]};',
  };
  for (const [name, source] of Object.entries(scriptFixtures)) await writeFile(path.join(isolated, name), source);
  for (const kind of allKinds) {
    await page.goto(await rendererURL(kind, { dataUrl: null }));
    const source = await readFile(path.join(root, 'examples', `${exampleNames[kind]}.js`), 'utf8');
    await drop(source, false, `${exampleNames[kind]}.js`);
    const expected = kind === 'venn' ? '[data-element]' : '[data-node]';
    assert.ok(await page.locator(expected).count() > 0, `${kind} must render a dropped canonical JS example offline`);
    assert.equal(await page.locator('#error').isVisible(), false);
    assert.equal(await page.evaluate(() => 'STRUCTVIZ_DATA' in window), false, 'Dropped scripts must release their captured global');
    const drawing = await page.locator('#viewport').innerHTML();
    const data = kind === 'venn' ? familySample : graphSamples[kind] ?? sample;
    await drop(data, false, 'data.json');
    assert.match(await page.locator('#error').textContent(), /Only .js data files/);
    assert.equal(await page.locator('#viewport').innerHTML(), drawing, 'Rejected JSON drops must preserve the last valid drawing');
    await drop(source, false, `${exampleNames[kind]}.js`);
    assert.equal(await page.locator('#error').isVisible(), false, 'A valid JS drop must clear the rejection');
  }
  await page.goto(await rendererURL('tree', { dataUrl: null }));
  await page.evaluate(() => {
    window.STRUCTVIZ_DATA = { owner: 'parent' };
    window.activeDataBlobs = new Set();
    const create = URL.createObjectURL.bind(URL);
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = blob => { const url = create(blob); activeDataBlobs.add(url); return url; };
    URL.revokeObjectURL = url => { activeDataBlobs.delete(url); revoke(url); };
  });
  await drop(scriptFixtures['first-data.js'], false, 'data.JS');
  await page.locator('[data-node="first-script"]').waitFor();
  await drop(scriptFixtures['second-data.js'], false, 'data.txt');
  assert.match(await page.locator('#error').textContent(), /Only .js data files/);
  await drop(JSON.stringify(minimal), false, 'data.js');
  assert.match(await page.locator('#error').textContent(), /Data script failed|must assign window.STRUCTVIZ_DATA/);
  assert.equal(await page.locator('[data-node="first-script"]').count(), 1, 'Raw JSON renamed to JS must not be accepted as a data script');
  for (const [name, message] of [
    ['no-data.js', /must assign window.STRUCTVIZ_DATA/],
    ['invalid-data.js', /Duplicate/],
    ['non-json.js', /JSON-compatible/],
    ['syntax-error.js', /Data script failed/],
    ['runtime-error.js', /Data script failed/],
  ]) {
    await drop(scriptFixtures[name], false, name);
    assert.match(await page.locator('#error').textContent(), message);
    assert.equal(await page.locator('[data-node="first-script"]').count(), 1, 'Invalid dropped scripts must preserve the last valid drawing');
    assert.deepEqual(await page.evaluate(() => window.STRUCTVIZ_DATA), { owner: 'parent' });
    assert.equal(await page.evaluate(() => activeDataBlobs.size), 0, 'Dropped script Blob URLs must be released');
    assert.equal(await page.locator('script[src^="blob:"]').count(), 0);
  }
  await drop(scriptFixtures['second-data.js'], true, 'theme.js');
  assert.match(await page.locator('#error').textContent(), /not valid JSON/);
  assert.equal(await page.locator('[data-node="first-script"]').count(), 1, 'Shift-drop must continue to accept only JSON themes');
  await drop({}, true);
  await drop({ palette: ['#abc'] }, true);
  assert.equal(await page.locator('[data-node="first-script"] [data-shape]').getAttribute('fill'), '#abc');
  await drop(minimal);
  assert.equal(await page.locator('#error').isVisible(), false);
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
    await drop(minimal);
    await page.locator('[data-node="root"]').waitFor();
    assert.equal(await page.locator('#error').isVisible(), false);
  }
  await page.goto(await rendererURL('tree', { dataUrl: null }));
  assert.equal(await page.locator('svg').count(), 0, 'A standalone copy can still start empty and import JS');
  assert.equal(await page.locator('#error').isVisible(), false);
  await drop(minimal);
  await page.locator('[data-node="root"]').waitFor();

  await context.setOffline(false);
  await page.goto(await rendererURL('tree', { dataUrl: null }, 'http'));
  await drop(scriptFixtures['first-data.js'], false, 'data.js');
  await page.locator('[data-node="first-script"]').waitFor();
  assert.equal(await page.locator('#error').isVisible(), false, 'JS drop must also work on hosted pages');
  for (const kind of kinds) {
    await page.goto(`${base}/${rendererFiles[kind]}`);
    await page.waitForSelector(`[data-node="${graphSamples[kind]?.vertices[0].id ?? 'structviz'}"]`);
    assert.equal(await page.locator('[data-node]').count(), graphSamples[kind]?.vertices.length ?? 13);
    assert.equal(await page.locator('#error').isVisible(), false);
  }
  for (const kind of ['icicle', 'tree']) {
    await page.goto(await rendererURL(kind, { dataUrl: 'examples/minimal-tree.json', themeUrl: 'themes/dark.json' }, 'http'));
    await page.waitForSelector('[data-node="root"]');
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--background') === '#000000');
    await assertMinimalPage();
    assert.equal(await page.locator('#error').isVisible(), false);
  }
  await page.goto(await rendererURL('tree', { dataUrl: 'missing.json', themeUrl: 'themes/dark.json' }, 'http'));
  await page.waitForSelector('#error:not([hidden])');
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--background') === '#000000');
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
  assert.match(await page.locator('#error').textContent(), /HTTP\(S\).*drop/s);
  await page.goto(await rendererURL('icicle', { dataUrl: 'slow.json' }, 'http'));
  assert.equal(await page.locator('#viewport > svg').count(), 0, 'Pending data loading must not show fallback data');
  await drop(minimal);
  await page.waitForSelector('[data-node="root"]');
  await page.waitForTimeout(650);
  assert.equal(await page.locator('[data-node="late"]').count(), 0, 'Stale requests must not replace a newer file');
  await page.goto(await rendererURL('icicle', { dataUrl: 'slow.js' }, 'http'));
  await drop(minimal);
  await page.locator('[data-node="root"]').waitFor();
  await page.waitForTimeout(650);
  assert.equal(await page.locator('[data-node="late-script"]').count(), 0, 'Stale data scripts must not replace a newer JS import');
  assert.equal(await page.locator('#error').isVisible(), false);

  for (const kind of ['icicle', 'tree']) {
    await openWithSample(`${base}/${rendererFiles[kind]}`);
    await paste(star('large', Array.from({ length: 4999 }, (_, index) => ({ id: `node-${index}` }))));
    assert.equal(await page.locator('svg [data-node]').count(), 5000);
    await assertMinimalPage();
    await openWithSample(`${base}/${rendererFiles[kind]}`);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(150);
    await assertViewportLayout();
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}.png`) });
    await page.emulateMedia({ colorScheme: 'dark' });
    await assertBackground('#000000');
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-dark.png`) });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Scrolling must stay inside the diagram');
    await assertMinimalPage();
    await assertViewportLayout();
    if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-${kind}-dark-mobile.png`) });
    await page.emulateMedia({ colorScheme: 'light' });
    await assertBackground('#ffffff');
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

    await paste({ vertices: [{ id: 'single', label: 'A single node with a long label' }], edges: [] });
    await assertViewportLayout();
    await assertMinimalPage();

    const deep = chainData(Array.from({ length: 30 }, (_, index) => `deep-${index}`));
    await paste(deep);
    const deepGeometry = await assertViewportLayout();
    assert.ok(deepGeometry.height > deepGeometry.viewportHeight);
    assert.ok(Math.abs(deepGeometry.y - 24) < 1, 'Deep trees must start at the top margin');
    await page.locator('#viewport').evaluate(element => { element.scrollTop = element.scrollHeight; });
    const lastBottom = await page.locator('[data-node="deep-29"]').evaluate(element => element.getBoundingClientRect().bottom);
    const viewportBottom = await page.locator('#viewport').evaluate(element => element.getBoundingClientRect().top + element.clientHeight);
    assert.ok(lastBottom <= viewportBottom - 23, 'The final node must be reachable with its bottom margin');

    await paste(star('wide', Array.from({ length: 30 }, (_, index) => ({ id: `wide-${index}` }))));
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
      await assertBackground('#000000');
      assert.equal(await page.locator('#viewport').evaluate(element => element.scrollLeft), before, 'Theme changes must preserve the scroll position');
      await page.emulateMedia({ colorScheme: 'light' });
      await assertBackground('#ffffff');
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
  assert.equal(await page.locator('#parent-text').evaluate(element => getComputedStyle(element).color), 'rgb(255, 0, 0)');
  assert.equal(await page.evaluate(() => document.documentElement.style.cssText), '', 'Components must not change the document theme');
  assert.equal(await page.evaluate(() => first.config.direction), 'right', 'Properties assigned before registration must survive upgrade');
  assert.equal(await page.locator('#first').locator('[data-node="root"] [data-shape]').getAttribute('fill'), '#abc');
  await page.evaluate(() => { first.data = {vertices:[{id:'updated'},{id:'child'}],edges:[{ source: 'updated', target: 'child' }]}; });
  assert.equal(await page.locator('#first').locator('[data-node]').count(), 2);
  assert.equal(await page.locator('#second').locator('[data-node]').count(), 6, 'Instance updates must remain independent');
  await page.evaluate(() => { first.config = {direction:'up'}; });
  assert.match(await page.locator('#first').locator('#error').textContent(), /direction must/);
  assert.equal(await page.evaluate(() => first.config.direction), 'right', 'Invalid config must preserve the previous layout');
  assert.equal(await page.locator('#second').locator('#error').isVisible(), false);
  assert.equal(await page.evaluate(() => widgetErrors.at(-1).id), 'first');
  await page.evaluate(() => { first.config = {direction:'down',sizing:'leaves'}; first.data = {vertices:[{id:'bad'},{id:'bad'}],edges:[]}; });
  assert.match(await page.evaluate(() => first.error.message), /Duplicate/);
  assert.equal(await page.locator('#first').locator('[data-node="updated"]').count(), 1);
  await page.evaluate(() => { first.data = {vertices:[{id:'valid'}],edges:[]}; });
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
  await page.waitForFunction(() => second.shadowRoot.querySelector('svg > rect').getAttribute('fill') === '#000000');
  assert.equal(await page.locator('#first').locator('[data-node="valid"] [data-shape]').getAttribute('fill'), '#abc');
  await page.evaluate(() => { second.theme = {background:'#fff',foreground:'#111'}; });
  assert.equal(await page.locator('#second').locator('svg > rect').getAttribute('fill'), '#fff');
  assert.equal(await page.evaluate(() => second.style.colorScheme), 'light');
  await page.evaluate(() => { second.theme = {}; });
  assert.equal(await page.locator('#second').locator('svg > rect').getAttribute('fill'), '#000000');

  await page.evaluate(() => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '{"vertices":[{"id":"parent-paste"}],"edges":[]}');
    const event = new ClipboardEvent('paste', {clipboardData,bubbles:true,cancelable:true});
    document.getElementById('notes').dispatchEvent(event);
    window.parentPasteConsumed = event.defaultPrevented;
  });
  assert.equal(await page.evaluate(() => parentPasteConsumed), false, 'Parent text input must not be consumed by a component');
  await page.evaluate(() => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', '{"vertices":[{"id":"component-paste"}],"edges":[]}');
    first.dispatchEvent(new ClipboardEvent('paste', {clipboardData,bubbles:true,cancelable:true}));
  });
  assert.equal(await page.locator('#first').locator('[data-node="component-paste"]').count(), 1);
  assert.equal(await page.locator('#second').locator('[data-node]').count(), 6);
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['window.STRUCTVIZ_DATA = {"vertices":[{"id":"component-drop"}],"edges":[]};'], 'data.js'));
    second.dispatchEvent(new DragEvent('drop', {dataTransfer,bubbles:true,cancelable:true}));
  });
  await page.locator('#second').locator('[data-node="component-drop"]').waitFor();
  assert.equal(await page.locator('#first').locator('[data-node="component-paste"]').count(), 1);

  await page.evaluate(() => { first.style.display='none'; first.data={vertices:[{id:'revealed'}],edges:[]}; });
  await page.evaluate(() => { first.style.display='block'; first.style.height='240px'; });
  await page.locator('#first').locator('[data-node="revealed"]').waitFor();
  assert.equal(await page.locator('#first').evaluate(element => element.shadowRoot.getElementById('viewport').clientHeight), 240);
  await page.evaluate(() => { first.remove(); document.querySelector('.views').append(first); first.data={vertices:[{id:'reconnected'}],edges:[]}; });
  await page.locator('#first').locator('[data-node="reconnected"]').waitFor();
  assert.equal(await page.locator('#first').locator('[data-node]').count(), 1);
  await page.evaluate(() => { first.data=null; });
  assert.equal(await page.locator('#first').locator('svg').count(), 0, 'Null data must clear a component');
  await page.evaluate(() => {
    window.rejectedWidget = document.createElement('structviz-icicle');
    rejectedWidget.data = {vertices:[{id:'duplicate'},{id:'duplicate'}],edges:[]};
    rejectedWidget.addEventListener('structviz-error', () => rejectedWidget.remove());
    document.body.append(rejectedWidget);
  });
  assert.equal(await page.evaluate(() => rejectedWidget.isConnected),false);
  assert.equal(await page.evaluate(() => rejectedWidget.error),null,'An error handler removing a new component must leave no live renderer');
  await page.evaluate(data => { first.data=data; second.data=data; second.config={direction:'right'}; }, minimal);
  await page.setViewportSize({width:1100,height:700});
  await page.waitForTimeout(150);
  if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({path:path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR,'structviz-components.png')});
  assert.equal(requests.length, requestsBeforeEmbedding, 'Embedded components must work offline from one local script');

  await page.evaluate(() => {
    window.STRUCTVIZ_DATA = { owner: 'parent' };
    first.config = { dataUrl: 'first-data.js' };
    second.config = { dataUrl: 'second-data.js' };
  });
  await page.locator('#first').locator('[data-node="first-script"]').waitFor();
  await page.locator('#second').locator('[data-node="second-script"]').waitFor();
  assert.equal(await page.locator('#first').locator('[data-node]').count(), 1);
  assert.equal(await page.locator('#second').locator('[data-node]').count(), 2);
  assert.deepEqual(await page.evaluate(() => window.STRUCTVIZ_DATA), { owner: 'parent' }, 'Data loads must restore the parent global');
  await page.evaluate(() => {
    for (const [element, id] of [[first, 'first-drop-script'], [second, 'second-drop-script']]) {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([`window.STRUCTVIZ_DATA = ${JSON.stringify({ vertices: [{ id }], edges: [] })};`], 'data.js'));
      element.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
    }
  });
  await page.locator('#first').locator('[data-node="first-drop-script"]').waitFor();
  await page.locator('#second').locator('[data-node="second-drop-script"]').waitFor();
  assert.deepEqual(await page.evaluate(() => window.STRUCTVIZ_DATA), { owner: 'parent' }, 'Concurrent JS drops must restore the parent global');
  await page.evaluate(() => { first.config = { dataUrl: 'no-data.js' }; });
  await page.locator('#first').locator('#error:not([hidden])').waitFor();
  assert.match(await page.locator('#first').locator('#error').textContent(), /must assign/);
  assert.equal(await page.locator('#first').locator('[data-node="first-drop-script"]').count(), 1);
  assert.equal(await page.locator('#second').locator('[data-node="second-drop-script"]').count(), 1);
  await page.evaluate(() => {
    first.config = { dataUrl: null };
    second.config = { dataUrl: null };
    delete window.STRUCTVIZ_DATA;
  });

  for (const kind of graphKinds) {
    await page.evaluate(kind => {
      const element = document.createElement(`structviz-${kind}`);
      element.id = 'graph-component';
      element.style.height = '400px';
      document.body.append(element);
    }, kind);
    const component = page.locator('#graph-component');
    assert.equal(await component.locator('svg').count(), 0);
    await component.evaluate((element, data) => { element.data = data; }, graphSamples[kind]);
    await component.locator('[data-node]').first().waitFor();
    assert.equal(await component.locator('[data-edge]').count(), graphSamples[kind].edges.length);
    await component.evaluate((element, data) => { element.data = { vertices: data.vertices, edges: [{ source: data.vertices[0].id, target: 'missing' }] }; }, graphSamples[kind]);
    assert.match(await component.locator('#error').textContent(), /unknown node/);
    assert.equal(await component.locator('[data-node]').count(), graphSamples[kind].vertices.length);
    await component.evaluate(element => { element.data = null; });
    assert.equal(await component.locator('svg').count(), 0);
    await component.evaluate(element => { element.remove(); });
  }

  const iframeFile = path.join(isolated,'iframes.html');
  await writeFile(iframeFile, `<!doctype html><html><body>${kinds.map(kind => `<iframe id="frame-${kind}" title="${kind}" src="./dist/${rendererFiles[kind]}" style="width:400px;height:260px;border:0"></iframe>`).join('')}</body></html>`);
  await page.goto(pathToFileURL(iframeFile).href);
  for (const kind of kinds) {
    const frame = page.frameLocator(`#frame-${kind}`);
    await frame.locator('[data-node]').first().waitFor();
    assert.equal(await frame.locator('#error').isVisible(), false, 'Local iframes must load their external data scripts');
    await frame.locator('#viewport').evaluate((element, data) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', JSON.stringify(data));
      element.ownerDocument.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    }, graphSamples[kind] ?? sample);
    await frame.locator('[data-node]').first().waitFor();
    assert.equal(await frame.locator('[data-node]').count(), graphSamples[kind]?.vertices.length ?? 13);
    assert.equal(await frame.locator('#viewport').evaluate(element => element.clientHeight),260);
  }

  const allowedViews = {
    'rooted-tree': ['icicle', 'tree', 'dag', 'digraph', 'graph'],
    dag: ['dag', 'digraph', 'graph'], digraph: ['digraph'], graph: ['graph'], 'set-family': ['venn'],
  };
  const galleryData = { 'rooted-tree': sample, ...graphSamples, 'set-family': familySample };
  async function assertAutomaticView() {
    const type = await page.locator('#data-type').inputValue();
    const kind = await page.locator('#visualization').inputValue();
    assert.ok(allowedViews[type]?.includes(kind), 'Defaults must select a valid data type and compatible visualization');
    assert.equal(await page.locator('select option[value=""]').count(), 0, 'Selectors must have no empty placeholders');
    const preview = page.locator(`structviz-${kind}`);
    await preview.locator(kind === 'venn' ? '[data-element]' : '[data-node]').first().waitFor();
    assert.equal(await page.locator('.preview').count(), 1);
    assert.equal(await preview.evaluate(element => element.error), null);
    assert.deepEqual(await preview.evaluate(element => element.data), galleryData[type]);
    return { type, kind };
  }
  async function chooseView(type, kind) {
    await page.locator('#data-type').selectOption(type);
    assert.deepEqual(await page.locator('#visualization option').evaluateAll(options => options.map(option => option.value)),
      allowedViews[type], 'Only views supported by the selected type may be offered');
    assert.equal((await assertAutomaticView()).type, type, 'Changing data type must immediately render an allowed view');
    await page.locator('#visualization').selectOption(kind);
    const preview = page.locator('.gallery .preview');
    await preview.locator(kind === 'venn' ? '[data-element]' : '[data-node]').first().waitFor();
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
        expected === 'light' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)');
      assert.equal(await preview.evaluate(element => element.config.colorScheme), expected);
      assert.equal(await preview.locator('svg > rect').first().getAttribute('fill'), expected === 'light' ? '#ffffff' : '#000000');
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
    const imported = star('gallery-import', [{ id: 'first' }, { id: 'second' }]);
    await preview.evaluate((element, data) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', JSON.stringify(data));
      element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
      element.theme = { palette: ['#abc'] };
      element.config = { ...element.config, sizing: 'leaves' };
    }, imported);
    await preview.locator('[data-node="gallery-import"] [data-shape][fill="#abc"]').waitFor();
    await transpose.click();
    await themeToggle.click();
    assert.deepEqual(await preview.evaluate(element => [element.data, element.theme, element.config.sizing, element.config.direction]),
      [imported, { palette: ['#abc'] }, 'leaves', 'right']);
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
    const type = draw === 0 ? 'rooted-tree' : 'set-family';
    const kind = draw === 0 ? 'icicle' : 'venn';
    assert.equal(await randomPage.locator('#data-type').inputValue(), type);
    assert.equal(await randomPage.locator('#visualization').inputValue(), kind);
    await randomPage.locator(`structviz-${kind}`).locator(kind === 'venn' ? '[data-element]' : '[data-node]').first().waitFor();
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
    const shape = kind === 'venn' ? '[data-element]' : '[data-node]';
    await page.locator(shape).first().waitFor();
    assert.equal(await page.locator(shape).count(), kind === 'venn'
      ? familySample.elements.length : (graphSamples[kind] ?? sample).vertices.length);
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
    await page.locator('#venn h2').click();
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
  await page.evaluate(() => { first.config={dataUrl:'slow.json'}; first.remove(); });
  await page.waitForTimeout(650);
  assert.equal(await page.evaluate(() => first.shadowRoot.querySelector('[data-node="late"]') === null),true,'Disconnected instances must not apply late requests');
  await page.evaluate(() => { document.querySelector('.views').append(first); first.data={vertices:[{id:'after-reconnect'}],edges:[]}; });
  await page.waitForTimeout(650);
  assert.equal(await page.locator('#first').locator('[data-node="after-reconnect"]').count(),1);
  assert.equal(await page.locator('#first').locator('[data-node="late"]').count(),0);
  await page.evaluate(() => { first.config={dataUrl:'examples/minimal-tree.json',themeUrl:'themes/dark.json'}; });
  await page.locator('#first').locator('[data-node="root"]').waitFor();
  await page.waitForFunction(() => first.shadowRoot.querySelector('svg > rect').getAttribute('fill') === '#000000');
  await page.goto(`${base}/examples/embedded.html`);
  await page.locator('#icicle').locator('[data-node="root"]').waitFor();
  assert.equal(await page.locator('#tree').locator('[data-node]').count(),6);

  const repository = JSON.parse(await readFile(path.join(root, 'examples/repository-tree.json'), 'utf8'));
  await page.setViewportSize({ width: 1200, height: 430 });
  for (const colorScheme of ['light', 'dark']) {
    await page.goto(await rendererURL('icicle', { sizing: 'leaves', colorScheme }));
    const exported = await readFile(path.join(root, `docs/assets/repository-icicle${colorScheme === 'dark' ? '-dark' : ''}.svg`), 'utf8');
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
      await paste(repository);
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
    await writeFile(preview, `<!doctype html><html><head><base href="${pathToFileURL(root + path.sep).href}"><style>body{margin:0}img{display:block;width:100%}</style></head><body>${picture}</body></html>`);
    await page.goto(pathToFileURL(preview).href);
    for (const scheme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: scheme });
      const filename = scheme === 'dark' ? 'repository-icicle-dark.svg' : 'repository-icicle.svg';
      await page.waitForFunction(expected => {
        const image = document.querySelector('picture img');
        return image.currentSrc.endsWith(expected) && image.complete && image.naturalWidth > 0;
      }, filename);
      if (process.env.STRUCTVIZ_SCREENSHOT_DIR && readme === 'README.md') {
        await page.setViewportSize({ width: 1200, height: 430 });
        await page.locator('picture img').screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, `structviz-repository-${scheme}.png`) });
      }
    }
  }
  assert.deepEqual(errors, [], 'No uncaught browser errors');
  console.log('Browser checks passed: Set Family/Venn declarations and exact memberships, unified vertices/edges data, Tree/DAG/Digraph compatibility, offline JS startup, script failures and validation, concurrent scripts and restored globals, six renderers and components, DAG cycles and deep layouts, iframe embedding, lifecycle cleanup, URL races, themes, 5,000-node trees, mobile, and README images.');
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await rm(isolated, { recursive: true, force: true });
}
