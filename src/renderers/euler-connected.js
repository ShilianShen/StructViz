import { diskContours } from './euler-curves.js';

// Place exact membership groups in separate cells, then connect each set with
// overlapping disks through the gaps. Block nonmember cells so the complete
// label boxes keep their declared membership, including outside elements.
export function layoutConnectedEuler(family, { cellWidth, cellHeight }) {
  const groups = new Map();
  for (const element of family.elements) {
    const mask = element.sets.reduce((value, set) => value | (1n << BigInt(set.index)), 0n);
    if (!groups.has(mask)) groups.set(mask, { mask, elements: [] });
    groups.get(mask).elements.push(element);
  }
  const regions = [...groups.values()];
  // Similar memberships are neighbors where possible, shortening connectors.
  const countBits = mask => { let count = 0; for (; mask; mask &= mask - 1n) count++; return count; };
  for (let index = 1; index < regions.length; index++) {
    let nearest = index;
    for (let candidate = index + 1; candidate < regions.length; candidate++) {
      if (countBits(regions[index - 1].mask ^ regions[candidate].mask) <
          countBits(regions[index - 1].mask ^ regions[nearest].mask)) nearest = candidate;
    }
    [regions[index], regions[nearest]] = [regions[nearest], regions[index]];
  }
  let radius = 24;
  for (const region of regions) {
    region.columns = Math.max(1, Math.ceil(Math.sqrt(region.elements.length * cellHeight / cellWidth)));
    region.rows = Math.ceil(region.elements.length / region.columns);
    radius = Math.max(radius, Math.hypot(region.columns * cellWidth, region.rows * cellHeight) / 2 + 12);
  }
  const gap = Math.max(24, radius / 4);
  const corridor = gap / 3;
  const step = radius + gap / 2;
  const columns = Math.max(1, Math.ceil(Math.sqrt(regions.length)));
  const rows = Math.ceil(regions.length / columns);
  const gridWidth = columns * 2 + 1;
  const gridHeight = rows * 2 + 1;
  const nodes = gridWidth * gridHeight;
  const labels = new Map();
  const positions = [];
  const disks = [];
  regions.forEach((region, index) => {
    const column = index % columns * 2 + 1;
    const row = Math.floor(index / columns) * 2 + 1;
    region.node = row * gridWidth + column;
    labels.set(region.node, region.mask);
    const x = column * step;
    const y = row * step;
    if (region.mask) disks.push({ x, y, r: radius, mask: region.mask });
    region.elements.forEach((element, index) => positions.push({ element,
      mask: region.mask <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(region.mask) : String(region.mask),
      x: x + (index % region.columns - (region.columns - 1) / 2) * cellWidth,
      y: y + (Math.floor(index / region.columns) - (region.rows - 1) / 2) * cellHeight,
      width: cellWidth - 8, height: cellHeight - 8 }));
  });
  // Equal sets share exactly the same tree. Route once for each distinct set.
  const owners = new Map();
  for (const set of family.sets) {
    const members = regions.filter(region => region.mask & (1n << BigInt(set.index))).map(region => region.node);
    if (!members.length) continue;
    const key = members.join(',');
    if (!owners.has(key)) owners.set(key, { mask: 0n, members });
    owners.get(key).mask |= 1n << BigInt(set.index);
  }
  for (const { mask, members } of owners.values()) {
    const closure = family.sets.reduce((value, set) => members.every(node => labels.get(node) & (1n << BigInt(set.index)))
      ? value | (1n << BigInt(set.index)) : value, mask);
    const tree = new Set([members[0]]);
    const remaining = new Set(members.slice(1));
    while (remaining.size) {
      const previous = new Int32Array(nodes).fill(-1);
      const queue = [...tree];
      for (const node of tree) previous[node] = node;
      let target;
      for (let head = 0; head < queue.length && target === undefined; head++) {
        const node = queue[head];
        const x = node % gridWidth;
        const y = Math.floor(node / gridWidth);
        const neighbors = [x > 0 ? node - 1 : -1, x + 1 < gridWidth ? node + 1 : -1,
          y > 0 ? node - gridWidth : -1, y + 1 < gridHeight ? node + gridWidth : -1];
        for (const next of neighbors) {
          if (next < 0 || previous[next] !== -1 || (labels.has(next) && (labels.get(next) & closure) !== closure)) continue;
          previous[next] = node;
          queue.push(next);
          if (remaining.has(next)) { target = next; break; }
        }
      }
      if (target === undefined) throw new Error('Euler set could not be connected.');
      remaining.delete(target);
      for (let node = target; !tree.has(node); node = previous[node]) {
        tree.add(node);
        const parent = previous[node];
        const x = node % gridWidth * step;
        const y = Math.floor(node / gridWidth) * step;
        const dx = parent % gridWidth * step - x;
        const dy = Math.floor(parent / gridWidth) * step - y;
        // Strict overlap produces a filled corridor, rather than point contacts.
        const samples = Math.ceil(step / corridor);
        for (let sample = 0; sample <= samples; sample++) disks.push({
          x: x + dx * sample / samples, y: y + dy * sample / samples, r: corridor, mask: closure,
        });
      }
    }
  }
  const curves = diskContours(disks, family.sets.length);
  return { width: (gridWidth - 1) * step, height: (gridHeight - 1) * step,
    contours: family.sets.map(set => ({ set, loops: curves.loops[set.index] })),
    shared: curves.shared, positions, mode: 'connected' };
}
