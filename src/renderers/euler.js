import { layoutVenn } from './venn.js';
import { ellipseLoop, regionContours } from './euler-curves.js';

export function layoutEuler(family, { cellWidth = 88, cellHeight = 28, direction = 'down' } = {}) {
  if (family.sets.length > 3) throw new Error('Euler diagram supports at most 3 sets. The Set Family data format allows more sets.');
  if (direction === 'right') {
    // Swap logical cell dimensions before transposing so labels stay horizontal
    // and retain their measured space, including in dense intersection regions.
    const swapped = layoutEuler(family, { cellWidth: cellHeight, cellHeight: cellWidth });
    return { ...swapped, width: swapped.height, height: swapped.width,
      contours: swapped.contours.map(contour => ({ ...contour,
        loops: contour.loops.map(loop => loop.map(transposeArc)) })),
      shared: swapped.shared.map(segment => ({ ...segment, arc: transposeArc(segment.arc) })),
      positions: swapped.positions.map(position => ({ ...position, x: position.y, y: position.x,
        width: position.height, height: position.width })) };
  }
  const memberships = family.sets.map(set => new Set(set.members.map(element => element.id)));
  const subset = (a, b) => [...a].every(id => b.has(id));
  const laminar = memberships.every((a, i) => memberships.every((b, j) =>
    i >= j || subset(a, b) || subset(b, a) || ![...a].some(id => b.has(id))));
  // A parent exactly partitioned by disjoint children has no exclusive region.
  // Padding nested ellipses would invent one, so use joined circular regions instead.
  const nested = laminar && memberships.every(members => !members.size || [...members].some(id =>
    !memberships.some(other => other.size < members.size && other.has(id) && subset(other, members))));
  const contours = family.sets.map(set => ({ set, loops: [] }));
  let shared = [];
  const positions = [];
  const gap = 24;
  const pack = elements => {
    const columns = Math.max(1, Math.ceil(Math.sqrt(elements.length * cellHeight / cellWidth)));
    const rows = Math.ceil(elements.length / columns);
    return { width: columns * cellWidth, height: rows * cellHeight, columns };
  };
  const place = (elements, box, x, y) => {
    elements.forEach((element, index) => positions.push({ element,
      mask: element.sets.reduce((mask, set) => mask | (1 << set.index), 0),
      x: x + (index % box.columns + 0.5) * cellWidth,
      y: y + (Math.floor(index / box.columns) + 0.5) * cellHeight,
      width: cellWidth - 8, height: cellHeight - 8 }));
  };
  let width;
  let height;
  if (nested) {
    // Equal nonempty sets share one ellipse; strict subsets form a forest.
    const nodes = [];
    memberships.forEach((members, index) => {
      if (!members.size) return;
      const equal = nodes.find(node => node.members.size === members.size && subset(members, node.members));
      if (equal) equal.indices.push(index);
      else nodes.push({ members, indices: [index], children: [] });
    });
    const root = { members: new Set(family.elements.map(element => element.id)), children: [] };
    for (const node of nodes) {
      const parent = nodes.filter(other => other.members.size > node.members.size && subset(node.members, other.members))
        .sort((a, b) => a.members.size - b.members.size)[0] ?? root;
      parent.children.push(node);
    }
    function size(node) {
      node.children.forEach(size);
      node.elements = family.elements.filter(element => node.members.has(element.id) &&
        !node.children.some(child => child.members.has(element.id)));
      node.pack = pack(node.elements);
      node.contentWidth = Math.max(node.pack.width, node.children.reduce((sum, child) => sum + child.width + gap, -gap), 48);
      node.childrenHeight = Math.max(0, ...node.children.map(child => child.height));
      node.contentHeight = node.childrenHeight + (node.children.length && node.elements.length ? gap : 0) + node.pack.height;
      // The padded content rectangle is inscribed in the ellipse. Child bounds
      // and complete label boxes remain inside, including after transposition.
      const scale = node === root ? 1 : Math.SQRT2;
      node.width = (node.contentWidth + gap * 2) * scale;
      node.height = (node.contentHeight + gap * 2) * scale;
    }
    function draw(node, x, y) {
      const loop = ellipseLoop(x + node.width / 2, y + node.height / 2, node.width / 2, node.height / 2);
      for (const index of node.indices ?? []) contours[index].loops = [loop];
      if (node.indices?.length > 1) {
        shared.push(...loop.map(arc => ({ arc, owners: node.indices.map(index => ({ index })) })));
      }
      const contentX = x + (node.width - node.contentWidth) / 2;
      const contentY = y + (node.height - node.contentHeight) / 2;
      let left = contentX;
      for (const child of node.children) {
        draw(child, left, contentY + (node.childrenHeight - child.height) / 2);
        left += child.width + gap;
      }
      place(node.elements, node.pack, contentX,
        contentY + node.childrenHeight + (node.children.length && node.elements.length ? gap : 0));
    }
    size(root);
    draw(root, 0, 0);
    ({ width, height } = root);
  } else {
    const base = layoutVenn(family, { cellWidth, cellHeight });
    const occupied = new Set(base.positions.map(position => position.mask));
    const curves = regionContours(base.circles, occupied, family.sets.length);
    contours.forEach((contour, index) => { contour.loops = curves.loops[index]; });
    shared = curves.shared;
    positions.push(...base.positions.map(position => ({ ...position, width: cellWidth - 8, height: cellHeight - 8 })));
    ({ width, height } = base);
  }
  return { width, height, contours, shared, positions, mode: nested ? 'nested' : 'regions' };
}

function transposeArc(arc) {
  return { ...arc, x: arc.y, y: arc.x, rx: arc.ry, ry: arc.rx,
    start: Math.PI / 2 - arc.start, sweep: -arc.sweep };
}
