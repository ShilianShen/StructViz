import { parseJSON } from './load.js';

export const DEFAULT_CONFIG = Object.freeze({
  direction: 'down',
  sizing: 'weight',
  colorScheme: 'system',
  dataUrl: null,
  themeUrl: null,
});

export function parseConfig(text) {
  return validateConfig(parseJSON(text, 'Renderer config'));
}

export function validateConfig(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Renderer config must be a JSON object.');
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(DEFAULT_CONFIG, key)) throw new Error(`Unknown renderer setting: ${key}`);
  }
  const config = { ...DEFAULT_CONFIG, ...value };
  if (!['down', 'right'].includes(config.direction)) throw new Error('direction must be down or right.');
  if (!['weight', 'leaves'].includes(config.sizing)) throw new Error('sizing must be weight or leaves.');
  if (!['system', 'light', 'dark'].includes(config.colorScheme)) throw new Error('colorScheme must be system, light, or dark.');
  for (const key of ['dataUrl', 'themeUrl']) {
    if (config[key] !== null && (typeof config[key] !== 'string' || !config[key].trim())) {
      throw new Error(`${key} must be null or a nonempty URL string.`);
    }
  }
  return config;
}
