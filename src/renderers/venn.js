// Equal circles show every Boolean region, including regions with no elements.
// Areas are schematic; the finite universe and membership remain exact.
const arrangements = [[], [[4, 3.2]], [[3, 3.2], [5, 3.2]], [[3, 2.7], [5, 2.7], [4, 4.3]]];
const templates = new Map();

function template(count) {
  if (templates.has(count)) return templates.get(count);
  const circles = arrangements[count].map(([x, y]) => ({ x, y, r: 2 }));
  const regions = Array.from({ length: 2 ** count }, (_, mask) => ({ mask, radius: 0 }));
  // Find a disk wholly inside each exact membership region. Packing into an
  // inscribed rectangle keeps the entire element label clear of every boundary.
  for (let x = 0.1; x < 8; x += 0.05) {
    for (let y = 0.1; y < 7; y += 0.05) {
      let mask = 0;
      let radius = Math.min(x, 8 - x, y, 7 - y);
      circles.forEach((circle, index) => {
        const distance = Math.hypot(x - circle.x, y - circle.y);
        if (distance < circle.r) mask |= 1 << index;
        radius = Math.min(radius, Math.abs(distance - circle.r));
      });
      if (radius > regions[mask].radius) regions[mask] = { mask, x, y, radius };
    }
  }
  const result = { circles, regions };
  templates.set(count, result);
  return result;
}

export function layoutVenn(family, { cellWidth = 88, cellHeight = 28, minScale = 40, direction = 'down' } = {}) {
  if (family.sets.length > 3) throw new Error('Venn diagram supports at most 3 sets. The Set Family data format allows more sets.');
  const base = template(family.sets.length);
  const groups = base.regions.map(region => ({ ...region, elements: [] }));
  for (const element of family.elements) {
    const mask = element.sets.reduce((value, set) => value | (1 << set.index), 0);
    groups[mask].elements.push(element);
  }
  let scale = minScale;
  for (const region of groups) {
    region.columns = Math.max(1, Math.ceil(Math.sqrt(region.elements.length * cellHeight / cellWidth)));
    region.rows = Math.ceil(region.elements.length / region.columns);
    if (region.rows) scale = Math.max(scale,
      Math.hypot(region.columns * cellWidth, region.rows * cellHeight) / (2 * region.radius * 0.9));
  }
  const point = ({ x, y }) => direction === 'right' ? { x: y * scale, y: x * scale } : { x: x * scale, y: y * scale };
  const positions = [];
  for (const region of groups) {
    const center = point(region);
    region.elements.forEach((element, index) => {
      positions.push({ element, mask: region.mask,
        x: center.x + (index % region.columns - (region.columns - 1) / 2) * cellWidth,
        y: center.y + (Math.floor(index / region.columns) - (region.rows - 1) / 2) * cellHeight,
        width: cellWidth - 4, height: cellHeight - 4 });
    });
  }
  return {
    width: (direction === 'right' ? 7 : 8) * scale,
    height: (direction === 'right' ? 8 : 7) * scale,
    circles: base.circles.map((circle, index) => ({ ...point(circle), r: circle.r * scale, set: family.sets[index] })),
    positions,
  };
}
