import { validateTree } from './validation.js';

export function prepareTree(data) {
  validateTree(data);
  const nodes = [];
  const byId = new Map();
  const stack = [{ data, parent: null, depth: 0, branch: 0 }];
  while (stack.length) {
    const item = stack.pop();
    const node = { ...item, id: item.data.id, label: item.data.label ?? item.data.id, children: [] };
    nodes.push(node);
    byId.set(node.id, node);
    if (node.parent) node.parent.children.push(node);
    const children = node.data.children ?? [];
    for (let i = children.length - 1; i >= 0; i--) {
      stack.push({ data: children[i], parent: node, depth: node.depth + 1, branch: node.depth === 0 ? i : node.branch });
    }
  }
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    node.leaves = node.children.length ? node.children.reduce((sum, child) => sum + child.leaves, 0) : 1;
    node.value = node.children.length ? node.children.reduce((sum, child) => sum + child.value, 0) : (node.data.weight ?? 1);
    if (!Number.isFinite(node.value)) throw new Error(`Weight total overflows at node ${node.id}. Use smaller weights.`);
  }
  if (nodes[0].value <= 0) throw new Error('The tree must have a positive total leaf weight.');
  return { root: nodes[0], nodes, byId, depth: Math.max(...nodes.map(node => node.depth)) };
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
