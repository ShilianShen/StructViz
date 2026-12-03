import defaults from '../../themes/default.json' with { type: 'json' };
import { validateTheme } from './validation.js';

export function mergeTheme(overrides = {}) {
  validateTheme(overrides);
  return {
    ...defaults,
    ...overrides,
    palette: [...(overrides.palette ?? defaults.palette)],
    tree: { ...defaults.tree, ...overrides.tree },
  };
}

export function applyTheme(theme, element = document.documentElement) {
  for (const key of ['background', 'foreground', 'muted', 'surface', 'border', 'fontFamily', 'fontSize']) {
    element.style.setProperty(`--${key}`, `${theme[key]}${key === 'fontSize' ? 'px' : ''}`);
  }
}
