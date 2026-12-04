import { graphEdgePath } from '../renderers/graph.js';

const NS = 'http://www.w3.org/2000/svg';
let markerId = 0;

export function svgElement(tag, attributes = {}, text) {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

export function textColor(hex) {
  const color = hex.length === 4 ? hex.slice(1).split('').map(value => value + value).join('') : hex.slice(1);
  const rgb = [0, 2, 4].map(index => {
    const channel = parseInt(color.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

export function addNode(parent, node, geometry, theme, { shape = 'rect', labels = true, labelWidth = 120 } = {}) {
  const fill = theme.palette[node.branch % theme.palette.length];
  const group = svgElement('g', {
    'data-node': node.id,
    'aria-label': `${node.label}, ${node.leaves} leaves, weight ${node.value}`,
  });
  group.append(svgElement('title', {}, `${node.label}\nID: ${node.id}\nLeaves: ${node.leaves}\nWeight: ${node.value}`));
  group.append(svgElement(shape, { ...geometry, fill, stroke: theme.background, 'stroke-width': 1, 'data-shape': '' }));
  if (labels) {
    const x = shape === 'circle' ? geometry.cx : geometry.x + 10;
    const y = shape === 'circle' ? geometry.cy + 31 : geometry.y + geometry.height / 2;
    const available = shape === 'circle' ? labelWidth : geometry.width - 20;
    const label = node.label.slice(0, Math.max(1, Math.floor(available / (theme.fontSize * 0.65))));
    group.append(svgElement('text', {
      x, y, fill: shape === 'circle' ? theme.foreground : textColor(fill),
      'text-anchor': shape === 'circle' ? 'middle' : 'start', 'dominant-baseline': 'middle',
    }, label.length < node.label.length ? `${label.slice(0, -1)}…` : label));
  }
  parent.append(group);
  return group;
}

export function addGraph(parent, graph, positions, theme, { layered = false, direction = 'down' } = {}) {
  const byId = new Map(positions.map(position => [position.node.id, position]));
  const showLabels = graph.nodes.length <= 150;
  const labelLimit = Math.max(1, Math.floor(110 / (theme.fontSize * 0.65)));
  const occupied = positions.flatMap(({ node, x, y }) => [
    { x: x - 14, y: y - 14, width: 28, height: 28 },
    ...(showLabels ? [{ x: x - Math.min(node.label.length, labelLimit) * theme.fontSize * 0.65 / 2 - 3,
      y: y + 29 - theme.fontSize * 0.7, width: Math.min(node.label.length, labelLimit) * theme.fontSize * 0.65 + 6,
      height: theme.fontSize * 1.4 }] : []),
  ]);
  const arrow = `structviz-arrow-${++markerId}`;
  if (graph.directed) {
    const defs = svgElement('defs');
    const marker = svgElement('marker', {
      id: arrow, viewBox: '0 -4 9 8', refX: 9, refY: 0,
      markerWidth: 9, markerHeight: 8, markerUnits: 'userSpaceOnUse', orient: 'auto',
    });
    marker.append(svgElement('path', { d: 'M 0 -4 L 9 0 L 0 4 Z', fill: theme.graph.edgeColor }));
    defs.append(marker);
    parent.append(defs);
  }
  const pairs = new Set(graph.edges.map(edge => `${edge.source.index}:${edge.target.index}`));
  const labels = [];
  for (const edge of graph.edges) {
    const source = byId.get(edge.source.id);
    const target = byId.get(edge.target.id);
    const route = graphEdgePath(source, target, {
      reciprocal: graph.directed && pairs.has(`${edge.target.index}:${edge.source.index}`), layered, direction,
    });
    const group = svgElement('g', { 'data-edge': edge.index, 'data-source': edge.source.id, 'data-target': edge.target.id });
    const title = `${edge.source.label} ${graph.directed ? '→' : '—'} ${edge.target.label}`;
    group.append(svgElement('title', {}, `${title}${edge.data.label ? `\n${edge.data.label}` : ''}${edge.data.weight !== undefined ? `\nWeight: ${edge.data.weight}` : ''}`));
    group.append(svgElement('path', {
      d: route.d, fill: 'none', stroke: theme.graph.edgeColor, 'stroke-width': theme.graph.edgeWidth,
      ...(graph.directed ? { 'marker-end': `url(#${arrow})` } : {}),
    }));
    parent.append(group);
    if (edge.data.label && graph.edges.length <= 120) {
      const text = edge.data.label.length > 24 ? `${edge.data.label.slice(0, 23)}…` : edge.data.label;
      const width = text.length * theme.fontSize * 0.65 + 6;
      const height = theme.fontSize * 1.4;
      const distance = Math.hypot(target.x - source.x, target.y - source.y) || 1;
      const nx = -(target.y - source.y) / distance;
      const ny = (target.x - source.x) / distance;
      const candidates = [{ x: route.x, y: route.y - 8 },
        ...[16, 32, -16, -32].map(offset => ({ x: route.x + nx * offset, y: route.y + ny * offset }))];
      const point = candidates.find(({ x, y }) => !occupied.some(box =>
        x + width / 2 > box.x && x - width / 2 < box.x + box.width && y > box.y && y - height < box.y + box.height));
      if (!point) continue;
      occupied.push({ x: point.x - width / 2, y: point.y - height, width, height });
      labels.push(svgElement('text', {
        x: point.x, y: point.y, 'text-anchor': 'middle', fill: theme.muted,
        stroke: theme.background, 'stroke-width': 4, 'paint-order': 'stroke', 'stroke-linejoin': 'round',
      }, text));
    }
  }
  parent.append(...labels);
  for (const { node, x, y } of positions) {
    const group = svgElement('g', { 'data-node': node.id, 'aria-label': node.label });
    group.append(svgElement('title', {}, `${node.label}\nID: ${node.id}\n${graph.directed ? `Incoming: ${node.incoming.length}\nOutgoing: ${node.outgoing.length}` : `Degree: ${node.incoming.length + node.outgoing.length}`}`));
    group.append(svgElement('circle', { cx: x, cy: y, r: 10, fill: theme.palette[node.index % theme.palette.length], stroke: theme.background, 'stroke-width': 1.5, 'data-shape': '' }));
    if (showLabels) {
      group.append(svgElement('text', {
        x, y: y + 29, fill: theme.foreground, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
        stroke: theme.background, 'stroke-width': 4, 'paint-order': 'stroke', 'stroke-linejoin': 'round',
      }, node.label.length > labelLimit ? `${node.label.slice(0, labelLimit - 1)}…` : node.label));
    }
    parent.append(group);
  }
}
