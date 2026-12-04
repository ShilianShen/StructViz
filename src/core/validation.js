import Ajv from 'ajv';
import treeSchema from '../../schemas/tree.schema.json' with { type: 'json' };
import themeSchema from '../../schemas/theme.schema.json' with { type: 'json' };
import graphSchema from '../../schemas/graph.schema.json' with { type: 'json' };

const ajv = new Ajv({ allErrors: true, strict: true, strictRequired: false });
const validateNode = ajv.compile({
  ...treeSchema.definitions.node,
  $id: 'https://structviz.dev/schemas/shallow-node',
  // Each node is validated iteratively so deep trees do not exhaust the call stack.
  properties: { ...treeSchema.definitions.node.properties, children: { type: 'array' } },
});
const validateThemeSchema = ajv.compile(themeSchema);
const validateGraphSchema = ajv.compile(graphSchema);

export const LIMITS = Object.freeze({ bytes: 10 * 1024 * 1024, nodes: 20000, depth: 256 });
export const GRAPH_LIMITS = Object.freeze({ nodes: 1000, edges: 5000 });

function schemaMessage(validate, prefix) {
  return `${prefix}: ${validate.errors.slice(0, 4).map(error =>
    `${error.instancePath || '/'} ${error.message}${error.params.additionalProperty ? ` (${error.params.additionalProperty})` : ''}`
  ).join('; ')}`;
}

export function validateTree(root) {
  const ids = new Set();
  const seen = new WeakSet();
  const stack = [{ node: root, depth: 0 }];
  while (stack.length) {
    const { node, depth } = stack.pop();
    if (depth > LIMITS.depth) throw new Error(`Tree exceeds the maximum depth of ${LIMITS.depth}.`);
    if (!validateNode(node)) throw new Error(schemaMessage(validateNode, `Invalid tree node ${JSON.stringify(node?.id ?? '(unknown)')}`));
    if (seen.has(node)) throw new Error('Tree contains a cycle or a shared node object.');
    seen.add(node);
    if (ids.has(node.id)) throw new Error(`Duplicate node ID: ${node.id}`);
    ids.add(node.id);
    if (ids.size > LIMITS.nodes) throw new Error(`Tree exceeds the ${LIMITS.nodes.toLocaleString('en-US')}-node limit.`);
    if (node.children) {
      if (stack.length + node.children.length + ids.size > LIMITS.nodes) throw new Error(`Tree exceeds the ${LIMITS.nodes.toLocaleString('en-US')}-node limit.`);
      for (let i = node.children.length - 1; i >= 0; i--) stack.push({ node: node.children[i], depth: depth + 1 });
    }
  }
  return root;
}

export function validateTheme(theme) {
  if (!validateThemeSchema(theme)) throw new Error(schemaMessage(validateThemeSchema, 'Invalid theme'));
  return theme;
}

export function validateGraph(data) {
  if (data && (data.nodes?.length > GRAPH_LIMITS.nodes || data.edges?.length > GRAPH_LIMITS.edges)) {
    throw new Error(`Graph exceeds the ${GRAPH_LIMITS.nodes}-node or ${GRAPH_LIMITS.edges}-edge limit.`);
  }
  if (!validateGraphSchema(data)) throw new Error(schemaMessage(validateGraphSchema, 'Invalid graph'));
  return data;
}
