import test from 'node:test';
import assert from 'node:assert/strict';
import { readDataFile, readDataURL } from '../src/core/script-data.js';
import { LIMITS } from '../src/core/validation.js';

test('dropped data accepts only JS files and rejects oversized or cancelled scripts before execution', async () => {
  await assert.rejects(readDataFile(new File(['{"vertices":[],"edges":[]}'], 'data.json')), /Only .js data files/);
  await assert.rejects(readDataFile(), /Choose/);
  await assert.rejects(readDataFile(new File(['window.STRUCTVIZ_DATA = {};'], 'data.txt')), /Only .js data files/);
  await assert.rejects(readDataFile({ name: 'data.js', size: LIMITS.bytes + 1 }), /10 MiB/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(readDataFile(new File(['window.STRUCTVIZ_DATA = {};'], 'data.JS'), { signal: controller.signal }), /cancelled/);
});

test('plain JSON data URLs retain fetch validation and credential handling', async t => {
  let request;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    request = { url: url.href, ...options };
    return new Response('{"id":"json-data"}');
  });
  assert.deepEqual(await readDataURL('./tree.json?version=1', 'https://example.org/views/'), { id: 'json-data' });
  assert.equal(request.url, 'https://example.org/views/tree.json?version=1');
  assert.equal(request.credentials, 'omit');
  assert.equal(request.referrerPolicy, 'no-referrer');
  await assert.rejects(readDataURL('./tree.json', 'file:///views/rooted-tree-tree.html'), /HTTP\(S\)/);
});

test('data script URLs reject unsupported schemes, embedded credentials, and pre-cancelled requests', async () => {
  for (const url of ['ftp://example.org/tree.js', 'https://user:password@example.org/tree.js']) {
    await assert.rejects(readDataURL(url, 'file:///views/rooted-tree-tree.html'), /without credentials/);
  }
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(readDataURL('tree.js?version=1', 'file:///views/rooted-tree-tree.html', { signal: controller.signal }), /cancelled/);
});
