import { validateGraph, GRAPH_LIMITS } from './validation.js';

export function prepareGraph(data, kind = 'digraph', { limits = GRAPH_LIMITS } = {}) {
  validateGraph(data, limits);
  const directed = kind !== 'graph';
  const nodes = [];
  const byId = new Map();
  for (const item of data.vertices) {
    if (byId.has(item.id)) throw new Error(`Duplicate node ID: ${item.id}`);
    const node = { id: item.id, label: item.label ?? item.id, data: item, index: nodes.length, incoming: [], outgoing: [] };
    nodes.push(node);
    byId.set(node.id, node);
  }
  if (data.root !== undefined && !byId.has(data.root)) throw new Error(`Root references an unknown vertex: ${data.root}`);
  for (const index of Object.keys(data.edgeAttributes ?? {})) {
    if (!Number.isSafeInteger(Number(index)) || Number(index) >= data.edges.length) {
      throw new Error(`Edge attributes reference an unknown edge index: ${index}`);
    }
  }
  const pairs = new Map();
  const edges = data.edges.map((item, index) => {
    const source = byId.get(item[0]);
    const target = byId.get(item[1]);
    if (!source || !target) throw new Error(`Edge ${index + 1} references an unknown node: ${!source ? item[0] : item[1]}`);
    const first = directed ? source.index : Math.min(source.index, target.index);
    const second = directed ? target.index : Math.max(source.index, target.index);
    if (pairs.get(first)?.has(second)) throw new Error(`Duplicate edge: ${item[0]} ${directed ? '->' : '--'} ${item[1]}`);
    if (!pairs.has(first)) pairs.set(first, new Set());
    pairs.get(first).add(second);
    const edge = { source, target, data: data.edgeAttributes?.[index] ?? {}, index };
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
