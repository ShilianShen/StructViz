import { subtreeNodes } from '../core/tree.js';

export function layoutIcicle(root, { width = 1000, rowHeight = 64, sizing = 'weight', leafDepth = () => rowHeight } = {}) {
  const metric = sizing === 'leaves' ? 'leaves' : 'value';
  const nodes = subtreeNodes(root);
  const positions = new Map([[root.id, { x: 0, width }]]);
  const boxes = nodes.map(node => {
    const position = positions.get(node.id);
    let x = position.x;
    node.children.forEach((child, index) => {
      const childWidth = node[metric] === 0 ? 0 :
        (index === node.children.length - 1 ? position.x + position.width - x : position.width * (child[metric] / node[metric]));
      positions.set(child.id, { x, width: Math.max(0, childWidth) });
      x += childWidth;
    });
    const y = (node.depth - root.depth) * rowHeight;
    return { node, ...position, y, height: rowHeight };
  });
  const bottom = boxes.reduce((maximum, box) => box.node.children.length ? maximum :
    Math.max(maximum, box.y + Math.max(rowHeight, leafDepth(box.node, box.width))), 0);
  return boxes.map(box => box.node.children.length ? box : { ...box, height: bottom - box.y });
}
