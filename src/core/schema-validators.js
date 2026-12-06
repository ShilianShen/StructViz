import Ajv from 'ajv';
import tree from '../../schemas/tree.schema.json' with { type: 'json' };
import theme from '../../schemas/theme.schema.json' with { type: 'json' };
import graph from '../../schemas/graph.schema.json' with { type: 'json' };
import setFamily from '../../schemas/set-family.schema.json' with { type: 'json' };
import tensor from '../../schemas/tensor.schema.json' with { type: 'json' };
import matrix from '../../schemas/matrix.schema.json' with { type: 'json' };
import sequence from '../../schemas/sequence.schema.json' with { type: 'json' };

// Node tools compile from the canonical schemas. Browser builds replace this
// module with standalone validation functions, without shipping the compiler.
export const ajv = new Ajv({ allErrors: true, strict: true, strictRequired: false,
  code: { source: true, esm: true } });
export const validators = Object.fromEntries(
  Object.entries({ theme, graph, tree, setFamily, tensor, matrix, sequence })
    .map(([name, schema]) => [name, ajv.compile(schema)]),
);
