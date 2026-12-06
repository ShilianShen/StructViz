import standaloneCode from 'ajv/dist/standalone/index.js';
import { ajv, validators } from '../src/core/schema-validators.js';

export function standaloneValidators() {
  const schemas = Object.fromEntries(Object.entries(validators)
    .map(([name, validate]) => [name, validate.schema.$id]));
  return `${standaloneCode(ajv, schemas)}\nexport const validators = { ${Object.keys(schemas).join(', ')} };\n`;
}

export function precompiledSchemasPlugin() {
  const contents = standaloneValidators();
  return {
    name: 'precompiled-schemas',
    setup(build) {
      build.onLoad({ filter: /[/\\]core[/\\]schema-validators\.js$/ }, () => ({ contents, loader: 'js' }));
    },
  };
}
