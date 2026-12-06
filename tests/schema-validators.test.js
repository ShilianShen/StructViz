import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { validators } from '../src/core/schema-validators.js';
import { precompiledSchemasPlugin } from '../scripts/precompile-schemas.mjs';
import { readExample } from './helpers/examples.js';

test('browser validators preserve schema results and errors without the Ajv compiler', async () => {
  const result = await build({
    entryPoints: [fileURLToPath(new URL('../src/core/schema-validators.js', import.meta.url))],
    bundle: true, write: false, format: 'iife', globalName: 'compiled',
    metafile: true, plugins: [precompiledSchemasPlugin()],
  });
  assert.ok(!Object.keys(result.metafile.inputs).some(path => /ajv\/dist\/(compile|core)/.test(path)),
    'Browser bundles must contain validation functions rather than the runtime compiler');
  const context = {};
  runInNewContext(result.outputFiles[0].text, context);
  const compiled = context.compiled.validators;
  const samples = {
    theme: [{}, { background: 'transparent' }, { foreground: 'transparent' }, { palette: ['#abc'] }, { palette: [] }, { fontSize: '13' }, { tree: { unknown: true } }],
    graph: [await readExample('graph'), { vertices: [], edges: [] },
      { vertices: [{ id: 'x' }], edges: [{ source: 'x', target: 1 }] }],
    tree: [await readExample('rooted-tree'), { vertices: [], edges: [] },
      { vertices: [{ id: 'x', weight: Infinity }], edges: [] }],
    setFamily: [await readExample('set-family'), { elements: [], sets: [] },
      { elements: [{ id: 'x' }], sets: [{ id: 'a', members: ['x', 'x'] }] }],
    tensor: [await readExample('tensor'), { shape: [], values: [1] }, { shape: [1], values: [NaN] }],
    matrix: [await readExample('matrix'), { shape: [1, 1, 1], values: [1] }],
    sequence: [await readExample('sequence'), { shape: [], values: [1] }],
  };
  for (const [name, validate] of Object.entries(validators)) {
    for (const data of [...samples[name], null, [], {}, { unknown: true }]) {
      assert.equal(compiled[name](data), validate(data), `${name}: validation result`);
      // Normalize cross-realm arrays and objects before comparing error details.
      assert.deepEqual(JSON.parse(JSON.stringify(compiled[name].errors)), validate.errors,
        `${name}: error paths, messages, and parameters`);
    }
  }
});
