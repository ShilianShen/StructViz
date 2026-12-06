import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import { readFile as fsReadFile } from 'node:fs/promises';
import { validateTree, validateTheme, LIMITS } from '../src/core/validation.js';
import { prepareTree } from '../src/core/tree.js';
import { mergeTheme, applyTheme } from '../src/core/theme.js';
import { parseJSON, resolveURL, readFile, readURL } from '../src/core/load.js';
import { DEFAULT_CONFIG, parseConfig } from '../src/core/config.js';
import { layoutIcicle } from '../src/renderers/icicle.js';
import { layoutTree } from '../src/renderers/tree.js';
import { orientPoint, orientRectangle, treeLinkPath } from '../src/core/direction.js';
import graphSchema from '../schemas/graph.schema.json' with { type: 'json' };
import schema from '../schemas/tree.schema.json' with { type: 'json' };
import minimal from '../examples/minimal-tree.json' with { type: 'json' };
import { readExample } from './helpers/examples.js';

const sample = await readExample('rooted-tree');

const treeData = (vertices, edges = []) => ({ vertices, edges });

test('both examples use the shared vertex-edge schema and prepare without mutation', () => {
  const validate = new Ajv({ strictRequired: false }).addSchema(graphSchema).compile(schema);
  for (const data of [minimal, sample]) {
    const before = JSON.stringify(data);
    assert.equal(validate(data), true, JSON.stringify(validate.errors));
    const tree = prepareTree(data);
    assert.equal(Object.hasOwn(data, 'root'), false);
    assert.equal(tree.root.id, data.edges[0].source);
    assert.equal(tree.data, data);
    assert.equal(JSON.stringify(data), before);
  }
  const tree = prepareTree(minimal);
  assert.equal(tree.nodes.length, 6);
  assert.equal(tree.root.leaves, 3);
  assert.equal(tree.root.value, 3);
  assert.equal(tree.depth, 2);
});

test('tree schema and runtime reject malformed declarations and legacy nested data', () => {
  const validate = new Ajv({ strictRequired: false }).addSchema(graphSchema).compile(schema);
  const invalid = [null, [], {}, { id: 'root', children: [{ id: 'child' }] },
    { nodes: [], edges: [] }, treeData([]),
    { ...treeData([{ id: 'a' }]), directed: false }, treeData([{ id: 1 }]),
    treeData([{ id: '' }]), treeData([{ id: 'a', color: 'red' }]),
    treeData([{ id: 'a', weight: -1 }]), treeData([{ id: 'a', label: false }]),
    treeData([{ id: 'a', attributes: [] }]), treeData([{ id: 'a', children: [] }]),
    treeData([{ id: 'a' }], [{ source: 'a' }])];
  for (const data of invalid) {
    assert.equal(validate(data), false, JSON.stringify(data));
    assert.throws(() => validateTree(data), /Invalid tree data/);
  }
  assert.equal(prepareTree(treeData([{ id: 'leaf', weight: 2 }])).root.value, 2);
});

test('tree topology rejects duplicate IDs, invalid roots, joins, cycles, and disconnected data', () => {
  assert.throws(() => prepareTree(treeData([{ id: 'a' }, { id: 'a' }])), /Duplicate/);
  const pair = treeData([{ id: 'a' }, { id: 'b' }], [{ source: 'a', target: 'b' }]);
  assert.throws(() => prepareTree({ ...pair, root: 'b' }), /Invalid tree data/);
  assert.throws(() => prepareTree(treeData([{ id: 'a' }, { id: 'b' }])), /exactly one root/);
  assert.throws(() => prepareTree({ ...pair, edges: [...pair.edges, { source: 'b', target: 'a' }] }), /acyclic/);
  assert.throws(() => prepareTree(treeData([{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    [{ source: 'a', target: 'b' }, { source: 'a', target: 'c' }, { source: 'b', target: 'c' }])), /exactly one parent/);
  assert.throws(() => prepareTree(treeData([{ id: 'root' }, { id: 'a' }, { id: 'b' }],
    [{ source: 'a', target: 'b' }, { source: 'b', target: 'a' }])), /connected and acyclic/);
  assert.throws(() => prepareTree({ ...pair, edges: [{ source: 'a', target: 'missing' }] }), /unknown node/);
  assert.throws(() => prepareTree({ ...pair, edges: [...pair.edges, ...pair.edges] }), /Duplicate edge/);
});

test('tree roots are inferred and outgoing edge order overrides vertex array order', () => {
  const data = treeData([{ id: 'a' }, { id: 'leaf' }, { id: 'root' }, { id: 'b' }],
    [{ source: 'a', target: 'leaf' }, { source: 'root', target: 'b' }, { source: 'root', target: 'a' }]);
  const tree = prepareTree(data);
  assert.equal(tree.root.id, 'root');
  assert.deepEqual(tree.root.children.map(node => node.id), ['b', 'a']);
  assert.deepEqual(tree.nodes.map(node => node.id), ['root', 'b', 'a', 'leaf']);
  assert.deepEqual(tree.nodes.map(node => node.index), [0, 1, 2, 3]);
  const reordered = prepareTree({ ...data, vertices: [...data.vertices].reverse() });
  assert.deepEqual(reordered.nodes.map(node => [node.id, node.index]), tree.nodes.map(node => [node.id, node.index]));
});

test('rooted-tree interpretation depends on edge direction without a root declaration', () => {
  const vertices = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const outward = treeData(vertices, [{ source: 'b', target: 'a' }, { source: 'b', target: 'c' }]);
  assert.equal(prepareTree(outward).root.id, 'b');
  const inward = treeData(vertices, [{ source: 'a', target: 'b' }, { source: 'c', target: 'b' }]);
  assert.throws(() => prepareTree(inward), /exactly one root/);
  assert.throws(() => prepareTree({ ...outward, root: 'b' }), /Invalid tree data/);
});

test('tree leaf weights and depth retain explicit safety limits', () => {
  assert.throws(() => prepareTree(treeData([{ id: 'zero', weight: 0 }])), /positive total/);
  assert.throws(() => prepareTree(treeData([{ id: 'inf', weight: Infinity }])), /Invalid tree/);
  assert.throws(() => prepareTree(treeData([{ id: 'r', weight: 1 }, { id: 'leaf' }],
    [{ source: 'r', target: 'leaf' }])), /cannot declare a leaf weight/);
  assert.throws(() => prepareTree(treeData([{ id: 'r' }, { id: 'a', weight: 1e308 }, { id: 'b', weight: 1e308 }],
    [{ source: 'r', target: 'a' }, { source: 'r', target: 'b' }])), /overflows/);
  const vertices = Array.from({ length: LIMITS.depth + 2 }, (_, index) => ({ id: String(index) }));
  const edges = vertices.slice(1).map((vertex, index) => ({ source: String(index), target: vertex.id }));
  assert.throws(() => prepareTree(treeData(vertices, edges)), /maximum depth/);
});

test('20,000-vertex trees preserve edge order without recursion or input mutation', () => {
  const vertices = [{ id: 'root' }, ...Array.from({ length: LIMITS.nodes - 1 }, (_, i) => ({ id: String(i) }))];
  const data = treeData(vertices, vertices.slice(1).map(vertex => ({ source: 'root', target: vertex.id })));
  const tree = prepareTree(data);
  assert.equal(tree.nodes.length, LIMITS.nodes);
  assert.equal(tree.root.leaves, LIMITS.nodes - 1);
  assert.equal(tree.nodes[1].id, '0');
  assert.equal(tree.nodes.at(-1).id, String(LIMITS.nodes - 2));
  assert.equal(layoutIcicle(tree.root).length, LIMITS.nodes);
  assert.equal(layoutTree(tree.root).length, LIMITS.nodes);
  data.vertices.push({ id: 'extra' });
  assert.throws(() => prepareTree(data), /node limit/);
});

test('icicle uses summed leaf weights, preserves edge order, and tiles each parent', () => {
  const tree = prepareTree(treeData([{ id: 'root' }, { id: 'a' }, { id: 'a1', weight: 3 },
    { id: 'a2', weight: 1 }, { id: 'b', weight: 2 }, { id: 'zero', weight: 0 }],
    [{ source: 'root', target: 'a' }, { source: 'a', target: 'a1' }, { source: 'a', target: 'a2' },
      { source: 'root', target: 'b' }, { source: 'root', target: 'zero' }]));
  const boxes = layoutIcicle(tree.root, { width: 600 });
  const byId = new Map(boxes.map(box => [box.node.id, box]));
  assert.equal(byId.get('a').width, 400);
  assert.equal(byId.get('b').x, 400);
  assert.equal(byId.get('zero').width, 0);
  assert.equal(byId.get('a1').width, 300);
  for (const box of boxes) {
    const children = box.node.children.map(child => byId.get(child.id));
    if (!children.length) continue;
    assert.ok(Math.abs(children.reduce((sum, child) => sum + child.width, 0) - box.width) < 1e-8);
    assert.equal(children[0].x, box.x);
    children.forEach(child => assert.equal(child.y, box.y + box.height));
  }
  const counted = layoutIcicle(tree.root, { width: 400, sizing: 'leaves' });
  assert.equal(counted.find(box => box.node.id === 'a').width, 200);
  assert.equal(counted.find(box => box.node.id === 'zero').width, 100);
});

test('focused icicle rebases depth and fills its available width', () => {
  const tree = prepareTree(minimal);
  const boxes = layoutIcicle(tree.byId.get('A'), { width: 200 });
  assert.equal(boxes[0].y, 0);
  assert.equal(boxes[0].width, 200);
  assert.deepEqual(boxes.map(box => box.node.id), ['A', 'A1', 'A2']);
});

test('icicle leaves at different depths extend to one boundary without changing branch widths', () => {
  const tree = prepareTree(treeData([{ id: 'root' }, { id: 'shallow' }, { id: 'branch' }, { id: 'deep' }],
    [{ source: 'root', target: 'shallow' }, { source: 'root', target: 'branch' }, { source: 'branch', target: 'deep' }]));
  const boxes = layoutIcicle(tree.root, { width: 600, leafDepth: node => node.id === 'shallow' ? 300 : 100 });
  const byId = new Map(boxes.map(box => [box.node.id, box]));
  for (const box of boxes.filter(box => !box.node.children.length)) assert.equal(box.y + box.height, 364);
  assert.equal(byId.get('shallow').width, byId.get('deep').width);
  assert.ok(byId.get('shallow').height > byId.get('deep').height);
  assert.equal(byId.get('branch').height, 64);
  const focused = layoutIcicle(tree.byId.get('branch'), { width: 300 });
  assert.equal(focused[1].height, 64);
  const right = boxes.map(box => orientRectangle(box, 'right'));
  for (const box of right.filter(box => !box.node.children.length)) assert.equal(box.x + box.width, 364);
});

test('tree diagram keeps leaves in order and centers parents over their children', () => {
  const tree = prepareTree(minimal);
  const boxes = layoutTree(tree.root, { leafGap: 100, levelGap: 80, padding: 10 });
  const byId = new Map(boxes.map(box => [box.node.id, box]));
  assert.deepEqual(['A1', 'A2', 'B1'].map(id => byId.get(id).x), [10, 110, 210]);
  assert.equal(byId.get('A').x, 60);
  assert.equal(byId.get('root').x, 135);
  assert.equal(byId.get('A1').y - byId.get('A').y, 80);
  assert.equal(layoutTree(tree.byId.get('A'))[0].y, 80);
});

test('rightward icicle preserves node order, areas, and weighted partitioning', () => {
  const tree = prepareTree(sample);
  const down = layoutIcicle(tree.root, { width: 1000 });
  const right = down.map(box => orientRectangle(box, 'right'));
  assert.deepEqual(right.map(box => box.node.id), down.map(box => box.node.id));
  const positions = new Map(right.map(box => [box.node.id, box]));
  for (let index = 0; index < down.length; index++) {
    assert.equal(right[index].width * right[index].height, down[index].width * down[index].height);
    assert.equal(right[index].x, right[index].node.depth * 64);
    const children = right[index].node.children.map(child => positions.get(child.id));
    if (!children.length) continue;
    assert.equal(children[0].y, right[index].y);
    assert.ok(Math.abs(children.reduce((total, child) => total + child.height, 0) - right[index].height) < 1e-8);
    for (let child = 1; child < children.length; child++) assert.ok(children[child].y >= children[child - 1].y);
  }
  assert.equal(down[0].width, 1000);
  assert.equal(down[0].height, 64);
});

test('rightward tree advances depth horizontally with ordered vertical siblings and curved links', () => {
  const tree = prepareTree(minimal);
  const boxes = layoutTree(tree.root, { padding: 0 }).map(box => orientPoint(box, 'right'));
  const byId = new Map(boxes.map(box => [box.node.id, box]));
  assert.deepEqual(['A1', 'A2', 'B1'].map(id => byId.get(id).y), [0, 144, 288]);
  assert.equal(byId.get('A1').x - byId.get('A').x, 104);
  assert.equal(byId.get('A').y, 72);
  const parent = { x: 0, y: 0 };
  const child = { x: 144, y: 104 };
  assert.equal(treeLinkPath(parent, child), 'M0,0 C0,52 144,52 144,104');
  assert.equal(treeLinkPath(parent, child, 'right'), 'M0,0 C52,0 52,144 104,144');
  assert.deepEqual(orientPoint(child), child);
});

test('theme overrides merge nested visual properties without mutating defaults', () => {
  const theme = mergeTheme({ palette: ['#abc'], tree: { linkColor: '#123456' } });
  assert.deepEqual(theme.palette, ['#abc']);
  assert.equal(theme.tree.linkColor, '#123456');
  assert.equal(theme.tree.linkWidth, 1.5);
  theme.palette.push('#fff');
  theme.tree.linkWidth = 6;
  assert.equal(mergeTheme().tree.linkWidth, 1.5);
  assert.ok(mergeTheme().palette.length > 1);
});

test('themes reject layout keys, unsafe CSS, typos, and prototype keys', () => {
  for (const theme of [{ color: '#fff' }, { gap: -1 }, { palette: [] }, { tree: { direction: 'up' } },
    { background: 'url(https://example.org)' }, { fontFamily: 'remote-font' },
    JSON.parse('{"__proto__":{"polluted":true}}')]) {
    assert.throws(() => validateTheme(theme), /Invalid theme/);
  }
});

test('light and dark defaults merge partial overrides independently', () => {
  assert.equal(mergeTheme({}, 'light').background, '#ffffff');
  assert.equal(mergeTheme({}, 'dark').background, '#000000');
  const overrides = { palette: ['#abc'], tree: { linkWidth: 3 } };
  const light = mergeTheme(overrides, 'light');
  const dark = mergeTheme(overrides, 'dark');
  assert.deepEqual(light.palette, dark.palette);
  assert.notEqual(light.tree.linkColor, dark.tree.linkColor);
  assert.equal(dark.tree.linkWidth, 3);
  assert.equal(dark.fontSize, light.fontSize);
  assert.equal(mergeTheme({ background: '#fff' }, 'dark').background, '#fff');
  dark.palette.push('#123');
  assert.deepEqual(overrides.palette, ['#abc']);
  assert.throws(() => mergeTheme({}, 'invalid'), /Color scheme/);
});

test('native controls and error colors follow the resolved theme background', () => {
  const properties = new Map();
  const element = { style: { setProperty: (key, value) => properties.set(key, value) } };
  applyTheme(mergeTheme({}, 'dark'), element);
  assert.equal(properties.get('color-scheme'), 'dark');
  assert.equal(properties.get('--error-background'), '#1a1a1a');
  applyTheme(mergeTheme({ background: '#fff' }, 'dark'), element);
  assert.equal(properties.get('color-scheme'), 'light');
  assert.equal(properties.get('--error-background'), '#f2f2f2');
  assert.equal(properties.get('--background'), '#fff');
});

test('HTML renderer config supplies validated settings and independent defaults', () => {
  assert.deepEqual(parseConfig('{}'), DEFAULT_CONFIG);
  const config = parseConfig('{"direction":"right","sizing":"leaves","dataUrl":"tree.json","themeUrl":"dark.json"}');
  assert.equal(config.direction, 'right');
  assert.equal(config.sizing, 'leaves');
  assert.equal(config.dataUrl, 'tree.json');
  assert.equal(config.themeUrl, 'dark.json');
  config.direction = 'down';
  assert.equal(parseConfig('{"direction":"right"}').direction, 'right');
  assert.equal(DEFAULT_CONFIG.direction, 'down');
  assert.equal(config.colorScheme, 'system');
  for (const colorScheme of ['system', 'light', 'dark']) {
    assert.equal(parseConfig(JSON.stringify({ colorScheme })).colorScheme, colorScheme);
  }
});

test('HTML renderer config rejects malformed JSON, unknown keys, and invalid settings', () => {
  assert.throws(() => parseConfig('{'), /Renderer config is not valid JSON/);
  for (const value of ['null', '[]', 'false', '"right"']) assert.throws(() => parseConfig(value), /JSON object/);
  for (const key of ['background', 'data', 'theme', '__proto__']) {
    assert.throws(() => parseConfig(`{"${key}":{}}`), /Unknown renderer setting/);
  }
  assert.throws(() => parseConfig('{"direction":"left"}'), /direction must/);
  assert.throws(() => parseConfig('{"sizing":"area"}'), /sizing must/);
  for (const colorScheme of ['auto', '', null, true, 1, {}]) {
    assert.throws(() => parseConfig(JSON.stringify({ colorScheme })), /colorScheme must/);
  }
  for (const key of ['dataUrl', 'themeUrl']) {
    for (const value of ['', ' ', 12, {}, []]) {
      assert.throws(() => parseConfig(JSON.stringify({ [key]: value })), /must be null or a nonempty/);
    }
  }
});

test('JSON parsing, file limits, and URL resolution give actionable errors', async () => {
  assert.deepEqual(parseJSON('\uFEFF{"id":"a"}'), { id: 'a' });
  assert.throws(() => parseJSON('{'), /not valid JSON/);
  assert.throws(() => parseJSON(' '.repeat(LIMITS.bytes + 1)), /10 MiB/);
  assert.deepEqual(await readFile(new File(['{"id":"r"}'], 'tree.json')), { id: 'r' });
  await assert.rejects(readFile(), /Choose/);
  assert.equal(resolveURL('tree.json', 'https://example.org/path/rooted-tree-tree.html').href, 'https://example.org/path/tree.json');
  for (const value of ['file:///tmp/tree.json', 'javascript:alert(1)', 'data:application/json,{}']) {
    assert.throws(() => resolveURL(value, 'file:///tmp/a.html'), /HTTP\(S\)/);
  }
  assert.throws(() => resolveURL('https://user:pass@example.org', 'https://example.org'), /credentials/);
});

test('URL loading checks status and streamed size and omits credentials', async t => {
  let request;
  t.mock.method(globalThis, 'fetch', async (url, options) => { request = options; return new Response('{"id":"ok"}'); });
  assert.deepEqual(await readURL('https://example.org/tree.json', 'https://example.org'), { id: 'ok' });
  assert.equal(request.credentials, 'omit');
  assert.equal(request.referrerPolicy, 'no-referrer');
  globalThis.fetch.mock.mockImplementation(async () => new Response('', { status: 404 }));
  await assert.rejects(readURL('https://example.org/missing', 'https://example.org'), /HTTP 404.*CORS/);
  globalThis.fetch.mock.mockImplementation(async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(LIMITS.bytes + 1)); controller.close(); },
  })));
  await assert.rejects(readURL('https://example.org/huge', 'https://example.org'), /exceeds 10 MiB/);
});

test('all supplied themes validate', async () => {
  for (const name of ['default', 'dark']) validateTheme(JSON.parse(await fsReadFile(new URL(`../themes/${name}.json`, import.meta.url), 'utf8')));
});
