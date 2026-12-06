import test from 'node:test';
import assert from 'node:assert/strict';
import { textColor } from '../src/core/svg.js';

test('labels choose the higher-contrast black or white for the actual surface', () => {
  for (const color of ['#fff', '#ffffff', '#ff0', '#0f0', '#f00', '#777777']) assert.equal(textColor(color), '#000000');
  for (const color of ['#000', '#000000', '#00f', '#666666']) assert.equal(textColor(color), '#ffffff');
  assert.equal(textColor('#abc'), textColor('#aabbcc'));
  assert.equal(textColor('transparent'), '#000000');
});

test('Venn label contrast uses painted opacity and set order, including intersections', () => {
  const whiteSet = { color: '#fff', opacity: 0.1 };
  assert.equal(textColor('#5a5a5a'), '#ffffff');
  assert.equal(textColor('#5a5a5a', [whiteSet]), '#ffffff');
  assert.equal(textColor('#5a5a5a', [whiteSet, whiteSet]), '#000000');
  assert.equal(textColor('#fff', [{ color: '#000', opacity: 0 }]), '#000000');
  assert.equal(textColor('#fff', [{ color: '#000', opacity: 1 }]), '#ffffff');
  const white = { color: '#fff', opacity: 0.5 };
  const black = { color: '#000', opacity: 0.5 };
  assert.equal(textColor('#000', [white, black]), '#ffffff');
  assert.equal(textColor('#000', [black, white]), '#000000');
  assert.equal(textColor('transparent', [black, white]), textColor('#fff', [black, white]));
});
