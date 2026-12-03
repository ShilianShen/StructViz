const NS = 'http://www.w3.org/2000/svg';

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
  return luminance > 0.179 ? '#132420' : '#ffffff';
}

export function addNode(parent, node, geometry, theme, { shape = 'rect', labels = true, labelWidth = 120 } = {}) {
  const fill = theme.palette[node.branch % theme.palette.length];
  const group = svgElement('g', {
    'data-node': node.id, role: 'button', tabindex: '-1',
    'aria-label': `${node.label}, ${node.leaves} leaves, weight ${node.value}`,
  });
  group.append(svgElement('title', {}, `${node.label}\nID: ${node.id}\nLeaves: ${node.leaves}\nWeight: ${node.value}`));
  if (shape === 'circle' && labels) {
    group.append(svgElement('rect', { x: geometry.cx - labelWidth / 2, y: geometry.cy - 14, width: labelWidth, height: 60, fill: 'transparent' }));
  }
  group.append(svgElement(shape, { ...geometry, fill, stroke: theme.background, 'stroke-width': 1, 'data-shape': '' }));
  if (labels) {
    const x = shape === 'circle' ? geometry.cx : geometry.x + 10;
    const y = shape === 'circle' ? geometry.cy + 31 : geometry.y + geometry.height / 2;
    const available = shape === 'circle' ? labelWidth : geometry.width - 20;
    const label = node.label.slice(0, Math.max(1, Math.floor(available / (theme.fontSize * 0.65))));
    group.append(svgElement('text', {
      x, y, fill: shape === 'circle' ? theme.foreground : textColor(fill),
      'text-anchor': shape === 'circle' ? 'middle' : 'start', 'dominant-baseline': 'middle',
      'pointer-events': 'none',
    }, label.length < node.label.length ? `${label.slice(0, -1)}…` : label));
  }
  parent.append(group);
  return group;
}
