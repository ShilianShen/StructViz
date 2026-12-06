import { validateTensor } from './validation.js';

export function prepareTensor(data, kind = 'tensor') {
  validateTensor(data, kind);
  const rank = data.shape.length;
  const axes = data.shape.map((size, index) => ({
    size, label: data.axes?.[index]?.label ?? `Axis ${index}`,
    labels: data.axes?.[index]?.labels ?? Array.from({ length: size }, (_, index) => String(index)),
  }));
  let min = Infinity;
  let max = -Infinity;
  for (const value of data.values) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { data, rank, axes, min: data.values.length ? min : null, max: data.values.length ? max : null };
}
