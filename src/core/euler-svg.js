import { svgElement, svgLabel } from './svg.js';
import { fitLabel } from './labels.js';
import { layoutEuler } from '../renderers/euler.js';
import { arcPoint, arcPath, contourPath } from '../renderers/euler-curves.js';

export function addEuler(parent, family, theme, { width, direction, measure }) {
  const lineHeight = theme.fontSize * 1.6 + 4;
  const cellWidth = Math.max(32, Math.min(width / 3,
    Math.max(0, ...family.elements.map(element => measure(element.label))) + 20));
  const layout = layoutEuler(family, { cellWidth, cellHeight: lineHeight, direction });
  const opacity = 0.22;
  const universe = svgElement('rect', { width: layout.width, height: layout.height,
    fill: theme.background, 'data-universe': '', 'data-euler-layout': layout.mode });
  universe.append(svgElement('title', {}, 'Declared elements form the universe. Each nonempty set is connected. Connecting areas may have no elements. Areas do not represent cardinality.'));
  parent.append(universe);
  for (const { set, loops } of layout.contours) {
    const color = theme.palette[set.index % theme.palette.length];
    const description = `${set.label}\nID: ${set.id}\nMembers: ${set.members.length}${set.members.length ? '' : '\nEmpty set (no contour)'}`;
    const group = svgElement('g', { 'data-set': set.id, 'aria-label': description });
    group.append(svgElement('title', {}, description));
    if (loops.length) group.append(svgElement('path', {
      d: contourPath(loops),
      fill: color, 'fill-opacity': opacity, 'fill-rule': 'evenodd',
      stroke: color, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'data-contour': '',
    }));
    parent.append(group);
  }
  // Interleave the owners' colors only along coincident arcs. Ordinary contours
  // stay solid, while equal sets and shared edges retain every set's identity.
  for (const { arc, owners } of layout.shared) {
    const start = arcPoint(arc, arc.start);
    owners.forEach(({ index }, ownerIndex) => parent.append(svgElement('path', {
      d: `M ${start.x} ${start.y} ${arcPath(arc)}`,
      fill: 'none', stroke: theme.palette[index % theme.palette.length], 'stroke-width': 2.5,
      ...(ownerIndex ? { 'stroke-dasharray': `6 ${6 * (owners.length - 1)}`, 'stroke-dashoffset': -6 * ownerIndex } : {}),
      'pointer-events': 'none', 'data-shared-boundary': '', 'data-owner': family.sets[index].id,
    })));
  }
  if (!family.elements.length && !family.sets.length) {
    parent.append(svgLabel('Empty set family', { x: 0, y: lineHeight }, theme.contrastBackground));
  }
  for (const { element, mask, x, y, width: boxWidth } of layout.positions) {
    const membership = element.sets.length ? element.sets.map(set => `${set.label} [${set.id}]`).join(', ') : 'None (outside all sets)';
    const title = `${element.label}\nID: ${element.id}\nSets: ${membership}`;
    const group = svgElement('g', { 'data-element': element.id, 'data-membership': mask, 'aria-label': title });
    group.append(svgElement('title', {}, title));
    const text = fitLabel(element.label, boxWidth - 8, measure);
    if (text) group.append(svgLabel(text, { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'middle' },
      theme.contrastBackground, element.sets.map(set => ({ color: theme.palette[set.index % theme.palette.length], opacity }))));
    parent.append(group);
  }
}
