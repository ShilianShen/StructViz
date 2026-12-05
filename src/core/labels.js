const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function createTextMeasurer(theme) {
  const context = document.createElement('canvas').getContext('2d');
  context.font = `${theme.fontSize}px ${theme.fontFamily}`;
  const metrics = new Map();
  const getMetrics = text => {
    if (!metrics.has(text)) metrics.set(text, context.measureText(text));
    return metrics.get(text);
  };
  const measure = text => getMetrics(text).width;
  measure.bounds = text => {
    const metrics = getMetrics(text);
    return { left: metrics.actualBoundingBoxLeft, right: metrics.actualBoundingBoxRight,
      ascent: metrics.actualBoundingBoxAscent, descent: metrics.actualBoundingBoxDescent };
  };
  measure.height = text => {
    const metrics = getMetrics(text);
    return metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
  };
  return measure;
}

export function fitLabel(text, width, measure) {
  if (width <= 0) return '';
  if (measure(text) <= width) return text;
  if (measure('…') > width) return '';
  const parts = Array.from(graphemes.segment(text), part => part.segment);
  let low = 0, high = parts.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(`${parts.slice(0, middle).join('')}…`) <= width) low = middle;
    else high = middle - 1;
  }
  return `${parts.slice(0, low).join('')}…`;
}

export function circleLabelWidths(positions, {
  maxWidth, fontSize, measure, labels = positions, radius = 10, offset = 29, gap = 8,
}) {
  if (!labels.length) return new Map();
  const ordered = [...positions].sort((a, b) => a.x - b.x);
  const indices = new Map(ordered.map((position, index) => [position, index]));
  const desired = new Map(labels.map(position => [position, Math.min(maxWidth, measure(position.node.label))]));
  const height = fontSize * 1.4;
  return new Map(labels.map(position => {
    let width = maxWidth;
    // Only nearby x coordinates can constrain this centered label. Dense trees
    // omit most labels before this pass, but all node shapes remain obstacles.
    for (const step of [-1, 1]) {
      for (let index = indices.get(position) + step; index >= 0 && index < ordered.length; index += step) {
        const other = ordered[index];
        const distance = Math.abs(other.x - position.x);
        if (distance > maxWidth + radius + gap) break;
        if (desired.has(other) && Math.abs(other.y - position.y) < height + 4) {
          const half = Math.min(desired.get(other) / 2, Math.max(0, (distance - gap) / 2));
          width = Math.min(width, Math.max(0, 2 * (distance - half - gap)));
        }
        if (Math.abs(other.y - position.y - offset) < height / 2 + radius + 4) {
          width = Math.min(width, Math.max(0, 2 * (distance - radius - 4)));
        }
      }
    }
    return [position, width];
  }));
}
