import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const isolated = await mkdtemp(path.join(tmpdir(), 'structviz-browser-'));
for (const kind of ['icicle', 'tree']) await cp(path.join(root, `dist/${kind}.html`), path.join(isolated, `${kind}.html`));
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const file = path.resolve(root, 'dist', `.${decodeURIComponent(pathname)}`);
  if (!file.startsWith(path.join(root, 'dist') + path.sep)) { response.writeHead(403).end(); return; }
  if (pathname === '/slow.json') {
    setTimeout(() => { response.setHeader('Content-Type', 'application/json'); response.end('{"id":"late"}'); }, 500);
    return;
  }
  try {
    const bytes = await readFile(file);
    response.setHeader('Content-Type', file.endsWith('.html') ? 'text/html' : 'application/json');
    response.end(bytes);
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /<svg>|<rect>|<path>|<circle>/.test(message.text())) errors.push(message.text());
  });
  const fileRequests = [];
  page.on('request', request => { if (/^https?:/.test(request.url())) fileRequests.push(request.url()); });
  async function paste(value, target = 'data') {
    await page.locator('#paste-open').click();
    await page.locator('#import-target').selectOption(target);
    await page.locator('#json-text').fill(JSON.stringify(value));
    await page.locator('#paste-load').click();
  }
  const minimal = JSON.parse(await readFile(path.join(root, 'examples/minimal-tree.json'), 'utf8'));
  for (const kind of ['icicle', 'tree']) {
    await context.setOffline(true);
    await page.goto(pathToFileURL(path.join(isolated, `${kind}.html`)).href);
    await page.waitForSelector('svg [data-node="structviz"]');
    assert.equal(await page.locator('svg [data-node]').count(), 13);
    await page.locator('#data-file').setInputFiles(path.join(root, 'examples/minimal-tree.json'));
    await page.waitForSelector('svg [data-node="root"]');
    assert.equal(await page.locator('svg [data-node]').count(), 6);
    await page.locator('[data-node="A"]').click();
    assert.equal(await page.locator('#detail-id').textContent(), 'A');
    await page.locator('#focus-node').click();
    assert.equal(await page.locator('svg [data-node]').count(), 3);
    await page.locator('#reset-focus').click();
    await page.locator('[data-node="root"]').focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#detail-id').textContent(), 'A');
    await paste({ id: '<script>alert(1)</script>', label: '<img src=x onerror=alert(1)>' });
    assert.equal(await page.locator('#detail-label').textContent(), '<img src=x onerror=alert(1)>');
    assert.equal(await page.locator('#viewport img, #detail-label img').count(), 0);
    await paste(minimal);
    await paste({ id: 'bad', children: [{ id: 'bad' }] });
    assert.match(await page.locator('#import-error').textContent(), /Duplicate/);
    assert.equal(await page.locator('svg [data-node]').count(), 6);
    await page.locator('#paste-close').click();
    await page.locator('#theme-file').setInputFiles(path.join(root, 'themes/dark.json'));
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--background') === '#161e22');
    assert.equal(await page.locator('svg>rect').getAttribute('fill'), '#161e22');
    for (const format of ['svg', 'png']) {
      const downloadPromise = page.waitForEvent('download');
      await page.locator(`#export-${format}`).click();
      const download = await downloadPromise;
      assert.equal(await download.failure(), null);
      const bytes = await readFile(await download.path());
      if (format === 'svg') assert.match(bytes.toString(), /xmlns="http:\/\/www.w3.org\/2000\/svg"/);
      else assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
    }
    await page.locator('#reset-theme').click();
    // Drop uses the same local loading path, independently of file naming conventions.
    await page.evaluate(json => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([json], 'dropped.json', { type: 'application/json' }));
      document.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, '{"id":"dropped"}');
    await page.waitForSelector('svg [data-node="dropped"]');
    assert.equal(fileRequests.length, 0, 'Standalone renderer must make no HTTP requests');
  }
  await context.setOffline(false);
  await page.goto(`${base}/icicle.html?data=examples/minimal-tree.json&theme=themes/dark.json&embed=true`);
  await page.waitForSelector('[data-node="root"]');
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--background') === '#161e22');
  assert.equal(await page.locator('.topbar').isVisible(), false);
  assert.equal(await page.locator('#error').isVisible(), false);
  await page.goto(`${base}/tree.html?data=missing.json&theme=themes/dark.json&embed=true`);
  await page.waitForSelector('#error:not([hidden])');
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--background') === '#161e22');
  assert.match(await page.locator('#error').textContent(), /HTTP 404/);
  await page.goto(`${base}/icicle.html?embed=invalid`);
  await page.waitForSelector('#error:not([hidden])');
  assert.match(await page.locator('#error').textContent(), /embed must/);
  await page.goto(`${base}/icicle.html?data=slow.json`);
  await page.waitForSelector('[data-node="structviz"]');
  await page.locator('#data-file').setInputFiles(path.join(root, 'examples/minimal-tree.json'));
  await page.waitForSelector('[data-node="root"]');
  await page.waitForTimeout(650);
  assert.equal(await page.locator('[data-node="late"]').count(), 0, 'Stale requests must not replace a newer file');
  // Exercise a broad tree through validation, layout, SVG DOM creation, and search.
  await paste({ id: 'large', children: Array.from({ length: 4999 }, (_, index) => ({ id: `node-${index}` })) });
  assert.equal(await page.locator('svg [data-node]').count(), 5000);
  await page.locator('#search').fill('node-4998');
  await page.locator('#search-form').evaluate(form => form.requestSubmit());
  assert.equal(await page.locator('#detail-id').textContent(), 'node-4998');
  await page.goto(`${base}/tree.html`);
  await page.waitForSelector('[data-node="structviz"]');
  await paste({ id: 'wide', children: Array.from({ length: 4999 }, (_, index) => ({ id: `wide-${index}` })) });
  assert.equal(await page.locator('svg [data-node]').count(), 5000);
  await page.locator('#fit').click();
  const beforeZoomOut = Number(await page.locator('svg').getAttribute('width'));
  await page.locator('#zoom-out').click();
  assert.ok(Number(await page.locator('svg').getAttribute('width')) <= beforeZoomOut, 'Zoom out must not zoom in after fitting a wide tree');
  await page.goto(`${base}/icicle.html`);
  await page.waitForSelector('[data-node="structviz"]');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.waitForTimeout(150);
  if (process.env.STRUCTVIZ_SCREENSHOT_DIR) {
    await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, 'structviz-icicle.png'), fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Mobile shell must not overflow');
  if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, 'structviz-mobile.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/tree.html`);
  await page.waitForSelector('[data-node="structviz"]');
  await page.waitForTimeout(150);
  await page.locator('#fit').click();
  if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, 'structviz-tree.png'), fullPage: true });
  await page.goto(`${base}/index.html`);
  assert.equal(await page.locator('.renderer-card').count(), 2);
  if (process.env.STRUCTVIZ_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.STRUCTVIZ_SCREENSHOT_DIR, 'structviz-index.png'), fullPage: true });
  assert.deepEqual(errors, [], 'No uncaught browser errors');
  console.log('Browser checks passed: offline files, both renderers, import, validation, theme, focus, keyboard, export, URL/embed, races, 5,000 nodes, mobile, navigation.');
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await rm(isolated, { recursive: true, force: true });
}
