import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import schema from '../schemas/set-family.schema.json' with { type: 'json' };
import { prepareSetFamily } from '../src/core/set-family.js';
import { SET_FAMILY_LIMITS } from '../src/core/validation.js';
import { layoutVenn } from '../src/renderers/venn.js';
import { readExample } from './helpers/examples.js';

const sample = await readExample('set-family');

test('Set Family schema and normalization keep elements, named subsets, and metadata separate', () => {
  const validate = new Ajv({ strict: true }).compile(schema);
  const data = structuredClone(sample);
  data.attributes = { domain: 'example' };
  data.elements[0].attributes = { value: 1 };
  data.sets[0].attributes = { category: 'test' };
  const original = structuredClone(data);
  assert.equal(validate(data), true);
  const family = prepareSetFamily(data);
  assert.equal(family.data, data);
  assert.deepEqual(family.byId.get('a').sets.map(set => set.id), ['A', 'B']);
  assert.deepEqual(family.byId.get('d').sets.map(set => set.id), ['A']);
  assert.deepEqual(family.byId.get('g').sets.map(set => set.id), ['C']);
  assert.deepEqual(family.byId.get('h').sets, []);
  assert.equal(family.setById.get('A').members[0], family.byId.get('a'));
  assert.deepEqual(data, original);
  for (const invalid of [null, {}, { vertices: [], edges: [] }, { ...data, color: '#fff' },
    { elements: [{ id: '' }], sets: [] }, { elements: [{ id: 'x', label: false }], sets: [] },
    { elements: [], sets: [{ id: 'A' }] }, { elements: [], sets: [{ id: 'A', members: [1] }] },
    { elements: [{ id: 'x' }], sets: [{ id: 'A', members: ['x', 'x'] }] }]) {
    assert.equal(validate(invalid), false);
    assert.throws(() => prepareSetFamily(invalid), /Invalid Set Family/);
  }
});

test('Set Family rejects ambiguous identities and missing members, but allows empty and equal subsets', () => {
  assert.throws(() => prepareSetFamily({ elements: [{ id: 'x' }, { id: 'x' }], sets: [] }), /Duplicate element ID/);
  assert.throws(() => prepareSetFamily({ elements: [], sets: [{ id: 'A', members: [] }, { id: 'A', members: [] }] }), /Duplicate set ID/);
  assert.throws(() => prepareSetFamily({ elements: [], sets: [{ id: 'A', members: ['missing'] }] }), /unknown element/);
  const family = prepareSetFamily({ elements: [{ id: 'A' }], sets: [{ id: 'A', members: ['A'] }, { id: 'B', members: ['A'] }, { id: 'empty', members: [] }] });
  assert.equal(family.elements[0].label, 'A');
  assert.equal(family.sets[0].label, 'A');
  assert.equal(family.sets[2].members.length, 0);
  assert.equal(layoutVenn(family).positions.length, 1);
  assert.deepEqual(prepareSetFamily({ elements: [], sets: [] }).elements, []);
});

test('Set Family limits are independent of the three-set Venn renderer limit', () => {
  const sets = Array.from({ length: SET_FAMILY_LIMITS.sets }, (_, index) => ({ id: String(index), members: [] }));
  const family = prepareSetFamily({ elements: [], sets });
  assert.equal(family.sets.length, SET_FAMILY_LIMITS.sets);
  assert.throws(() => layoutVenn(family), /at most 3 sets/);
  assert.throws(() => prepareSetFamily({ elements: [], sets: [...sets, { id: 'extra', members: [] }] }), /set limit/);
  const elements = Array.from({ length: SET_FAMILY_LIMITS.elements + 1 }, (_, index) => ({ id: String(index) }));
  assert.throws(() => prepareSetFamily({ elements, sets: [] }), /element/);
  elements.pop();
  assert.throws(() => prepareSetFamily({ elements, sets: sets.slice(0, 6).map(set => ({ ...set, members: elements.map(element => element.id) })) }), /membership limit/);
});

test('Venn packs every label wholly in its exact membership region, in both directions', () => {
  for (let count = 0; count <= 3; count++) {
    const elements = Array.from({ length: 2 ** count * 13 }, (_, index) => ({ id: String(index) }));
    const sets = Array.from({ length: count }, (_, index) => ({ id: String(index),
      members: elements.filter((element, mask) => mask % 2 ** count & (1 << index)).map(element => element.id) }));
    const family = prepareSetFamily({ elements, sets });
    for (const direction of ['down', 'right']) {
      const options = { cellWidth: 150, cellHeight: 30, direction };
      const layout = layoutVenn(family, options);
      assert.deepEqual(layout, layoutVenn(family, options), 'Layout must be deterministic');
      assert.equal(layout.positions.length, elements.length);
      assert.equal(layout.circles.length, count);
      for (const position of layout.positions) {
        const { x, y, width, height, mask } = position;
        assert.equal(mask, Number(position.element.id) % 2 ** count);
        for (const dx of [-width / 2, 0, width / 2]) {
          for (const dy of [-height / 2, 0, height / 2]) {
            assert.ok(x + dx > 0 && x + dx < layout.width && y + dy > 0 && y + dy < layout.height);
            layout.circles.forEach((circle, index) => {
              assert.equal(Math.hypot(x + dx - circle.x, y + dy - circle.y) < circle.r, Boolean(mask & (1 << index)));
            });
          }
        }
        for (const other of layout.positions) {
          if (other === position) continue;
          assert.ok(Math.abs(x - other.x) >= (width + other.width) / 2 || Math.abs(y - other.y) >= (height + other.height) / 2);
        }
      }
    }
  }
});

test('Venn retains empty sets and an empty universe, and scales dense regions', () => {
  for (let count = 0; count <= 3; count++) {
    const family = prepareSetFamily({ elements: [], sets: Array.from({ length: count }, (_, index) => ({ id: String(index), members: [] })) });
    const layout = layoutVenn(family);
    assert.ok(layout.width > 0 && layout.height > 0);
    assert.equal(layout.circles.length, count);
    assert.deepEqual(layout.positions, []);
  }
  const elements = Array.from({ length: SET_FAMILY_LIMITS.elements }, (_, index) => ({ id: String(index) }));
  const layout = layoutVenn(prepareSetFamily({ elements, sets: [{ id: 'all', members: elements.map(element => element.id) }] }));
  assert.equal(layout.positions.length, elements.length);
  assert.ok(layout.width > layoutVenn(prepareSetFamily(sample)).width);
});
