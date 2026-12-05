import { svgElement } from './svg.js';
import { fitLabel } from './labels.js';
import { layoutVenn } from '../renderers/venn.js';

export function addVenn(parent, family, theme, { width, height, direction, measure }) {
  const lineHeight = theme.fontSize * 1.6 + 4;
  const cellWidth = Math.max(32, Math.min(width / 3,
    Math.max(0, ...family.elements.map(element => measure(element.label))) + 20));
  const layout = layoutVenn(family, { cellWidth, cellHeight: lineHeight,
    minScale: Math.max(32, Math.min(width / 8, height / 7)), direction });
  const label = (text, x, y, attributes = {}) => svgElement('text', {
    x, y, fill: theme.foreground, 'dominant-baseline': 'middle', ...attributes,
  }, text);
  const universe = svgElement('rect', { width: layout.width, height: layout.height,
    fill: theme.background, 'data-universe': '' });
  universe.append(svgElement('title', {}, 'Declared elements form the universe. Circle areas do not represent cardinality.'));
  parent.append(universe);
  for (const circle of layout.circles) {
    const { set, x, y, r } = circle;
    const color = theme.palette[set.index % theme.palette.length];
    const group = svgElement('g', { 'data-set': set.id, 'aria-label': `${set.label}, ${set.members.length} members` });
    group.append(svgElement('title', {}, `${set.label}\nID: ${set.id}\nMembers: ${set.members.length}`));
    group.append(svgElement('circle', { cx: x, cy: y, r, fill: color, 'fill-opacity': 0.1,
      stroke: color, 'stroke-width': 2 }));
    parent.append(group);
  }
  for (const { element, mask, x, y, width: boxWidth, height: boxHeight } of layout.positions) {
    const membership = element.sets.length ? element.sets.map(set => `${set.label} [${set.id}]`).join(', ') : 'None (outside all sets)';
    const title = `${element.label}\nID: ${element.id}\nSets: ${membership}`;
    const group = svgElement('g', { 'data-element': element.id, 'data-membership': mask, 'aria-label': title });
    group.append(svgElement('title', {}, title));
    group.append(svgElement('rect', { x: x - boxWidth / 2, y: y - boxHeight / 2,
      width: boxWidth, height: boxHeight, rx: theme.borderRadius, fill: theme.background }));
    group.append(label(fitLabel(element.label, boxWidth - 8, measure), x, y, { 'text-anchor': 'middle' }));
    parent.append(group);
  }
}
