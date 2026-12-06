import Ajv from 'ajv';
import treeSchema from '../../schemas/tree.schema.json' with { type: 'json' };
import themeSchema from '../../schemas/theme.schema.json' with { type: 'json' };
import graphSchema from '../../schemas/graph.schema.json' with { type: 'json' };
import setFamilySchema from '../../schemas/set-family.schema.json' with { type: 'json' };
import tensorSchema from '../../schemas/tensor.schema.json' with { type: 'json' };
import matrixSchema from '../../schemas/matrix.schema.json' with { type: 'json' };
import sequenceSchema from '../../schemas/sequence.schema.json' with { type: 'json' };

const ajv = new Ajv({ allErrors: true, strict: true, strictRequired: false });
const validateThemeSchema = ajv.compile(themeSchema);
const validateGraphSchema = ajv.compile(graphSchema);
const validateTreeSchema = ajv.compile(treeSchema);
const validateSetFamilySchema = ajv.compile(setFamilySchema);
const tensorValidators = {
  tensor: ajv.compile(tensorSchema),
  matrix: ajv.compile(matrixSchema),
  sequence: ajv.compile(sequenceSchema),
};

export const LIMITS = Object.freeze({ bytes: 10 * 1024 * 1024, nodes: 20000, depth: 256 });
export const GRAPH_LIMITS = Object.freeze({ nodes: 1000, edges: 5000 });
export const SET_FAMILY_LIMITS = Object.freeze({ elements: 1000, sets: 64, memberships: 5000 });
export const TENSOR_LIMITS = Object.freeze({ axes: 32, axisSize: 20000, values: 20000 });

export function validateTensor(data, kind = 'tensor') {
  const validate = tensorValidators[kind];
  if (!validate) throw new Error(`Unknown Tensor specialization: ${kind}`);
  if (data?.shape?.length > TENSOR_LIMITS.axes || data?.values?.length > TENSOR_LIMITS.values) {
    throw new Error(`Tensor exceeds the ${TENSOR_LIMITS.axes}-axis or ${TENSOR_LIMITS.values}-value limit.`);
  }
  if (!validate(data)) throw new Error(schemaMessage(validate, `Invalid ${kind} data`));
  if (data.shape.some(size => !Number.isSafeInteger(size) || size > TENSOR_LIMITS.axisSize)) {
    throw new Error(`Tensor axis size must be a safe integer at most ${TENSOR_LIMITS.axisSize}.`);
  }
  let size = data.shape.includes(0) ? 0 : 1;
  if (size) for (const dimension of data.shape) {
    size *= dimension;
    if (size > TENSOR_LIMITS.values) throw new Error(`Tensor exceeds the ${TENSOR_LIMITS.values}-value limit.`);
  }
  if (data.values.length !== size) throw new Error(`Tensor shape requires ${size} values; received ${data.values.length}.`);
  if (data.axes && data.axes.length !== data.shape.length) throw new Error('Tensor axes must match the number of dimensions.');
  data.axes?.forEach((axis, index) => {
    if (axis.labels && axis.labels.length !== data.shape[index]) {
      throw new Error(`Tensor axis ${index} labels must match its size (${data.shape[index]}).`);
    }
  });
  return data;
}

export function validateSetFamily(data) {
  if (data?.elements?.length > SET_FAMILY_LIMITS.elements || data?.sets?.length > SET_FAMILY_LIMITS.sets) {
    throw new Error(`Set Family exceeds the ${SET_FAMILY_LIMITS.elements}-element or ${SET_FAMILY_LIMITS.sets}-set limit.`);
  }
  if (!validateSetFamilySchema(data)) throw new Error(schemaMessage(validateSetFamilySchema, 'Invalid Set Family'));
  if (data.sets.reduce((sum, set) => sum + set.members.length, 0) > SET_FAMILY_LIMITS.memberships) {
    throw new Error(`Set Family exceeds the ${SET_FAMILY_LIMITS.memberships}-membership limit.`);
  }
  return data;
}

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
