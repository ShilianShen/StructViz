import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

export async function readExample(name) {
  const source = await readFile(new URL(`../../examples/${name}.js`, import.meta.url), 'utf8');
  const context = { window: {} };
  runInNewContext(source, context);
  return JSON.parse(JSON.stringify(context.window.STRUCTVIZ_DATA));
}
