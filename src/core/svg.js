import { graphEdgePath } from '../renderers/graph.js';
import { createTextMeasurer, fitLabel, circleLabelWidths } from './labels.js';

const NS = 'http://www.w3.org/2000/svg';
let markerId = 0;

export function svgElement(tag, attributes = {}, text) {
  const element = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  if (text !== undefined) element.textContent = text;
  return element;
}

function colorChannels(hex) {
  // Transparent canvases use white as the light theme's contrast reference.
  if (hex === 'transparent') hex = '#ffffff';
  const color = hex.length === 4 ? hex.slice(1).split('').map(value => value + value).join('') : hex.slice(1);
  return [0, 2, 4].map(index => parseInt(color.slice(index, index + 2), 16) / 255);
}

export function textColor(background, overlays = []) {
  let channels = colorChannels(background);
  for (const { color, opacity } of overlays) {
    const foreground = colorChannels(color);
    channels = channels.map((channel, index) => foreground[index] * opacity + channel * (1 - opacity));
  }
  const rgb = channels.map(channel => {
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? '#000000' : '#ffffff';
}

export function svgLabel(text, attributes, background, overlays = []) {
  return svgElement('text', { ...attributes, fill: textColor(background, overlays) }, text);
}

export function addNode(parent, node, geometry, theme, {
  shape = 'rect', labels = true, labelWidth = Infinity, vertical = false, measure = createTextMeasurer(theme),
} = {}) {
  const fill = theme.palette[node.index % theme.palette.length];
  const group = svgElement('g', {
    'data-node': node.id,
    'aria-label': `${node.label}, ${node.leaves} leaves, weight ${node.value}`,
  });
  group.append(svgElement('title', {}, `${node.label}\nID: ${node.id}\nLeaves: ${node.leaves}\nWeight: ${node.value}`));
  group.append(svgElement(shape, { ...geometry, fill, stroke: theme.background, 'stroke-width': 1, 'data-shape': '' }));
  if (labels) {
    const x = shape === 'circle' ? geometry.cx : vertical ? geometry.x + geometry.width / 2 : geometry.x + 10;
    const y = shape === 'circle' ? geometry.cy + 31 : vertical ? geometry.y + 10 : geometry.y + geometry.height / 2;
    const available = shape === 'circle' ? labelWidth : (vertical ? geometry.height : geometry.width) - 20;
    const label = fitLabel(node.label, available, measure);
    if (label) group.append(svgLabel(label, {
      ...(vertical ? { transform: `translate(${x} ${y}) rotate(90)` } : { x, y }),
      'text-anchor': shape === 'circle' ? 'middle' : 'start', 'dominant-baseline': 'middle',
    }, shape === 'circle' ? theme.contrastBackground : fill));
  }
  parent.append(group);
  return group;
}

export function addGraph(parent, graph, positions, theme, {
  layered = false, direction = 'down', labelWidth = Infinity, measure = createTextMeasurer(theme),
} = {}) {
  const byId = new Map(positions.map(position => [position.node.id, position]));
  const showLabels = graph.nodes.length <= 150;
  const widths = circleLabelWidths(positions, { maxWidth: labelWidth, fontSize: theme.fontSize, measure,
    labels: showLabels ? positions : [] });
  const nodeLabels = new Map(positions.map(position => [position,
    showLabels ? fitLabel(position.node.label, widths.get(position), measure) : '']));
  const occupied = positions.flatMap(position => {
    const { x, y } = position;
    const label = nodeLabels.get(position);
    return [
      { x: x - 14, y: y - 14, width: 28, height: 28 },
      ...(label ? [{ x: x - measure(label) / 2 - 3,
        y: y + 29 - theme.fontSize * 0.7, width: measure(label) + 6,
        height: theme.fontSize * 1.4 }] : []),
    ];
  });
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
      const height = theme.fontSize * 1.4;
      const distance = Math.hypot(target.x - source.x, target.y - source.y) || 1;
      const nx = -(target.y - source.y) / distance;
      const ny = (target.x - source.x) / distance;
      const candidates = [{ x: route.x, y: route.y - 8 },
        ...[16, 32, -16, -32].map(offset => ({ x: route.x + nx * offset, y: route.y + ny * offset }))];
      let point;
      for (const candidate of candidates) {
        let available = labelWidth;
        for (const box of occupied) {
          if (candidate.y <= box.y || candidate.y - height >= box.y + box.height) continue;
          const distance = Math.max(box.x - candidate.x, candidate.x - box.x - box.width, 0);
          available = Math.min(available, Math.max(0, 2 * (distance - 3)));
        }
        if (!point || available > point.available) point = { ...candidate, available };
        if (available >= measure(edge.data.label) + 6) break;
      }
      if (!point) continue;
      const text = fitLabel(edge.data.label, point.available - 6, measure);
      if (!text || text === '…') continue;
      const width = measure(text) + 6;
      occupied.push({ x: point.x - width / 2, y: point.y - height, width, height });
      labels.push(svgLabel(text, {
        x: point.x, y: point.y, 'text-anchor': 'middle',
      }, theme.contrastBackground));
    }
  }
  parent.append(...labels);
  for (const position of positions) {
    const { node, x, y } = position;
    const group = svgElement('g', { 'data-node': node.id, 'aria-label': node.label });
    group.append(svgElement('title', {}, `${node.label}\nID: ${node.id}\n${graph.directed ? `Incoming: ${node.incoming.length}\nOutgoing: ${node.outgoing.length}` : `Degree: ${node.incoming.length + node.outgoing.length}`}`));
    group.append(svgElement('circle', { cx: x, cy: y, r: 10, fill: theme.palette[node.index % theme.palette.length], stroke: theme.background, 'stroke-width': 1.5, 'data-shape': '' }));
    const label = nodeLabels.get(position);
    if (label) {
      group.append(svgLabel(label, {
        x, y: y + 29, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
      }, theme.contrastBackground));
    }
    parent.append(group);
  }
}
