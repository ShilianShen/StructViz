import { ellipseLoop } from './euler-curves.js';

const solutions = new WeakMap();

// Fit complete ellipses jointly with the membership labels. Only return a
// layout after testing whole label rectangles, not just their centers.
export function layoutEllipticEuler(family, { cellWidth, cellHeight }) {
  const grouped = new Map();
  for (const element of family.elements) {
    const mask = element.sets.reduce((value, set) => value | (1n << BigInt(set.index)), 0n);
    if (!grouped.has(mask)) grouped.set(mask, { mask, elements: [] });
    grouped.get(mask).elements.push(element);
  }
  const groups = [...grouped.values()];
  const active = [], owners = [];
  for (const set of family.sets.filter(set => set.members.length)) {
    const key = JSON.stringify(set.members.map(element => element.id).sort());
    const equal = owners.findIndex(owner => owner.key === key);
    if (equal >= 0) owners[equal].sets.push(set);
    else { active.push(set); owners.push({ key, sets: [set] }); }
  }
  if (!active.length || active.length > 10 || groups.length > 40) return null;
  const scale = Math.max(cellWidth, cellHeight);
  const columnWidth = cellWidth / scale;
  const rowHeight = cellHeight / scale;
  groups.forEach(group => {
    group.columns = Math.min(group.elements.length, Math.max(1, Math.ceil(Math.sqrt(group.elements.length * rowHeight / columnWidth))));
    group.rows = Math.ceil(group.elements.length / group.columns);
    group.hw = group.columns * columnWidth / 2 + 0.14;
    group.hh = group.rows * rowHeight / 2 + 0.14;
  });
  const cacheKey = `${cellWidth}:${cellHeight}:${groups.map(group => `${group.mask}/${group.elements.length}`).join(',')}`;
  const groupCount = groups.length;
  const ellipseOffset = index => groupCount * 2 + index * 5;
  const cached = solutions.get(family)?.get(cacheKey);
  if (cached !== undefined) return cached ? materialize(cached) : null;
  const size = groupCount * 2 + active.length * 5;
  let random = 163;
  const draw = () => { random = (Math.imul(random, 1664525) + 1013904223) >>> 0; return random / 4294967296; };
  const point = (values, index) => values.subarray(index * 2, index * 2 + 2);
  const memberIds = active.map(set => new Set(set.members.map(element => element.id)));
  const relations = [];
  memberIds.forEach((members, i) => memberIds.forEach((other, j) => {
    if (i === j) return;
    if (members.size < other.size && [...members].every(id => other.has(id))) relations.push([i, j, true]);
    else if (![...members].some(id => other.has(id))) relations.push([i, j, false]);
  }));
  const features = groups.map(group => active.map(set => group.mask & (1n << BigInt(set.index)) ? 1 : 0));
  const means = active.map((_, index) => features.reduce((sum, row) => sum + row[index], 0) / groupCount);
  const gram = features.map(row => features.map(other => row.reduce((sum, value, index) =>
    sum + (value - means[index]) * (other[index] - means[index]), 0)));
  const axes = [];
  // Membership PCA places related groups together before ellipse fitting;
  // independent random positions tend to leave large, thin overlapping shapes.
  for (let axis = 0; axis < 2; axis++) {
    let vector = groups.map(() => draw() - 0.5);
    for (let iteration = 0; iteration < 60; iteration++) {
      let next = gram.map(row => row.reduce((sum, value, index) => sum + value * vector[index], 0));
      for (const previous of axes) {
        const projection = next.reduce((sum, value, index) => sum + value * previous.vector[index], 0);
        next = next.map((value, index) => value - projection * previous.vector[index]);
      }
      const length = Math.hypot(...next) || 1;
      vector = next.map(value => value / length);
    }
    const eigenvalue = vector.reduce((sum, value, index) => sum + value *
      gram[index].reduce((dot, entry, column) => dot + entry * vector[column], 0), 0);
    axes.push({ vector, eigenvalue });
  }
  const loss = (values, gradient, compact = true) => {
    gradient?.fill(0);
    let total = 0;
    for (let index = 0; index < active.length; index++) {
      const offset = ellipseOffset(index);
      const [cx, cy, logX, logY, angle] = values.subarray(offset, offset + 5);
      const a = Math.exp(-2 * logX), b = Math.exp(-2 * logY);
      const c = Math.cos(angle), s = Math.sin(angle);
      const xx = c * c * a + s * s * b;
      const xy = c * s * (a - b);
      const yy = s * s * a + c * c * b;
      const bit = 1n << BigInt(active[index].index);
      for (let item = 0; item < groupCount; item++) {
        const group = groups[item];
        const [x, y] = point(values, item);
        const left = x - cx - group.hw, right = x - cx + group.hw;
        const top = y - cy - group.hh, bottom = y - cy + group.hh;
        const member = Boolean(group.mask & bit);
        const candidates = member ? [[left, top], [left, bottom], [right, top], [right, bottom]] : [
          [left, Math.max(top, Math.min(bottom, -xy * left / yy))],
          [right, Math.max(top, Math.min(bottom, -xy * right / yy))],
          [Math.max(left, Math.min(right, -xy * top / xx)), top],
          [Math.max(left, Math.min(right, -xy * bottom / xx)), bottom],
        ];
        if (!member && left < 0 && right > 0 && top < 0 && bottom > 0) {
          // Escape flat minima where the ellipse center lies in a forbidden box.
          const dx = x - cx || 0.01, dy = y - cy || 0.01;
          total += 10;
          if (gradient) {
            gradient[item * 2] -= dx * 4; gradient[item * 2 + 1] -= dy * 4;
            gradient[offset] += dx * 4; gradient[offset + 1] += dy * 4;
          }
          continue;
        }
        let selected, value = member ? -Infinity : Infinity;
        for (const candidate of candidates) {
          const [dx, dy] = candidate;
          const q = xx * dx * dx + 2 * xy * dx * dy + yy * dy * dy;
          if (member ? q > value : q < value) { value = q; selected = candidate; }
        }
        const error = member ? Math.max(0, value - 0.93) : Math.min(0, value - 1.07);
        total += error * error;
        if (gradient && error) {
          const [dx, dy] = selected;
          const u = c * dx + s * dy, v = -s * dx + c * dy;
          const gx = 4 * error * (xx * dx + xy * dy);
          const gy = 4 * error * (xy * dx + yy * dy);
          gradient[item * 2] += gx; gradient[item * 2 + 1] += gy;
          gradient[offset] -= gx; gradient[offset + 1] -= gy;
          gradient[offset + 2] -= 4 * error * a * u * u;
          gradient[offset + 3] -= 4 * error * b * v * v;
          gradient[offset + 4] += 4 * error * u * v * (a - b);
        }
      }
      if (compact) {
        const radiusX = Math.exp(2 * logX), radiusY = Math.exp(2 * logY);
        total += 0.001 * (radiusX + radiusY);
        const stretch = Math.max(0, Math.abs(logX - logY) - Math.log(2.5));
        total += 0.03 * stretch * stretch + 0.0003 * (cx * cx + cy * cy);
        if (gradient) {
          gradient[offset + 2] += 0.002 * radiusX;
          gradient[offset + 3] += 0.002 * radiusY;
          const force = 0.06 * stretch * Math.sign(logX - logY);
          gradient[offset + 2] += force; gradient[offset + 3] -= force;
          gradient[offset] += 0.0006 * cx; gradient[offset + 1] += 0.0006 * cy;
        }
      }
    }
    if (compact) for (let index = 0; index < groupCount * 2; index++) {
      total += 0.0005 * values[index] ** 2;
      if (gradient) gradient[index] += 0.001 * values[index];
    }
    for (const [source, target, contained] of relations) {
      if (!contained && !compact) continue;
      const from = ellipseOffset(source), to = ellipseOffset(target);
      const sx = Math.exp(values[from + 2]), sy = Math.exp(values[from + 3]);
      const sc = Math.cos(values[from + 4]), ss = Math.sin(values[from + 4]);
      const a = Math.exp(-2 * values[to + 2]), b = Math.exp(-2 * values[to + 3]);
      const c = Math.cos(values[to + 4]), s = Math.sin(values[to + 4]);
      for (let sample = 0; sample < 24; sample++) {
        const angle = sample * Math.PI / 12;
        const ux = sx * Math.cos(angle), uy = sy * Math.sin(angle);
        const px = sc * ux - ss * uy, py = ss * ux + sc * uy;
        const dx = values[from] + px - values[to], dy = values[from + 1] + py - values[to + 1];
        const u = c * dx + s * dy, v = -s * dx + c * dy;
        const q = a * u * u + b * v * v;
        const error = contained ? Math.max(0, q - 0.9) : Math.min(0, q - 1.03);
        const weight = contained ? 0.2 : 0.0001;
        total += error * error * weight;
        if (gradient && error) {
          const factor = 2 * weight * error;
          const gx = factor * 2 * (c * a * u - s * b * v), gy = factor * 2 * (s * a * u + c * b * v);
          gradient[from] += gx; gradient[from + 1] += gy;
          gradient[from + 2] += gx * sc * ux + gy * ss * ux;
          gradient[from + 3] += -gx * ss * uy + gy * sc * uy;
          gradient[from + 4] += -gx * py + gy * px;
          gradient[to] -= gx; gradient[to + 1] -= gy;
          gradient[to + 2] -= factor * 2 * a * u * u;
          gradient[to + 3] -= factor * 2 * b * v * v;
          gradient[to + 4] += factor * 2 * u * v * (a - b);
        }
      }
    }
    for (let i = 0; i < groupCount; i++) for (let j = 0; j < i; j++) {
      const dx = values[i * 2] - values[j * 2], dy = values[i * 2 + 1] - values[j * 2 + 1];
      const overlapX = groups[i].hw + groups[j].hw + 0.12 - Math.abs(dx);
      const overlapY = groups[i].hh + groups[j].hh + 0.12 - Math.abs(dy);
      if (overlapX <= 0 || overlapY <= 0) continue;
      const axis = overlapX < overlapY ? 0 : 1;
      const overlap = axis ? overlapY : overlapX;
      total += overlap * overlap;
      if (gradient) {
        const force = 2 * overlap * Math.sign((axis ? dy : dx) || 1);
        gradient[i * 2 + axis] -= force; gradient[j * 2 + axis] += force;
      }
    }
    return total;
  };
  let best = Infinity, solution;
  for (let attempt = 0; attempt < 10; attempt++) {
    const values = new Float64Array(size);
    groups.forEach((group, index) => {
      const angle = attempt * Math.PI / 5;
      const x = axes[0].vector[index] * Math.sqrt(axes[0].eigenvalue) * 3;
      const y = axes[1].vector[index] * Math.sqrt(axes[1].eigenvalue) * 3;
      values[index * 2] = attempt < 6 ? x * Math.cos(angle) - y * Math.sin(angle) + (draw() - 0.5) * 0.5 : (draw() - 0.5) * 8;
      values[index * 2 + 1] = attempt < 6 ? x * Math.sin(angle) + y * Math.cos(angle) + (draw() - 0.5) * 0.5 : (draw() - 0.5) * 6;
    });
    active.forEach((set, index) => {
      const members = groups.flatMap((group, item) => group.mask & (1n << BigInt(set.index)) ? [item] : []);
      const offset = ellipseOffset(index);
      values[offset] = members.reduce((sum, item) => sum + values[item * 2], 0) / members.length;
      values[offset + 1] = members.reduce((sum, item) => sum + values[item * 2 + 1], 0) / members.length;
      values[offset + 2] = Math.log(2.5 + draw());
      values[offset + 3] = Math.log(1.5 + draw());
      values[offset + 4] = draw() * Math.PI;
    });
    // Bounded deterministic Adam steps balance membership, label clearance,
    // containment, compactness, and moderate ellipse aspect ratios.
    const gradient = new Float64Array(size), mean = new Float64Array(size), variance = new Float64Array(size);
    for (let iteration = 1; iteration <= 1800; iteration++) {
      const score = loss(values, gradient);
      if (iteration % 40 === 0 && score < best && loss(values, null, false) < 0.003 && containsSubsets(values)) {
        best = score; solution = values.slice();
      }
      const rate = 0.035 * (1 - 0.7 * iteration / 1800);
      for (let index = 0; index < size; index++) {
        mean[index] = 0.9 * mean[index] + 0.1 * gradient[index];
        variance[index] = 0.999 * variance[index] + 0.001 * gradient[index] ** 2;
        values[index] -= rate * (mean[index] / (1 - 0.9 ** iteration)) /
          (Math.sqrt(variance[index] / (1 - 0.999 ** iteration)) + 1e-8);
      }
      active.forEach((_, index) => {
        const offset = ellipseOffset(index);
        values[offset + 2] = Math.max(-1, Math.min(2, values[offset + 2]));
        values[offset + 3] = Math.max(-1, Math.min(2, values[offset + 3]));
      });
    }
  }
  if (!solutions.has(family)) solutions.set(family, new Map());
  const cache = solutions.get(family);
  if (cache.size >= 8) cache.delete(cache.keys().next().value);
  cache.set(cacheKey, solution ?? null);
  return solution ? materialize(solution) : null;

  function containsSubsets(values) {
    for (const [source, target, contained] of relations) {
      if (!contained) continue;
      const from = ellipseOffset(source), to = ellipseOffset(target);
      const sc = Math.cos(values[from + 4]), ss = Math.sin(values[from + 4]);
      const c = Math.cos(values[to + 4]), s = Math.sin(values[to + 4]);
      const rx = Math.exp(values[from + 2]), ry = Math.exp(values[from + 3]);
      const a = Math.exp(-2 * values[to + 2]), b = Math.exp(-2 * values[to + 3]);
      const transform = (x, y) => [c * x + s * y, -s * x + c * y];
      const center = transform(values[from] - values[to], values[from + 1] - values[to + 1]);
      const u = transform(sc * rx, ss * rx), v = transform(-ss * ry, sc * ry);
      const dot = (u, v) => a * u[0] * v[0] + b * u[1] * v[1];
      // A second-derivative bound certifies the unsampled intervals as well.
      const curvature = 2 * Math.abs(dot(center, u)) + 2 * Math.abs(dot(center, v)) +
        2 * Math.abs(dot(u, u) - dot(v, v)) + 4 * Math.abs(dot(u, v));
      const step = Math.PI / 64;
      for (let sample = 0; sample < 128; sample++) {
        const angle = sample * step;
        const p = center.map((value, index) => value + u[index] * Math.cos(angle) + v[index] * Math.sin(angle));
        if (dot(p, p) + curvature * step * step / 8 >= 1) return false;
      }
    }
    return true;
  }

  function materialize(values) {
    const contours = family.sets.map(set => ({ set, loops: [] }));
    const positions = [];
    const shared = [];
    active.forEach((set, index) => {
      const offset = ellipseOffset(index);
      const [x, y, rx, ry, rotation] = values.subarray(offset, offset + 5);
      const loop = ellipseLoop(x * scale, y * scale, Math.exp(rx) * scale, Math.exp(ry) * scale)
        .map(arc => ({ ...arc, rotation }));
      for (const owner of owners[index].sets) contours[owner.index].loops = [loop];
      if (owners[index].sets.length > 1) shared.push(...loop.map(arc => ({ arc,
        owners: owners[index].sets.map(set => ({ index: set.index })) })));
    });
    groups.forEach((group, item) => group.elements.forEach((element, index) => positions.push({ element,
      mask: group.mask <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(group.mask) : String(group.mask),
      x: (values[item * 2] + (index % group.columns - (group.columns - 1) / 2) * columnWidth) * scale,
      y: (values[item * 2 + 1] + (Math.floor(index / group.columns) - (group.rows - 1) / 2) * rowHeight) * scale,
      width: cellWidth - 8, height: cellHeight - 8 })));
    const bounds = contours.flatMap(contour => contour.loops.map(loop => {
      const arc = loop[0], c = Math.cos(arc.rotation), s = Math.sin(arc.rotation);
      return { x: arc.x, y: arc.y, hw: Math.hypot(arc.rx * c, arc.ry * s), hh: Math.hypot(arc.rx * s, arc.ry * c) };
    }));
    positions.forEach(position => bounds.push({ x: position.x, y: position.y, hw: cellWidth / 2, hh: cellHeight / 2 }));
    const left = Math.min(...bounds.map(box => box.x - box.hw)) - 24;
    const top = Math.min(...bounds.map(box => box.y - box.hh)) - 24;
    const width = Math.max(...bounds.map(box => box.x + box.hw)) - left + 24;
    const height = Math.max(...bounds.map(box => box.y + box.hh)) - top + 24;
    const translated = new Set();
    for (const contour of contours) for (const loop of contour.loops) for (const arc of loop) {
      if (translated.has(arc)) continue;
      arc.x -= left; arc.y -= top; translated.add(arc);
    }
    for (const position of positions) { position.x -= left; position.y -= top; }
    return { width, height, contours, positions, shared, mode: 'ellipses' };
  }
}
