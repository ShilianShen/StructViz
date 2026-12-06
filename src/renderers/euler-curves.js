const tau = Math.PI * 2;
const normalize = angle => (angle % tau + tau) % tau;
export const arcPoint = (arc, angle) => ({ x: arc.x + arc.rx * Math.cos(angle), y: arc.y + arc.ry * Math.sin(angle) });

export function arcPath(arc) {
  const end = arcPoint(arc, arc.start + arc.sweep);
  return `A ${arc.rx} ${arc.ry} 0 ${Math.abs(arc.sweep) > Math.PI ? 1 : 0} ${arc.sweep > 0 ? 1 : 0} ${end.x} ${end.y}`;
}

export function contourPath(loops) {
  return loops.map(loop => {
    const start = arcPoint(loop[0], loop[0].start);
    return `M ${start.x} ${start.y} ${loop.map(arcPath).join(' ')} Z`;
  }).join(' ');
}

export function ellipseLoop(x, y, rx, ry) {
  return [0, Math.PI].map(start => ({ x, y, rx, ry, start, sweep: Math.PI }));
}

// Every circle is split at its intersections with other circles. The mask on
// either side of an open arc is constant. Keep that arc exactly when the two
// sides differ in membership of the requested union of occupied Venn regions.
export function regionContours(circles, occupied, setCount) {
  const segments = [];
  circles.forEach((circle, index) => {
    const angles = [0, Math.PI];
    circles.forEach((other, otherIndex) => {
      if (index === otherIndex) return;
      const dx = other.x - circle.x;
      const dy = other.y - circle.y;
      const distance = Math.hypot(dx, dy);
      if (!distance || distance >= circle.r + other.r || distance <= Math.abs(circle.r - other.r)) return;
      const offset = Math.acos(Math.max(-1, Math.min(1,
        (circle.r ** 2 + distance ** 2 - other.r ** 2) / (2 * circle.r * distance))));
      const angle = Math.atan2(dy, dx);
      angles.push(normalize(angle - offset), normalize(angle + offset));
    });
    const sorted = [...new Set(angles)].sort((a, b) => a - b);
    sorted.forEach((start, segmentIndex) => {
      const end = sorted[segmentIndex + 1] ?? sorted[0] + tau;
      const arc = { x: circle.x, y: circle.y, rx: circle.r, ry: circle.r, start, sweep: end - start };
      const midpoint = arcPoint(arc, (start + end) / 2);
      const outside = circles.reduce((mask, other, otherIndex) => otherIndex !== index &&
        Math.hypot(midpoint.x - other.x, midpoint.y - other.y) < other.r ? mask | (1 << otherIndex) : mask, 0);
      const inside = outside | (1 << index);
      const owners = [];
      for (let setIndex = 0; setIndex < setCount; setIndex++) {
        const inner = occupied.has(inside) && Boolean(inside & (1 << setIndex));
        const outer = occupied.has(outside) && Boolean(outside & (1 << setIndex));
        if (inner !== outer) owners.push({ index: setIndex, forward: inner });
      }
      if (owners.length) segments.push({ arc, owners });
    });
  });

  const key = point => `${point.x.toFixed(6)},${point.y.toFixed(6)}`;
  const loops = Array.from({ length: setCount }, (_, setIndex) => {
    const arcs = segments.flatMap(({ arc, owners }) => {
      const owner = owners.find(item => item.index === setIndex);
      return owner ? [owner.forward ? arc : { ...arc, start: arc.start + arc.sweep, sweep: -arc.sweep }] : [];
    });
    const pending = new Set(arcs);
    const outgoing = new Map();
    for (const arc of arcs) {
      const at = key(arcPoint(arc, arc.start));
      if (!outgoing.has(at)) outgoing.set(at, []);
      outgoing.get(at).push(arc);
    }
    const result = [];
    const tangent = (arc, angle) => ({ x: -Math.sin(angle) * Math.sign(arc.sweep), y: Math.cos(angle) * Math.sign(arc.sweep) });
    while (pending.size) {
      const first = pending.values().next().value;
      const startKey = key(arcPoint(first, first.start));
      const loop = [];
      let arc = first;
      do {
        loop.push(arc);
        pending.delete(arc);
        const endKey = key(arcPoint(arc, arc.start + arc.sweep));
        if (endKey === startKey) break;
        const incoming = tangent(arc, arc.start + arc.sweep);
        const turn = next => {
          const direction = tangent(next, next.start);
          return Math.atan2(incoming.x * direction.y - incoming.y * direction.x,
            incoming.x * direction.x + incoming.y * direction.y);
        };
        arc = outgoing.get(endKey)?.filter(next => pending.has(next)).sort((a, b) => turn(b) - turn(a))[0];
        if (!arc) throw new Error('Euler contour could not be closed.');
      } while (arc);
      result.push(loop);
    }
    return result;
  });
  return { loops, shared: segments.filter(segment => segment.owners.length > 1) };
}
