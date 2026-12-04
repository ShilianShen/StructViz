import { build, transform } from 'esbuild';
import { mkdir, readFile, writeFile, cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
await mkdir('dist', { recursive: true });
const styles = (await transform(await readFile('src/styles.css', 'utf8'), { loader: 'css', minify: true })).code;
const shell = await readFile('src/shell.html', 'utf8');
const notices = [
  await readFile('LICENSE', 'utf8'),
  ...await Promise.all(['ajv/LICENSE', 'fast-deep-equal/LICENSE', 'fast-uri/LICENSE', 'json-schema-traverse/LICENSE', 'require-from-string/license'].map(async file =>
    `\n--- ${file} ---\n${await readFile(`node_modules/${file}`, 'utf8')}`)),
].join('\n');
const licenseComment = `\n<!--\n${notices.replace(/--/g, '- -')}\n-->\n`;
for (const name of ['icicle', 'tree']) {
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
  const html = shell.replace('/*__STYLES__*/', () => styles).replace('/*__SCRIPT__*/', () => script) + licenseComment;
  await writeFile(`dist/${name}.html`, html);
  console.log(`Built dist/${name}.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB)`);
}
const embedded = await build({
  entryPoints: ['src/embed.js'], bundle: true, write: false,
  format: 'iife', target: 'es2022', minify: true,
  loader: { '.css': 'text' }, legalComments: 'inline', charset: 'ascii',
});
await writeFile('dist/structviz.js', `${embedded.outputFiles[0].text}\n/*\n${notices.replace(/\*\//g, '* /')}\n*/\n`);
console.log('Built dist/structviz.js (embedded components).');
const landing = (await readFile('src/index.html', 'utf8'))
  .replace('/*__STYLES__*/', () => styles);
await writeFile('dist/index.html', landing + licenseComment);
for (const folder of ['schemas', 'themes', 'examples']) await cp(folder, `dist/${folder}`, { recursive: true });
await cp('LICENSE', 'dist/LICENSE');
await writeFile('dist/THIRD_PARTY_NOTICES.txt', notices);
console.log('Built navigation, examples, schemas, themes, and license notices.');
