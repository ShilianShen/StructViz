import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import tensorSchema from '../schemas/tensor.schema.json' with { type: 'json' };
import matrixSchema from '../schemas/matrix.schema.json' with { type: 'json' };
import sequenceSchema from '../schemas/sequence.schema.json' with { type: 'json' };
import { prepareTensor } from '../src/core/tensor.js';
import { TENSOR_LIMITS } from '../src/core/validation.js';
import { layoutHeatmap, heatmapBin } from '../src/renderers/heatmap.js';
import { readExample } from './helpers/examples.js';

test('Sequence specializes Matrix, which specializes Tensor, without converting data', async () => {
  const ajv = new Ajv({ strict: true });
  const tensor = ajv.compile(tensorSchema);
  const matrix = ajv.compile(matrixSchema);
  const sequence = ajv.compile(sequenceSchema);
  for (const name of ['tensor', 'matrix', 'sequence']) {
    const data = await readExample(name);
    const original = structuredClone(data);
    assert.equal(tensor(data), true);
    assert.equal(matrix(data), true);
    assert.equal(sequence(data), name === 'sequence');
    assert.equal(prepareTensor(data, name).data, data);
    assert.deepEqual(data, original);
  }
  const scalar = { shape: [], values: [42] };
  assert.equal(matrix(scalar), true);
  assert.equal(sequence(scalar), false);
  const cube = { shape: [2, 2, 2], values: Array.from({ length: 8 }, (_, index) => index) };
  assert.equal(tensor(cube), true);
  assert.equal(matrix(cube), false);
  assert.equal(prepareTensor(cube).rank, 3);
  assert.throws(() => prepareTensor(cube, 'matrix'), /Invalid matrix/);
  assert.throws(() => layoutHeatmap(prepareTensor(cube)), /at most 2 axes/);
});

test('Tensor checks shapes, finite numbers, axis labels, and limits', () => {
  for (const data of [null, {}, { shape: [-1], values: [] }, { shape: [1.5], values: [] },
    { shape: [1], values: [null] }, { shape: [1], values: [NaN] }, { shape: [1], values: [Infinity] },
    { shape: [1], values: ['1'] }, { shape: [1], values: [[1]] }, { shape: [1], values: [1], color: 'red' },
    { shape: [1], values: [1], axes: [{ color: 'red' }] }]) {
    assert.throws(() => prepareTensor(data), /Invalid tensor/);
  }
  assert.throws(() => prepareTensor({ shape: [], values: [] }), /requires 1 values/);
  assert.throws(() => prepareTensor({ shape: [2, 3], values: [1, 2] }), /requires 6 values/);
  assert.throws(() => prepareTensor({ shape: [1], values: [0], axes: [] }), /number of dimensions/);
  assert.throws(() => prepareTensor({ shape: [1], values: [0], axes: [{ labels: [] }] }), /labels must match/);
  assert.throws(() => prepareTensor({ shape: [TENSOR_LIMITS.axisSize + 1, 0], values: [] }), /axis size/);
  assert.throws(() => prepareTensor({ shape: [200, 200], values: [] }), /value limit/);
  assert.throws(() => prepareTensor({ shape: Array(TENSOR_LIMITS.axes + 1).fill(1), values: [0] }), /axis/);
  assert.throws(() => prepareTensor({ shape: [1], values: Array(TENSOR_LIMITS.values + 1).fill(0) }), /value limit/);
  assert.throws(() => prepareTensor({ shape: [1], values: [0] }, 'unknown'), /Unknown Tensor/);
  assert.equal(prepareTensor({ shape: Array(32).fill(1), values: [0] }).rank, 32);
  assert.equal(prepareTensor({ shape: [20000], values: Array(20000).fill(0) }).axes[0].labels.length, 20000);
});

test('Heatmap handles scalars, empty dimensions, sequences, and row-major transposition', () => {
  const scalar = prepareTensor({ shape: [], values: [42] });
  assert.deepEqual(layoutHeatmap(scalar).cells[0].coordinates, []);
  assert.equal(layoutHeatmap(scalar).cells[0].value, 42);
  for (const shape of [[0], [0, 3], [3, 0]]) {
    const tensor = prepareTensor({ shape, values: [] }, 'matrix');
    assert.equal(tensor.min, null);
    assert.deepEqual(layoutHeatmap(tensor).cells, []);
  }
  const tensor = prepareTensor({ shape: [2, 3], values: [-3, -2, -1, 0, 1, 2] });
  const before = structuredClone(tensor.data);
  const down = layoutHeatmap(tensor);
  const right = layoutHeatmap(tensor, { direction: 'right' });
  assert.deepEqual(down.cells.map(cell => cell.coordinates), [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]]);
  assert.deepEqual([down.rows, down.columns, right.rows, right.columns], [2, 3, 3, 2]);
  assert.deepEqual(right.cells.map(cell => cell.value), tensor.data.values);
  assert.deepEqual(down.cells.map(cell => [cell.x / cell.width, cell.y / cell.height]),
    right.cells.map(cell => [cell.y / cell.height, cell.x / cell.width]));
  assert.deepEqual(tensor.data, before);
  const sequence = prepareTensor({ shape: [3], values: [7, 8, 9] }, 'sequence');
  assert.deepEqual(layoutHeatmap(sequence).cells.map(cell => cell.coordinates), [[0], [1], [2]]);
  assert.deepEqual([layoutHeatmap(sequence).rows, layoutHeatmap(sequence).columns], [1, 3]);
  assert.deepEqual([layoutHeatmap(sequence, { direction: 'right' }).rows, layoutHeatmap(sequence, { direction: 'right' }).columns], [3, 1]);
});

test('Discrete heatmap bins cover endpoints, constants, negatives, and extreme finite values', () => {
  assert.deepEqual([-10, -5, 0, 5, 10].map(value => heatmapBin(value, -10, 10, 5)), [0, 1, 2, 3, 4]);
  assert.equal(heatmapBin(3, 3, 3, 7), 3);
  assert.equal(heatmapBin(1, 0, 1, 1), 0);
  assert.equal(heatmapBin(-Number.MAX_VALUE, -Number.MAX_VALUE, Number.MAX_VALUE, 7), 0);
  assert.equal(heatmapBin(0, -Number.MAX_VALUE, Number.MAX_VALUE, 7), 3);
  assert.equal(heatmapBin(Number.MAX_VALUE, -Number.MAX_VALUE, Number.MAX_VALUE, 7), 6);
  assert.equal(heatmapBin(Number.MIN_VALUE, 0, Number.MIN_VALUE, 7), 6);
});
