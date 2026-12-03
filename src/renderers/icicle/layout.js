import { subtreeNodes } from '../../core/tree.js';

export function layoutIcicle(root, { width = 1000, rowHeight = 64, sizing = 'weight' } = {}) {
  const metric = sizing === 'leaves' ? 'leaves' : 'value';
  const positions = new Map([[root.id, { x: 0, width }]]);
  return subtreeNodes(root).map(node => {
    const position = positions.get(node.id);
    let x = position.x;
    node.children.forEach((child, index) => {
      const childWidth = node[metric] === 0 ? 0 :
        (index === node.children.length - 1 ? position.x + position.width - x : position.width * (child[metric] / node[metric]));
      positions.set(child.id, { x, width: Math.max(0, childWidth) });
      x += childWidth;
    });
    return { node, ...position, y: (node.depth - root.depth) * rowHeight, height: rowHeight };
  });
}
