import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { prepareTree } from '../src/core/tree.js';
import { layoutIcicle } from '../src/renderers/icicle.js';
import { textColor } from '../src/core/svg.js';
import { mergeTheme } from '../src/core/theme.js';

const repo = fileURLToPath(new URL('../', import.meta.url));
const paths = [...new Set(execFileSync('git', ['ls-files', '-z'], {
  cwd: repo, encoding: 'utf8',
}).split('\0').filter(Boolean))];
if (!paths.length) throw new Error('The repository has no tracked files.');

const data = { id: '.', label: 'StructViz', attributes: { kind: 'directory' }, children: [] };
const directories = new Map([['', data]]);
for (const path of paths) {
  const parts = path.split('/');
  let parent = data;
  for (let index = 0; index < parts.length; index++) {
    const id = parts.slice(0, index + 1).join('/');
    const directory = index < parts.length - 1;
    let node = directory ? directories.get(id) : undefined;
    if (!node) {
      node = { id, label: parts[index], attributes: { kind: directory ? 'directory' : 'file' } };
      if (directory) {
        node.children = [];
        directories.set(id, node);
      }
      parent.children.push(node);
    }
    parent = node;
  }
}
for (const directory of directories.values()) {
  directory.children.sort((a, b) => {
    const byKind = Number(!a.children) - Number(!b.children);
    return byKind || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0);
  });
}

const structure = { directed: true, root: data.id, vertices: [], edges: [] };
const stack = [{ node: data, parent: null }];
while (stack.length) {
  const { node, parent } = stack.pop();
  const { children = [], ...vertex } = node;
  structure.vertices.push(vertex);
  if (parent !== null) structure.edges.push({ source: parent, target: node.id });
  for (let index = children.length - 1; index >= 0; index--) stack.push({ node: children[index], parent: node.id });
}
const tree = prepareTree(structure);
const width = 1200;
const padding = 12;
const rowHeight = 42;
const plotHeight = tree.depth * rowHeight + 190;
const height = plotHeight + padding * 2;
const boxes = layoutIcicle(tree.root, { width: width - padding * 2, rowHeight, sizing: 'leaves' });
const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
})[character]);
const number = value => Number(value.toFixed(3));

function renderSVG(colorScheme) {
  const theme = mergeTheme({ fontFamily: 'monospace', fontSize: 12 }, colorScheme);
  const elements = [];
  for (const box of boxes) {
    const directory = box.node.children.length > 0;
    const gap = Math.min(theme.gap, box.width / 4);
    const x = number(padding + box.x + gap / 2);
    const y = number(padding + box.y + theme.gap / 2);
    const cellWidth = number(box.width - gap);
    // Leaf columns extend to the bottom so filenames remain readable when rotated.
    const cellHeight = number((directory ? rowHeight : plotHeight - box.y) - theme.gap);
    const fill = theme.palette[box.node.branch % theme.palette.length];
    const label = directory ? `${box.node.label}/` : box.node.label;
    const labelSpace = directory ? cellWidth - 16 : cellHeight - 20;
    const characters = Math.max(1, Math.floor(labelSpace / (theme.fontSize * 0.62)));
    const visibleLabel = label.length > characters ? `${label.slice(0, characters - 1)}…` : label;
    const text = directory
      ? `<text x="${number(x + 8)}" y="${number(y + cellHeight / 2)}" dominant-baseline="middle">${escape(visibleLabel)}</text>`
      : `<text transform="translate(${number(x + cellWidth / 2)} ${number(y + 10)}) rotate(90)" dominant-baseline="middle">${escape(visibleLabel)}</text>`;
    elements.push([
      `<g fill="${textColor(fill)}">`,
      `<title>${escape(box.node.id)}: ${box.node.leaves} tracked ${box.node.leaves === 1 ? 'file' : 'files'}</title>`,
      `<rect x="${x}" y="${y}" width="${cellWidth}" height="${cellHeight}" rx="${theme.borderRadius}" fill="${fill}"/>`,
      text,
      '</g>',
    ].join('\n'));
  }

  return [
    '<svg xmlns="http://www.w3.org/2000/svg"',
    `  width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"`,
    `  role="img" aria-labelledby="title description" font-family="${theme.fontFamily}" font-size="${theme.fontSize}">`,
    '<title id="title">StructViz repository icicle</title>',
    `<desc id="description">${paths.length} Git-tracked files. Directory widths count descendant files; each file has equal width. File labels run from top to bottom.</desc>`,
    `<rect width="${width}" height="${height}" fill="${theme.background}"/>`,
    ...elements,
    '</svg>\n',
  ].join('\n');
}

await mkdir(new URL('../docs/assets/', import.meta.url), { recursive: true });
await writeFile(new URL('../examples/repository-tree.json', import.meta.url), `${JSON.stringify(structure, null, 2)}\n`);
await writeFile(new URL('../docs/assets/repository-icicle.svg', import.meta.url), renderSVG('light'));
await writeFile(new URL('../docs/assets/repository-icicle-dark.svg', import.meta.url), renderSVG('dark'));
console.log(`Generated repository Tree JSON and light/dark README icicles from ${paths.length} Git-tracked files.`);
