// A bounded, deterministic force simulation produces a static diagram, not an animation.
export function layoutGraph(graph) {
  const seen = new Set();
  const components = [];
  for (const start of graph.nodes) {
    if (seen.has(start)) continue;
    seen.add(start);
    const nodes = [];
    const edges = new Set();
    const stack = [start];
    while (stack.length) {
      const node = stack.pop();
      nodes.push(node);
      for (const edge of [...node.incoming, ...node.outgoing]) {
        edges.add(edge);
        const other = edge.source === node ? edge.target : edge.source;
        if (!seen.has(other)) { seen.add(other); stack.push(other); }
      }
    }
    nodes.sort((a, b) => a.index - b.index);
    components.push(simulate({ nodes, edges: [...edges].sort((a, b) => a.index - b.index) }));
  }
  if (components.length <= 1) return components[0] ?? [];
  const boxes = components.map(positions => {
    const minX = Math.min(...positions.map(position => position.x));
    const minY = Math.min(...positions.map(position => position.y));
    return { positions, minX, minY,
      width: Math.max(...positions.map(position => position.x)) - minX + 140,
      height: Math.max(...positions.map(position => position.y)) - minY + 100 };
  });
  const rowWidth = Math.max(...boxes.map(box => box.width), Math.sqrt(boxes.reduce((sum, box) => sum + box.width * box.height, 0)));
  const packed = [];
  let x = 0, y = 0, rowHeight = 0;
  for (const box of boxes) {
    if (x && x + box.width > rowWidth) { y += rowHeight; x = 0; rowHeight = 0; }
    packed.push(...box.positions.map(position => ({ ...position, x: position.x - box.minX + x + 70, y: position.y - box.minY + y + 40 })));
    x += box.width;
    rowHeight = Math.max(rowHeight, box.height);
  }
  return packed.sort((a, b) => a.node.index - b.node.index);
}

function simulate(graph) {
  const count = graph.nodes.length;
  if (count === 0) return [];
  if (count === 1) return [{ node: graph.nodes[0], x: 0, y: 0 }];
  const spacing = 110;
  const radius = spacing * Math.sqrt(count) / 2;
  const positions = graph.nodes.map((node, index) => {
    const angle = index * Math.PI * (3 - Math.sqrt(5));
    const distance = radius * Math.sqrt((index + 0.5) / count);
    return { node, x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
  });
  const dx = new Float64Array(count);
  const dy = new Float64Array(count);
  const indices = new Map(graph.nodes.map((node, index) => [node, index]));
  const iterations = count > 300 ? 100 : 200;
  for (let step = 0; step < iterations; step++) {
    dx.fill(0);
    dy.fill(0);
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const x = positions[i].x - positions[j].x;
        const y = positions[i].y - positions[j].y;
        const square = Math.max(1, x * x + y * y);
        const force = spacing * spacing / square;
        dx[i] += x * force;
        dy[i] += y * force;
        dx[j] -= x * force;
        dy[j] -= y * force;
      }
    }
    for (const edge of graph.edges) {
      const i = indices.get(edge.source);
      const j = indices.get(edge.target);
      if (i === j) continue;
      const x = positions[i].x - positions[j].x;
      const y = positions[i].y - positions[j].y;
      const distance = Math.hypot(x, y);
      const force = distance / spacing;
      dx[i] -= x * force;
      dy[i] -= y * force;
      dx[j] += x * force;
      dy[j] += y * force;
    }
    const temperature = 18 * (1 - step / iterations) + 0.05;
    for (let i = 0; i < count; i++) {
      // Gentle gravity keeps connected components near their initial center.
      dx[i] -= positions[i].x * 0.1;
      dy[i] -= positions[i].y * 0.1;
      const length = Math.hypot(dx[i], dy[i]) || 1;
      const scale = Math.min(temperature, length) / length;
      positions[i].x += dx[i] * scale;
      positions[i].y += dy[i] * scale;
    }
  }
  return positions;
}

export function graphEdgePath(source, target, { reciprocal = false, layered = false, direction = 'down' } = {}) {
  if (source.node === target.node) {
    const { x, y } = source;
    return { d: `M ${x - 7} ${y - 8} C ${x - 44} ${y - 65} ${x + 44} ${y - 65} ${x + 7} ${y - 8}`, x, y: y - 48 };
  }
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const distance = Math.hypot(dx, dy) || 1;
  const ux = dx / distance;
  const uy = dy / distance;
  const offset = 13;
  const sx = source.x + ux * offset;
  const sy = source.y + uy * offset;
  const tx = target.x - ux * offset;
  const ty = target.y - uy * offset;
  if (layered) {
    const x = (source.x + target.x) / 2;
    const y = (source.y + target.y) / 2;
    return { d: direction === 'right'
      ? `M ${source.x + offset} ${source.y} C ${x} ${source.y} ${x} ${target.y} ${target.x - offset} ${target.y}`
      : `M ${source.x} ${source.y + offset} C ${source.x} ${y} ${target.x} ${y} ${target.x} ${target.y - offset}`, x, y };
  }
  const bend = reciprocal ? Math.min(48, distance * 0.22) : 0;
  const cx = (sx + tx) / 2 - uy * bend;
  const cy = (sy + ty) / 2 + ux * bend;
  // Clip against the tangent of curved edges, keeping both arrowheads outside nodes.
  const startLength = Math.hypot(cx - source.x, cy - source.y) || 1;
  const endLength = Math.hypot(target.x - cx, target.y - cy) || 1;
  const startX = source.x + (cx - source.x) / startLength * offset;
  const startY = source.y + (cy - source.y) / startLength * offset;
  const endX = target.x - (target.x - cx) / endLength * offset;
  const endY = target.y - (target.y - cy) / endLength * offset;
  return { d: `M ${startX} ${startY} Q ${cx} ${cy} ${endX} ${endY}`, x: (startX + 2 * cx + endX) / 4, y: (startY + 2 * cy + endY) / 4 };
}
