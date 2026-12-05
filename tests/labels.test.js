import test from 'node:test';
import assert from 'node:assert/strict';
import { fitLabel, circleLabelWidths } from '../src/core/labels.js';

const measure = text => [...text].reduce((width, character) => width + (character === 'i' ? 2 : character === '…' ? 4 : 10), 0);
const position = (x, y, label) => ({ x, y, node: { label } });

test('label fitting respects measured glyph widths and includes the ellipsis in its budget', () => {
  assert.equal(fitLabel('iiiiiiiiii', 20, measure), 'iiiiiiiiii');
  assert.equal(fitLabel('WWW', 20, measure), 'W…');
  assert.equal(fitLabel('WWW', 3, measure), '');
  assert.equal(fitLabel('WWW', 4, measure), '…');
  assert.equal(fitLabel('WWW', 0, measure), '');
});

test('label fitting never splits a combining sequence or joined emoji', () => {
  const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const width = text => [...segments.segment(text)].reduce((sum, part) => sum + (part.segment === '…' ? 4 : 10), 0);
  for (const prefix of ['e\u0301', '👩‍🔬', '中文']) {
    const result = fitLabel(`${prefix}abcdef`, width(prefix) + 4, width);
    assert.equal(result, `${prefix}…`);
  }
});

test('isolated labels can use the viewport and short neighbors leave useful space', () => {
  const long = position(0, 0, 'W'.repeat(30));
  const short = position(180, 0, 'ii');
  const options = { maxWidth: 800, fontSize: 13, measure };
  assert.equal(circleLabelWidths([long], options).get(long), 800);
  const widths = circleLabelWidths([short, long], options);
  assert.ok(widths.get(long) >= measure(long.node.label));
  assert.ok(measure(long.node.label) / 2 + measure(short.node.label) / 2 + 8 <= 180);
});

test('crowded label rows divide space without intersecting and separate rows stay unconstrained', () => {
  const left = position(0, 0, 'W'.repeat(30));
  const right = position(180, 0, 'W'.repeat(30));
  const options = { maxWidth: 800, fontSize: 13, measure };
  const widths = circleLabelWidths([left, right], options);
  assert.ok(widths.get(left) / 2 + widths.get(right) / 2 + 8 <= 180);
  right.y = 100;
  assert.equal(circleLabelWidths([left, right], options).get(left), 800);
});

test('node shapes constrain labels even when the obstructing node has no label', () => {
  const label = position(0, 0, 'W'.repeat(30));
  const obstacle = position(50, 29, 'hidden');
  const widths = circleLabelWidths([label, obstacle], {
    maxWidth: 800, fontSize: 13, measure, labels: [label],
  });
  assert.ok(widths.get(label) / 2 <= obstacle.x - 14);
  assert.equal(widths.has(obstacle), false);
});
