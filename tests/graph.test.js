import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import schema from '../schemas/graph.schema.json' with { type: 'json' };
import directed from '../examples/digraph.json' with { type: 'json' };
import undirected from '../examples/graph.json' with { type: 'json' };
import dag from '../examples/dag.json' with { type: 'json' };
import { validateGraph, GRAPH_LIMITS } from '../src/core/validation.js';
import { prepareGraph } from '../src/core/graph.js';
import { layoutGraph, graphEdgePath } from '../src/renderers/graph.js';
import { layoutDAG } from '../src/renderers/dag.js';
import { mergeTheme } from '../src/core/theme.js';
import { prepareTree } from '../src/core/tree.js';
import tree from '../examples/tree.json' with { type: 'json' };

const graph = (edges = [], nodes = [{ id: 'a' }, { id: 'b' }]) => ({ vertices: nodes, edges });

test('graph examples share a portable schema and prepare without changing source data', () => {
  const validate = new Ajv().compile(schema);
  for (const [kind, data] of [['digraph', directed], ['graph', undirected], ['dag', dag]]) {
    const before = JSON.stringify(data);
    assert.equal(validate(data), true, JSON.stringify(validate.errors));
    const prepared = prepareGraph(data, kind);
    assert.equal(prepared.nodes.length, data.vertices.length);
    assert.equal(prepared.edges.length, data.edges.length);
    assert.equal(JSON.stringify(data), before);
    assert.deepEqual(prepared.nodes.map(node => node.id), data.vertices.map(node => node.id));
  }
  assert.equal(prepareGraph(dag, 'digraph').data, dag, 'DAG data is also a directed graph');
});

test('schema and runtime reject malformed graph data and visual fields', () => {
  const validate = new Ajv().compile(schema);
  const invalid = [null, [], {}, { vertices: [] }, { ...graph(), directed: true },
    { ...graph(), vertices: [{ id: '' }] }, { ...graph(), vertices: [{ id: 'a', x: 1 }] },
    { ...graph(), edges: [{ source: 'a' }] }, graph([{ source: 'a', target: 'b', weight: Infinity }]),
    graph([{ source: 'a', target: 'b', color: '#fff' }]), { ...graph(), direction: 'down' }];
  for (const data of invalid) {
    assert.equal(validate(data), false);
    assert.throws(() => validateGraph(data), /Invalid graph/);
  }
});

test('one tree declaration is compatible with all five renderers without conversion', () => {
  const before = JSON.stringify(tree);
  const rooted = prepareTree(tree);
  for (const kind of ['dag', 'digraph', 'graph']) {
    const graph = prepareGraph(tree, kind);
    assert.equal(graph.data, tree);
    assert.equal(graph.nodes.length, rooted.nodes.length);
    assert.equal(graph.edges.length, tree.edges.length);
    assert.equal(graph.byId.get('tree').data.weight, 4, 'Vertex weights survive graph views');
  }
  assert.equal(JSON.stringify(tree), before);
  assert.throws(() => prepareTree(dag), /exactly one parent/);
  assert.throws(() => prepareGraph({ ...tree, root: 'missing' }), /Invalid graph/);
  assert.throws(() => prepareGraph({ nodes: [], edges: [] }), /Invalid graph/);
});

test('graph references, direction, and duplicate pairs are checked without ambiguous ID keys', () => {
  assert.throws(() => prepareGraph(graph([], [{ id: 'a' }, { id: 'a' }])), /Duplicate node ID/);
  assert.throws(() => prepareGraph(graph([{ source: 'a', target: 'missing' }])), /unknown node/);
  const edge = { source: 'a', target: 'b' };
  assert.throws(() => prepareGraph(graph([edge, edge])), /Duplicate edge/);
  assert.throws(() => prepareGraph(graph([edge, { source: 'b', target: 'a' }]), 'graph'), /Duplicate edge/);
  assert.equal(prepareGraph(undirected, 'digraph').directed, true);
  assert.equal(prepareGraph(undirected, 'graph').directed, false);
  assert.throws(() => prepareGraph(directed, 'graph'), /Duplicate edge/);
  assert.equal(prepareGraph(undirected, 'dag').nodes.length, undirected.vertices.length);
  const prepared = prepareGraph(graph([edge, { source: 'b', target: 'a' }, { source: 'a', target: 'a' }]));
  assert.equal(prepared.edges.length, 3, 'Directed reverse pairs and self-loops are supported');
  const ids = ['a:b', 'c', 'a', 'b:c', '__proto__'];
  assert.equal(prepareGraph(graph([{ source: 'a:b', target: 'c' }, { source: 'a', target: 'b:c' }], ids.map(id => ({ id })))).nodes.length, 5);
});

test('edge objects keep endpoints, labels, weights, and metadata together when reordered', () => {
  for (const edge of [[], ['a', 'b'], { source: 'a' }, { target: 'b' },
    { source: '', target: 'b' }, { source: 'a', target: 2 },
    { source: 'a', target: 'b', label: 42 }, { source: 'a', target: 'b', attributes: [] }]) {
    assert.throws(() => prepareGraph(graph([edge])), /Invalid graph/);
  }
  const data = graph([
    { source: 'a', target: 'b', label: 'requires', weight: -2, attributes: { category: 'dependency' } },
    { source: 'a', target: 'c', label: 'next', weight: 4 }
  ], [{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  const before = JSON.stringify(data);
  for (const kind of ['dag', 'digraph', 'graph']) {
    const prepared = prepareGraph(data, kind);
    assert.deepEqual(prepared.edges[0].data, data.edges[0]);
    const reordered = prepareGraph({ ...data, edges: [...data.edges].reverse() }, kind);
    assert.equal(reordered.edges[0].data.label, 'next');
    assert.equal(reordered.edges[1].data.attributes.category, 'dependency');
  }
  assert.equal(JSON.stringify(data), before);
  assert.throws(() => prepareGraph({ ...data, edgeAttributes: { '0': { label: 'legacy' } } }), /Invalid graph/);
});

test('DAG cycle checks cover self-loops, disconnected cycles, joins, and multiple roots', () => {
  assert.throws(() => prepareGraph(graph([{ source: 'a', target: 'a' }]), 'dag'), /directed cycle/);
  assert.throws(() => prepareGraph(graph([{ source: 'a', target: 'b' }, { source: 'b', target: 'a' }], [{ id: 'root' }, { id: 'a' }, { id: 'b' }]), 'dag'), /directed cycle/);
  const prepared = prepareGraph(graph([{ source: 'a', target: 'join' }, { source: 'b', target: 'join' }], [{ id: 'a' }, { id: 'b' }, { id: 'join' }, { id: 'isolated' }]), 'dag');
  assert.deepEqual(prepared.ranks, [0, 0, 1, 0]);
  for (const edge of prepareGraph(dag, 'dag').edges) assert.notEqual(edge.source, edge.target);
});

test('force layouts are finite, deterministic, and cover disconnected nodes without mutating graphs', () => {
  for (const data of [directed, undirected, graph(), { vertices: [], edges: [] }, graph([], [{ id: 'alone' }])]) {
    const prepared = prepareGraph(data);
    const before = JSON.stringify(data);
    const first = layoutGraph(prepared);
    const second = layoutGraph(prepared);
    assert.deepEqual(first, second);
    assert.equal(first.length, data.vertices.length);
    assert.ok(first.every(position => Number.isFinite(position.x) && Number.isFinite(position.y)));
    assert.equal(JSON.stringify(data), before);
    for (let i = 0; i < first.length; i++) for (let j = i + 1; j < first.length; j++) {
      assert.ok(Math.hypot(first[i].x - first[j].x, first[i].y - first[j].y) > 20);
    }
  }
});

test('layered DAG layout advances every edge, keeps layers distinct, and is stable', () => {
  const prepared = prepareGraph(dag, 'dag');
  const first = layoutDAG(prepared);
  assert.deepEqual(first, layoutDAG(prepared));
  const positions = new Map(first.map(position => [position.node.id, position]));
  for (const edge of prepared.edges) assert.ok(positions.get(edge.target.id).y > positions.get(edge.source.id).y);
  const coordinates = first.map(position => `${position.x}:${position.y}`);
  assert.equal(new Set(coordinates).size, first.length);
  assert.deepEqual(layoutDAG(prepareGraph({ vertices: [], edges: [] }, 'dag')), []);
});

test('graph bounds cap work and deep DAGs avoid recursive traversal', () => {
  const nodes = Array.from({ length: GRAPH_LIMITS.nodes }, (_, index) => ({ id: String(index) }));
  const edges = nodes.slice(1).map((node, index) => ({ source: String(index), target: node.id }));
  const prepared = prepareGraph(graph(edges, nodes), 'dag');
  assert.equal(prepared.ranks.at(-1), GRAPH_LIMITS.nodes - 1);
  assert.equal(layoutDAG(prepared).length, GRAPH_LIMITS.nodes);
  assert.throws(() => prepareGraph(graph([], [...nodes, { id: 'extra' }])), /limit/);
  assert.throws(() => prepareGraph(graph(Array.from({ length: GRAPH_LIMITS.edges + 1 }, () => edges[0]))), /limit/);
  assert.equal(layoutGraph(prepareGraph(graph(edges, nodes))).length, GRAPH_LIMITS.nodes);
});

test('disconnected components pack compactly with separated isolated nodes', () => {
  const nodes = Array.from({ length: 40 }, (_, index) => ({ id: String(index) }));
  const data = graph([{ source: '0', target: '1' }, { source: '2', target: '3' }], nodes);
  const positions = layoutGraph(prepareGraph(data));
  assert.deepEqual(positions.map(position => position.node.id), nodes.map(node => node.id));
  const width = Math.max(...positions.map(position => position.x)) - Math.min(...positions.map(position => position.x));
  const height = Math.max(...positions.map(position => position.y)) - Math.min(...positions.map(position => position.y));
  assert.ok(width < 1500 && height < 1500, 'Small disconnected graphs must not scatter across a large canvas');
  for (let i = 0; i < positions.length; i++) for (let j = i + 1; j < positions.length; j++) {
    assert.ok(Math.hypot(positions[i].x - positions[j].x, positions[i].y - positions[j].y) > 20);
  }
});

test('edge paths distinguish reverse directions and retain finite clipped endpoints', () => {
  const a = { node: { id: 'a' }, x: 0, y: 0 };
  const b = { node: { id: 'b' }, x: 100, y: 0 };
  const forward = graphEdgePath(a, b, { reciprocal: true });
  const reverse = graphEdgePath(b, a, { reciprocal: true });
  assert.ok(forward.y > 0 && reverse.y < 0);
  assert.match(forward.d, /Q/);
  assert.match(graphEdgePath(a, a).d, /C/);
  assert.match(graphEdgePath(a, b, { layered: true, direction: 'right' }).d, /^M 13 0 C 50 0 50 0 87 0$/);
  for (const route of [forward, reverse, graphEdgePath(a, a), graphEdgePath(a, b, { layered: true })]) {
    assert.doesNotMatch(route.d, /NaN|Infinity/);
    assert.ok(Number.isFinite(route.x) && Number.isFinite(route.y));
  }
});

test('graph appearance overrides merge independently in both color schemes', () => {
  const overrides = { graph: { edgeWidth: 3 } };
  const light = mergeTheme(overrides);
  const dark = mergeTheme(overrides, 'dark');
  assert.equal(light.graph.edgeWidth, 3);
  assert.equal(dark.graph.edgeWidth, 3);
  assert.notEqual(light.graph.edgeColor, dark.graph.edgeColor);
  dark.graph.edgeWidth = 6;
  assert.equal(overrides.graph.edgeWidth, 3);
  assert.throws(() => mergeTheme({ graph: { direction: 'right' } }), /Invalid theme/);
});
