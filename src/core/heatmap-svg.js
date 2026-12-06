import { svgElement, svgLabel } from './svg.js';
import { fitLabel } from './labels.js';
import { heatmapBin, layoutHeatmap } from '../renderers/heatmap.js';

export function addHeatmap(parent, tensor, theme, { direction, measure }) {
  const text = (value, x, y, width = 180, anchor = 'start', background = theme.contrastBackground) => {
    const label = fitLabel(value, width, measure);
    if (label) parent.append(svgLabel(label, { x, y, 'text-anchor': anchor, 'dominant-baseline': 'middle' }, background));
  };
  let top = 0;
  if (!tensor.data.values.length) {
    parent.append(svgLabel('Empty Matrix', { x: 0, y: top, 'data-empty': '' }, theme.contrastBackground));
    return;
  }
  const horizontal = tensor.axes[tensor.rank === 2 ? (direction === 'right' ? 0 : 1) : 0];
  const vertical = tensor.rank === 2 ? tensor.axes[direction === 'right' ? 1 : 0] :
    direction === 'right' ? tensor.axes[0] : undefined;
  const horizontalAxis = tensor.rank === 1 && direction === 'right' ? undefined : horizontal;
  const gap = 8;
  const lineHeight = theme.fontSize + 6;
  const labelWidth = vertical ? vertical.labels.reduce((width, label) => Math.max(width, Math.min(120, measure(label))),
    Math.min(120, measure(vertical.label))) : 0;
  const left = vertical ? labelWidth + gap : 0;
  const valueWidth = tensor.data.values.reduce((width, value) => Math.max(width, Math.min(88, measure(String(value)) + 12)), 36);
  const cellWidth = (horizontalAxis?.labels ?? []).reduce((width, label) => Math.max(width, Math.min(88, measure(label) + 12)),
    Math.max(valueWidth, theme.fontSize * 2.5));
  const cellHeight = Math.max(26, theme.fontSize * 2);
  const layout = layoutHeatmap(tensor, { direction, cellWidth, cellHeight });
  const gridWidth = layout.columns * cellWidth;
  if (vertical || horizontalAxis) {
    if (vertical) text(vertical.label, 0, top, labelWidth);
    if (horizontalAxis) text(horizontalAxis.label, left, top, Math.max(cellWidth, gridWidth));
    top += lineHeight;
  }
  if (horizontalAxis) {
    horizontalAxis.labels.forEach((label, index) => text(label, left + (index + 0.5) * cellWidth, top,
      cellWidth - 8, 'middle'));
    top += lineHeight / 2 + 4;
  }
  if (vertical) {
    vertical.labels.forEach((label, index) => text(label, left - gap, top + (index + 0.5) * cellHeight,
      labelWidth, 'end'));
  }
  for (const cell of layout.cells) {
    const fill = theme.palette[heatmapBin(cell.value, tensor.min, tensor.max, theme.palette.length)];
    const x = left + cell.x;
    const y = top + cell.y;
    const coordinates = cell.coordinates.map((coordinate, axis) => `${tensor.axes[axis].label}: ${tensor.axes[axis].labels[coordinate]}`);
    const description = `${coordinates.length ? coordinates.join(', ') : 'Scalar'}\nValue: ${cell.value}`;
    const group = svgElement('g', { 'data-cell': cell.index, 'data-coordinates': cell.coordinates.join(','),
      'data-value': cell.value, 'aria-label': description });
    group.append(svgElement('title', {}, description));
    group.append(svgElement('rect', { x, y, width: cell.width, height: cell.height,
      fill, stroke: theme.background, 'stroke-width': 1, 'data-shape': '' }));
    const label = fitLabel(String(cell.value), cell.width - 8, measure);
    if (label) group.append(svgLabel(label, { x: x + cell.width / 2, y: y + cell.height / 2,
      'text-anchor': 'middle', 'dominant-baseline': 'middle' }, fill));
    parent.append(group);
  }
  // Keep a vertical discrete color scale beside the grid, with high values at the top.
  const legendX = left + gridWidth + 16;
  const count = tensor.min === tensor.max ? 1 : theme.palette.length;
  const segmentHeight = Math.max(lineHeight, Math.min(28, layout.rows * cellHeight / count));
  const legendY = top + (layout.rows * cellHeight - count * segmentHeight) / 2;
  const legend = svgElement('g', { 'data-legend': '', transform: `translate(${legendX} ${legendY})` });
  parent.append(legend);
  const swatchWidth = 14;
  const format = value => {
    const rounded = value.toPrecision(4);
    // Rounding MAX_VALUE to four significant digits can exceed Number's range.
    return Number.isFinite(Number(rounded)) ? String(Number(rounded)) : rounded;
  };
  const tick = (value, y) => {
    const label = svgLabel(fitLabel(format(value), 88, measure), {
      x: swatchWidth + 6, y, 'dominant-baseline': 'middle',
    }, theme.contrastBackground);
    label.append(svgElement('title', {}, String(value)));
    legend.append(label);
  };
  for (let index = 0; index < count; index++) {
    const fraction = index / count;
    const next = (index + 1) / count;
    const lower = tensor.min * (1 - fraction) + tensor.max * fraction;
    const upper = tensor.min * (1 - next) + tensor.max * next;
    const color = theme.palette[count === 1 ? heatmapBin(tensor.min, tensor.min, tensor.max, theme.palette.length) : index];
    const y = (count - 1 - index) * segmentHeight;
    const item = svgElement('g', { 'data-bin': index });
    item.append(svgElement('title', {}, tensor.min === tensor.max ? String(tensor.min) :
      `[${lower}, ${upper}${index === count - 1 ? ']' : ')'}`));
    item.append(svgElement('rect', { x: 0, y, width: swatchWidth, height: segmentHeight, fill: color }));
    legend.append(item);
  }
  if (tensor.min === tensor.max) tick(tensor.min, segmentHeight / 2);
  else {
    tick(tensor.min, count * segmentHeight);
    tick(tensor.max, 0);
  }
}
