import { build, transform } from 'esbuild';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const outputs = new Map();
const styles = (await transform(await readFile('src/styles.css', 'utf8'), { loader: 'css', minify: true })).code;
const shell = await readFile('src/shell.html', 'utf8');
const notices = [
  await readFile('LICENSE', 'utf8'),
  ...await Promise.all(['ajv/LICENSE', 'fast-deep-equal/LICENSE', 'fast-uri/LICENSE', 'json-schema-traverse/LICENSE', 'require-from-string/license'].map(async file =>
    `\n--- ${file} ---\n${await readFile(`node_modules/${file}`, 'utf8')}`)),
].join('\n');
const licenseComment = `\n<!--\n${notices.replace(/--/g, '- -')}\n-->\n`;
const renderers = {
  icicle: { title: 'Icicle plot', example: 'rooted-tree', file: 'rooted-tree-icicle.html' },
  tree: { title: 'Tree diagram', example: 'rooted-tree', file: 'rooted-tree-tree.html' },
  digraph: { title: 'Directed force graph', example: 'digraph', file: 'digraph-force-directed.html' },
  graph: { title: 'Undirected force graph', example: 'graph', file: 'graph-force-directed.html' },
  dag: { title: 'Layered DAG', example: 'dag', file: 'dag-layered.html' },
  venn: { title: 'Venn diagram', example: 'set-family', file: 'set-family-venn.html' },
};
for (const [name, { example, file }] of Object.entries(renderers)) {
  const sample = await readFile(`examples/${example === 'rooted-tree' ? 'tree' : example}.json`, 'utf8');
  const result = await build({
    stdin: {
      contents: `import { boot } from './src/core/app.js';\nboot(${JSON.stringify(name)});`,
      resolveDir: root,
      sourcefile: `${name}-entry.js`,
    },
    bundle: true,
    write: false, format: 'iife', target: 'es2022', minify: true,
    legalComments: 'inline', charset: 'ascii',
  });
  const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const html = shell.replace('__DATA_URL__', () => `examples/${example}.js`)
    .replace('/*__STYLES__*/', () => styles).replace('/*__SCRIPT__*/', () => script) + licenseComment;
  outputs.set(file, html);
  outputs.set(`examples/${example}.js`, `window.STRUCTVIZ_DATA = ${JSON.stringify(JSON.parse(sample), null, 2)};\n`);
}
const embedded = await build({
  entryPoints: ['src/embed.js'], bundle: true, write: false,
  format: 'iife', target: 'es2022', minify: true,
  loader: { '.css': 'text' }, legalComments: 'inline', charset: 'ascii',
});
outputs.set('structviz.js', `${embedded.outputFiles[0].text}\n/*\n${notices.replace(/\*\//g, '* /')}\n*/\n`);
const gallery = await build({
  entryPoints: ['src/gallery.js'], bundle: true, write: false,
  format: 'iife', target: 'es2022', minify: true,
});
const galleryTemplate = await readFile('src/index.html', 'utf8');
function renderGallery(assetBase) {
  const previews = Object.entries(renderers).map(([name, { title, example }]) => `
      <article id="${name}">
        <h2>${title}</h2>
        <structviz-${name} class="preview" data-source="${assetBase}examples/${example}.js" aria-label="${title}"></structviz-${name}>
      </article>`).join('\n');
  return galleryTemplate.replace('__ASSET_BASE__', () => assetBase)
    .replace('/*__STYLES__*/', () => styles).replace('<!--__RENDERERS__-->', () => previews)
    .replace('/*__SCRIPT__*/', () => gallery.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')) + licenseComment;
}
outputs.set('index.html', renderGallery(''));
const rootGallery = renderGallery('dist/');

// Compile everything before replacing the generated distribution and stale files.
await rm('dist', { recursive: true, force: true });
await mkdir('dist');
await mkdir('dist/examples');
for (const [name, contents] of outputs) {
  await writeFile(`dist/${name}`, contents);
  console.log(`Built dist/${name} (${(Buffer.byteLength(contents) / 1024).toFixed(1)} KiB)`);
}
await writeFile('index.html', rootGallery);
console.log(`Built index.html (${(Buffer.byteLength(rootGallery) / 1024).toFixed(1)} KiB)`);
