import { subtreeNodes } from '../../core/tree.js';

export function layoutTree(root, { leafGap = 144, levelGap = 104, padding = 80 } = {}) {
  const nodes = subtreeNodes(root);
  const positions = new Map();
  let leaf = 0;
  for (const node of nodes) {
    if (!node.children.length) positions.set(node.id, padding + leaf++ * leafGap);
  }
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    if (node.children.length) {
      positions.set(node.id, (positions.get(node.children[0].id) + positions.get(node.children.at(-1).id)) / 2);
    }
  }
  return nodes.map(node => ({ node, x: positions.get(node.id), y: padding + (node.depth - root.depth) * levelGap }));
}
