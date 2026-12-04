import Ajv from 'ajv';
import treeSchema from '../../schemas/tree.schema.json' with { type: 'json' };
import themeSchema from '../../schemas/theme.schema.json' with { type: 'json' };
import graphSchema from '../../schemas/graph.schema.json' with { type: 'json' };

const ajv = new Ajv({ allErrors: true, strict: true, strictRequired: false });
const validateThemeSchema = ajv.compile(themeSchema);
const validateGraphSchema = ajv.compile(graphSchema);
const validateTreeSchema = ajv.compile(treeSchema);

export const LIMITS = Object.freeze({ bytes: 10 * 1024 * 1024, nodes: 20000, depth: 256 });
export const GRAPH_LIMITS = Object.freeze({ nodes: 1000, edges: 5000 });

function schemaMessage(validate, prefix) {
  return `${prefix}: ${validate.errors.slice(0, 4).map(error =>
    `${error.instancePath || '/'} ${error.message}${error.params.additionalProperty ? ` (${error.params.additionalProperty})` : ''}`
  ).join('; ')}`;
}

export function validateTree(data) {
  if (data?.vertices?.length > LIMITS.nodes) throw new Error(`Tree exceeds the ${LIMITS.nodes.toLocaleString('en-US')}-node limit.`);
  if (data?.edges?.length > LIMITS.nodes - 1) throw new Error('Tree exceeds the maximum edge limit.');
  if (!validateTreeSchema(data)) throw new Error(schemaMessage(validateTreeSchema, 'Invalid tree data'));
  return data;
}

export function validateTheme(theme) {
  if (!validateThemeSchema(theme)) throw new Error(schemaMessage(validateThemeSchema, 'Invalid theme'));
  return theme;
}

export function validateGraph(data, limits = GRAPH_LIMITS) {
  if (data && (data.vertices?.length > limits.nodes || data.edges?.length > limits.edges)) {
    throw new Error(`Graph exceeds the ${limits.nodes}-node or ${limits.edges}-edge limit.`);
  }
  if (!validateGraphSchema(data)) throw new Error(schemaMessage(validateGraphSchema, 'Invalid graph'));
  return data;
}
