import { validateTree, LIMITS } from './validation.js';
import { prepareGraph } from './graph.js';

export function prepareTree(data) {
  validateTree(data);
  const graph = prepareGraph(data, 'digraph', { limits: { nodes: LIMITS.nodes, edges: LIMITS.nodes - 1 } });
  const roots = graph.nodes.filter(node => node.incoming.length === 0);
  if (roots.length !== 1) throw new Error('Tree requires exactly one root and must be acyclic.');
  const root = roots[0];
  if (data.root !== undefined && data.root !== root.id) throw new Error(`Tree root must be ${root.id}, the unique vertex without a parent.`);
  for (const node of graph.nodes) {
    if (node !== root && node.incoming.length !== 1) throw new Error(`Tree vertex ${node.id} must have exactly one parent.`);
    if (node.outgoing.length && node.data.weight !== undefined) throw new Error(`Internal tree vertex ${node.id} cannot declare a leaf weight.`);
  }
  const nodes = [];
  const byId = new Map();
  const stack = [{ vertex: root, parent: null, depth: 0, branch: 0 }];
  while (stack.length) {
    const item = stack.pop();
    if (item.depth > LIMITS.depth) throw new Error(`Tree exceeds the maximum depth of ${LIMITS.depth}.`);
    if (byId.has(item.vertex.id)) throw new Error('Tree contains a directed cycle.');
    const node = { data: item.vertex.data, parent: item.parent, depth: item.depth, branch: item.branch,
      id: item.vertex.id, label: item.vertex.label, children: [] };
    nodes.push(node);
    byId.set(node.id, node);
    if (node.parent) node.parent.children.push(node);
    const children = item.vertex.outgoing.map(edge => edge.target);
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push({ vertex: children[i], parent: node, depth: node.depth + 1, branch: node.depth === 0 ? i : node.branch });
    }
  }
  if (nodes.length !== graph.nodes.length) throw new Error('Tree must be connected and acyclic; disconnected vertices or cycles were found.');
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    node.leaves = node.children.length ? node.children.reduce((sum, child) => sum + child.leaves, 0) : 1;
    node.value = node.children.length ? node.children.reduce((sum, child) => sum + child.value, 0) : (node.data.weight ?? 1);
    if (!Number.isFinite(node.value)) throw new Error(`Weight total overflows at node ${node.id}. Use smaller weights.`);
  }
  if (nodes[0].value <= 0) throw new Error('The tree must have a positive total leaf weight.');
  return { data, root: nodes[0], nodes, byId, depth: Math.max(...nodes.map(node => node.depth)) };
}

export function subtreeNodes(root) {
  const nodes = [];
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    nodes.push(node);
    for (let i = node.children.length - 1; i >= 0; i--) stack.push(node.children[i]);
  }
  return nodes;
}
