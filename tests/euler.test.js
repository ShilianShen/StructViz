import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareSetFamily } from '../src/core/set-family.js';
import { layoutEuler } from '../src/renderers/euler.js';
import { arcPoint, contourPath } from '../src/renderers/euler-curves.js';
import { layoutVenn } from '../src/renderers/venn.js';

function familyFor(masks, count = 3, copies = 1) {
  const elements = masks.flatMap(mask => Array.from({ length: copies }, (_, index) => ({ id: `${mask}-${index}` })));
  return prepareSetFamily({ elements, sets: Array.from({ length: count }, (_, index) => ({
    id: String(index), members: elements.filter(element => Number(element.id.split('-')[0]) & (1 << index)).map(element => element.id),
  })) });
}

function inside(point, loops) {
  let result = false;
  const tau = Math.PI * 2;
  for (const arc of loops.flat()) {
    // Intersect a horizontal ray analytically with each elliptic arc. A tiny
    // vertical perturbation avoids querying a vertex shared by two arcs.
    const ratio = (point.y + 1e-7 - arc.y) / arc.ry;
    if (Math.abs(ratio) >= 1) continue;
    const angle = Math.asin(ratio);
    for (const intersection of [angle, Math.PI - angle]) {
      const distance = ((intersection - arc.start) * Math.sign(arc.sweep) % tau + tau) % tau;
      if (distance < Math.abs(arc.sweep) && arc.x + arc.rx * Math.cos(intersection) > point.x) result = !result;
    }
  }
  return result;
}

const membershipAt = (point, layout) => layout.contours.reduce((mask, contour) =>
  inside(point, contour.loops) ? mask | (1 << contour.set.index) : mask, 0);

function verify(family, layout, options = {}) {
  assert.equal(layout.positions.length, family.elements.length);
  assert.equal(new Set(layout.positions.map(position => position.element.id)).size, family.elements.length);
  assert.equal(layout.contours.length, family.sets.length);
  for (const position of layout.positions) {
    const expected = position.element.sets.reduce((mask, set) => mask | (1 << set.index), 0);
    assert.equal(position.mask, expected);
    for (const dx of [-position.width / 2, 0, position.width / 2]) {
      for (const dy of [-position.height / 2, 0, position.height / 2]) {
        const point = { x: position.x + dx, y: position.y + dy };
        assert.ok(point.x >= 0 && point.x <= layout.width && point.y >= 0 && point.y <= layout.height);
        assert.equal(membershipAt(point, layout), expected, `Label ${position.element.id} must stay in its exact region`);
      }
    }
  }
  // Check both sides of every arc, as well as a grid covering the entire canvas.
  // For joined circular regions, compare with the original Boolean arrangement
  // independently of the traced paths; empty masks must become outside space.
  const right = options.direction === 'right';
  const base = layoutVenn(family, { cellWidth: right ? options.cellHeight ?? 28 : options.cellWidth ?? 88,
    cellHeight: right ? options.cellWidth ?? 88 : options.cellHeight ?? 28 });
  const circles = base.circles.map(circle => right ? { ...circle, x: circle.y, y: circle.x } : circle);
  const occupied = new Set(layout.positions.map(position => position.mask));
  const points = [];
  for (const contour of layout.contours) {
    const path = contourPath(contour.loops);
    assert.equal(/[LHQVCST]/.test(path), false, 'Only elliptic arc commands may form a contour');
    for (const loop of contour.loops) {
      loop.forEach((arc, index) => {
        const end = arcPoint(arc, arc.start + arc.sweep);
        const next = arcPoint(loop[(index + 1) % loop.length], loop[(index + 1) % loop.length].start);
        assert.ok(Math.hypot(end.x - next.x, end.y - next.y) < 1e-6, 'Arc loops must close without straight connectors');
        for (const fraction of [0.25, 0.5, 0.75]) {
          const angle = arc.start + arc.sweep * fraction;
          const point = arcPoint(arc, angle);
          const epsilon = Math.min(arc.rx, arc.ry) * 1e-4;
          for (const sign of [-1, 1]) points.push({ x: point.x + sign * Math.cos(angle) * epsilon,
            y: point.y + sign * Math.sin(angle) * epsilon });
        }
      });
    }
  }
  for (let x = 0.5; x < 13; x++) {
    for (let y = 0.5; y < 11; y++) points.push({ x: x / 13 * layout.width, y: y / 11 * layout.height });
  }
  const observed = new Set();
  for (const point of points) {
    const mask = membershipAt(point, layout);
    if (mask) observed.add(mask);
    if (layout.mode === 'regions') {
      const original = circles.reduce((value, circle, index) => Math.hypot(point.x - circle.x, point.y - circle.y) < circle.r ? value | (1 << index) : value, 0);
      assert.equal(mask, occupied.has(original) ? original : 0, 'Curves must preserve occupied regions and omit empty ones');
    }
  }
  assert.deepEqual([...observed].sort(), [...new Set(layout.positions.map(position => position.mask).filter(Boolean))].sort());
  for (let i = 0; i < layout.positions.length; i++) {
    const a = layout.positions[i];
    for (const b of layout.positions.slice(i + 1)) {
      assert.ok(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2);
    }
  }
}

test('Euler omits exactly the empty regions for all 256 three-set membership patterns', () => {
  for (let pattern = 0; pattern < 256; pattern++) {
    const family = familyFor(Array.from({ length: 8 }, (_, mask) => mask).filter(mask => pattern & (1 << mask)));
    for (const direction of ['down', 'right']) {
      const layout = layoutEuler(family, { direction });
      verify(family, layout, { direction });
    }
  }
});

test('Euler nests strict subsets, separates disjoint sets, and coincides equal sets', () => {
  const nested = layoutEuler(familyFor([1, 3, 7]));
  assert.equal(nested.mode, 'nested');
  const ellipses = nested.contours.map(contour => contour.loops[0]);
  for (let index = 1; index < ellipses.length; index++) {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.1) {
      assert.equal(inside(arcPoint(ellipses[index][0], angle), [ellipses[index - 1]]), true);
    }
  }
  const equal = layoutEuler(familyFor([7]));
  assert.deepEqual(equal.contours[0].loops, equal.contours[1].loops);
  assert.deepEqual(equal.contours[1].loops, equal.contours[2].loops);
  assert.ok(equal.shared.every(segment => segment.owners.length === 3));
  const disjoint = layoutEuler(familyFor([1, 2, 4]));
  assert.equal(disjoint.mode, 'nested');
  const circles = disjoint.contours.map(contour => contour.loops[0][0]);
  assert.ok(circles[0].x + circles[0].rx < circles[1].x - circles[1].rx);
  assert.ok(circles[1].x + circles[1].rx < circles[2].x - circles[2].rx);
});

test('Euler supports empty sets and universes, dense regions, and deterministic transposition', () => {
  for (let count = 0; count <= 3; count++) {
    for (const masks of [[], [0]]) {
      const family = familyFor(masks, count);
      const layout = layoutEuler(family);
      verify(family, layout);
      assert.ok(layout.width > 0 && layout.height > 0);
      assert.ok(layout.contours.every(contour => !contour.loops.length));
    }
  }
  for (const masks of [[0], [1, 3, 7], [0, 1, 2, 3, 4, 5, 6, 7], [3, 5, 6]]) {
    const family = familyFor(masks, 3, 40);
    for (const direction of ['down', 'right']) {
      const options = { cellWidth: 160, cellHeight: 30, direction };
      const layout = layoutEuler(family, options);
      assert.deepEqual(layout, layoutEuler(family, options));
      assert.ok(layout.positions.every(position => position.width === 152 && position.height === 22));
      verify(family, layout, options);
    }
  }
  assert.throws(() => layoutEuler(familyFor([], 4)), /Euler diagram supports at most 3 sets/);
});
