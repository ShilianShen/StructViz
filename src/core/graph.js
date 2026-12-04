import { validateGraph, GRAPH_LIMITS } from './validation.js';

export function prepareGraph(data, kind = data?.directed ? 'digraph' : 'graph', { limits = GRAPH_LIMITS } = {}) {
  validateGraph(data, limits);
  const directed = kind !== 'graph';
  if (data.directed !== directed) throw new Error(`${kind} requires directed: ${directed}.`);
  const nodes = [];
  const byId = new Map();
  for (const item of data.vertices) {
    if (byId.has(item.id)) throw new Error(`Duplicate node ID: ${item.id}`);
    const node = { id: item.id, label: item.label ?? item.id, data: item, index: nodes.length, incoming: [], outgoing: [] };
    nodes.push(node);
    byId.set(node.id, node);
  }
  if (data.root !== undefined && !byId.has(data.root)) throw new Error(`Root references an unknown vertex: ${data.root}`);
  const pairs = new Map();
  const edges = data.edges.map((item, index) => {
    const source = byId.get(item.source);
    const target = byId.get(item.target);
    if (!source || !target) throw new Error(`Edge ${index + 1} references an unknown node: ${!source ? item.source : item.target}`);
    const first = directed ? source.index : Math.min(source.index, target.index);
    const second = directed ? target.index : Math.max(source.index, target.index);
    if (pairs.get(first)?.has(second)) throw new Error(`Duplicate edge: ${item.source} ${directed ? '->' : '--'} ${item.target}`);
    if (!pairs.has(first)) pairs.set(first, new Set());
    pairs.get(first).add(second);
    const edge = { source, target, data: item, index };
    source.outgoing.push(edge);
    target.incoming.push(edge);
    return edge;
  });
  const graph = { data, nodes, edges, byId, directed };
  if (kind === 'dag') {
    const indegree = nodes.map(node => node.incoming.length);
    const ranks = nodes.map(() => 0);
    const queue = nodes.filter(node => indegree[node.index] === 0);
    for (let head = 0; head < queue.length; head++) {
      const node = queue[head];
      for (const { target } of node.outgoing) {
        ranks[target.index] = Math.max(ranks[target.index], ranks[node.index] + 1);
        if (--indegree[target.index] === 0) queue.push(target);
      }
    }
    if (queue.length !== nodes.length) throw new Error('DAG contains a directed cycle. Use digraph for cyclic data.');
    graph.ranks = ranks;
  }
  return graph;
}
