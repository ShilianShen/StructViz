// Divide the numeric range into discrete palette bins, including extreme finite values.
export function heatmapBin(value, min, max, count) {
  if (min === max) return Math.floor((count - 1) / 2);
  const scale = Math.max(Math.abs(min), Math.abs(max));
  const ratio = (value / scale - min / scale) / (max / scale - min / scale);
  return Math.max(0, Math.min(count - 1, Math.floor(ratio * count)));
}

export function layoutHeatmap(tensor, { direction = 'down', cellWidth = 64, cellHeight = 36 } = {}) {
  if (tensor.rank > 2) throw new Error('Heatmap supports Matrix data (Tensor with at most 2 axes).');
  const columns = tensor.rank === 2 ? tensor.data.shape[1] : tensor.rank === 1 ? tensor.data.shape[0] : 1;
  const rows = tensor.rank === 2 ? tensor.data.shape[0] : 1;
  const transpose = direction === 'right';
  const cells = tensor.data.values.map((value, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    return { index, value, coordinates: tensor.rank === 2 ? [row, column] : tensor.rank === 1 ? [column] : [],
      x: (transpose ? row : column) * cellWidth, y: (transpose ? column : row) * cellHeight,
      width: cellWidth, height: cellHeight };
  });
  return { cells, rows: transpose ? columns : rows, columns: transpose ? rows : columns };
}
