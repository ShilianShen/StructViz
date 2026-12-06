import defaults from '../../themes/default.json' with { type: 'json' };
import dark from '../../themes/dark.json' with { type: 'json' };
import { validateTheme } from './validation.js';
import { textColor } from './svg.js';

export function mergeTheme(overrides = {}, colorScheme = 'light') {
  if (!['light', 'dark'].includes(colorScheme)) throw new Error('Color scheme must be light or dark.');
  validateTheme(overrides);
  const mode = colorScheme === 'dark' ? dark : {};
  const background = overrides.background ?? mode.background ?? defaults.background;
  return {
    ...defaults,
    ...mode,
    ...overrides,
    contrastBackground: background === 'transparent' ? (colorScheme === 'dark' ? '#000000' : '#ffffff') : background,
    palette: [...(overrides.palette ?? mode.palette ?? defaults.palette)],
    tree: { ...defaults.tree, ...mode.tree, ...overrides.tree },
    graph: { ...defaults.graph, ...mode.graph, ...overrides.graph },
  };
}

export function applyTheme(theme, element = document.documentElement) {
  for (const key of ['background', 'foreground', 'muted', 'surface', 'border', 'fontFamily', 'fontSize']) {
    element.style.setProperty(`--${key}`, `${theme[key]}${key === 'fontSize' ? 'px' : ''}`);
  }
  const darkBackground = textColor(theme.contrastBackground) === '#ffffff';
  element.style.setProperty('color-scheme', darkBackground ? 'dark' : 'light');
  element.style.setProperty('--error-background', darkBackground ? '#1a1a1a' : '#f2f2f2');
  element.style.setProperty('--error-foreground', darkBackground ? '#ffffff' : '#000000');
}
