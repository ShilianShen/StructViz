import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareSetFamily } from '../src/core/set-family.js';
import { layoutEuler } from '../src/renderers/euler.js';
import { arcPoint, contourPath } from '../src/renderers/euler-curves.js';
import { layoutVenn } from '../src/renderers/venn.js';
import { readExample } from './helpers/examples.js';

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
    const rotation = arc.rotation ?? 0;
    const sine = Math.cos(rotation) * arc.ry, cosine = Math.sin(rotation) * arc.rx;
    const phase = Math.atan2(cosine, sine);
    const ratio = (point.y + 1e-7 - arc.y) / Math.hypot(sine, cosine);
    if (Math.abs(ratio) >= 1) continue;
    const angle = Math.asin(ratio);
    for (const intersection of [angle - phase, Math.PI - angle - phase]) {
      const distance = ((intersection - arc.start) * Math.sign(arc.sweep) % tau + tau) % tau;
      if (distance < Math.abs(arc.sweep) && arcPoint(arc, intersection).x > point.x) result = !result;
    }
  }
  return result;
}

const membershipAt = (point, layout) => layout.contours.reduce((mask, contour) =>
  inside(point, contour.loops) ? mask | (1n << BigInt(contour.set.index)) : mask, 0n);

function verify(family, layout, options = {}) {
  assert.equal(layout.positions.length, family.elements.length);
  assert.equal(new Set(layout.positions.map(position => position.element.id)).size, family.elements.length);
  assert.equal(layout.contours.length, family.sets.length);
  for (const position of layout.positions) {
    const expected = position.element.sets.reduce((mask, set) => mask | (1n << BigInt(set.index)), 0n);
    assert.equal(BigInt(position.mask), expected);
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
  const base = family.sets.length <= 3 ? layoutVenn(family, { cellWidth: right ? options.cellHeight ?? 28 : options.cellWidth ?? 88,
    cellHeight: right ? options.cellWidth ?? 88 : options.cellHeight ?? 28 }) : null;
  const circles = base?.circles.map(circle => right ? { ...circle, x: circle.y, y: circle.x } : circle);
  const occupied = new Set(layout.positions.map(position => BigInt(position.mask)));
  const points = [];
  for (const contour of layout.contours) {
    const areas = contour.loops.map(loop => loop.reduce((area, arc) => {
      const start = arcPoint(arc, arc.start), end = arcPoint(arc, arc.start + arc.sweep);
      return area + (arc.rx * arc.ry * arc.sweep + arc.x * (end.y - start.y) - arc.y * (end.x - start.x)) / 2;
    }, 0));
    assert.equal(areas.filter(area => (options.direction === 'right' ? -area : area) > 1e-6).length,
      contour.set.members.length ? 1 : 0, `Set ${contour.set.id} must have one connected filled region, allowing holes`);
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
      assert.equal(mask, occupied.has(BigInt(original)) ? BigInt(original) : 0n, 'Curves must preserve occupied regions and omit empty ones');
    }
  }
  if (layout.mode === 'regions' || layout.mode === 'nested') {
    assert.deepEqual([...observed].sort(), [...new Set(layout.positions.map(position => BigInt(position.mask)).filter(Boolean))].sort());
  }
  for (let i = 0; i < layout.positions.length; i++) {
    const a = layout.positions[i];
    for (const b of layout.positions.slice(i + 1)) {
      assert.ok(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2);
    }
  }
}

test('Euler keeps sets connected and labels exact for all 256 three-set membership patterns', () => {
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
});

test('Euler supports multi-set intersections, nesting, equality, empty sets, and all 64 set identities', async () => {
  const complex = await readExample('set-family-multiple');
  const highBits = {
    elements: [{ id: 'low' }, { id: 'high' }, { id: 'both' }, { id: 'outside' }],
    sets: Array.from({ length: 64 }, (_, index) => ({ id: String(index),
      members: index === 0 ? ['low', 'both'] : index === 63 ? ['high', 'both'] : [] })),
  };
  const dense = {
    elements: Array.from({ length: 70 }, (_, index) => ({ id: String(index) })),
    sets: Array.from({ length: 6 }, (_, index) => ({ id: String(index),
      members: Array.from({ length: 70 }, (_, value) => value).filter(value => value & (1 << index)).map(String) })),
  };
  for (const data of [complex, highBits, dense, {
    ...highBits, sets: highBits.sets.map(set => ({ ...set, members: ['low', 'high', 'both'] })),
  }, {
    ...highBits, sets: highBits.sets.map((set, index) => ({ ...set,
      members: index === 0 ? ['low', 'high', 'both'] : index === 32 ? ['high', 'both'] : index === 63 ? ['both'] : [] })),
  }, { elements: [], sets: highBits.sets.map(set => ({ ...set, members: [] })) }]) {
    const family = prepareSetFamily(data);
    for (const direction of ['down', 'right']) {
      const options = { cellWidth: 140, cellHeight: 32, direction };
      const layout = layoutEuler(family, options);
      assert.deepEqual(layout, layoutEuler(family, options), 'Multi-set layouts must remain deterministic');
      verify(family, layout, options);
    }
  }
  assert.equal(layoutEuler(prepareSetFamily(complex)).mode, 'ellipses');
});

test('The six-set example uses compact complete ellipses with full subset containment', async () => {
  const family = prepareSetFamily(await readExample('set-family-multiple'));
  for (const [cellWidth, cellHeight] of [[88, 28], [96, 26.4], [140, 32]]) {
    for (const direction of ['down', 'right']) {
      const options = { cellWidth, cellHeight, direction };
      const layout = layoutEuler(family, options);
      assert.equal(layout.mode, 'ellipses', 'The default example must not regress to routed connectors');
      assert.ok(Math.max(layout.width, layout.height) < cellWidth * 14, 'Keep the default drawing compact');
      assert.ok(layout.contours.every(contour => contour.loops.length === 1 && contour.loops[0].length === 2));
      const mammals = layout.contours.find(contour => contour.set.id === 'A');
      const cats = layout.contours.find(contour => contour.set.id === 'B');
      for (let index = 0; index < 128; index++) {
        assert.equal(inside(arcPoint(cats.loops[0][0], index * Math.PI / 64), mammals.loops), true,
          'The whole Wild cats ellipse must lie inside Mammals');
      }
      verify(family, layout, options);
    }
  }
});
