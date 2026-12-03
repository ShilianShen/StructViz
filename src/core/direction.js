export function orientPoint(point, direction = 'down') {
  return direction === 'right' ? { ...point, x: point.y, y: point.x } : { ...point };
}

export function orientRectangle(rectangle, direction = 'down') {
  const point = orientPoint(rectangle, direction);
  return direction === 'right'
    ? { ...point, width: rectangle.height, height: rectangle.width }
    : point;
}

export function treeLinkPath(parent, child, direction = 'down') {
  const mid = (parent.y + child.y) / 2;
  const [start, first, second, end] = [
    parent, { x: parent.x, y: mid }, { x: child.x, y: mid }, child,
  ].map(point => orientPoint(point, direction));
  return `M${start.x},${start.y} C${first.x},${first.y} ${second.x},${second.y} ${end.x},${end.y}`;
}
