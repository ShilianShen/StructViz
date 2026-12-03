import sample from '../../examples/tree.json' with { type: 'json' };
import { parseJSON, readFile, readURL } from './load.js';
import { DEFAULT_CONFIG, parseConfig } from './config.js';
import { prepareTree } from './tree.js';
import { mergeTheme, applyTheme } from './theme.js';
import { svgElement, addNode } from './svg.js';
import { orientPoint, orientRectangle, treeLinkPath } from './direction.js';
import { layoutIcicle } from '../renderers/icicle/layout.js';
import { layoutTree } from '../renderers/tree/layout.js';

export function boot(kind) {
  const viewer = document.getElementById('viewport');
  const errorBox = document.getElementById('error');
  const title = kind === 'icicle' ? 'Icicle plot' : 'Tree diagram';
  document.title = `${title} · StructViz`;
  const darkMode = matchMedia('(prefers-color-scheme: dark)');
  const colorScheme = () => darkMode.matches ? 'dark' : 'light';
  let config = DEFAULT_CONFIG;
  let tree = prepareTree(sample);
  let themeOverrides = {};
  let theme = mergeTheme(themeOverrides, colorScheme());
  const errors = new Map();
  const versions = { data: 0, theme: 0 };
  const controllers = {};

  function setError(scope, error) {
    if (error) errors.set(scope, error.message);
    else errors.delete(scope);
    errorBox.textContent = [...errors.values()].join('\n');
    errorBox.hidden = errors.size === 0;
  }

  try {
    const element = document.getElementById('structviz-config');
    if (!element) throw new Error('Missing renderer config block: #structviz-config.');
    config = parseConfig(element.textContent);
  } catch (error) { setError('config', error); }

  function render() {
    const scrollLeft = viewer.scrollLeft;
    const scrollTop = viewer.scrollTop;
    const { root } = tree;
    const right = config.direction === 'right';
    const padding = viewer.clientWidth <= 600 ? 12 : 24;
    const availableBreadth = Math.max(1, (right ? viewer.clientHeight : viewer.clientWidth) - padding * 2);
    const leafSpan = Math.max(0, root.leaves - 1);
    const leafGap = Math.min(144, 59800 / Math.max(1, leafSpan));
    const svg = svgElement('svg', {
      width: viewer.clientWidth, height: viewer.clientHeight,
      role: 'img', 'aria-label': `${title}: ${root.label}`,
      'font-family': theme.fontFamily, 'font-size': theme.fontSize,
    });
    const background = svgElement('rect', { fill: theme.background });
    svg.append(background);
    const layer = svgElement('g');
    svg.append(layer);

    if (kind === 'icicle') {
      for (const logical of layoutIcicle(root, { width: availableBreadth, sizing: config.sizing })) {
        const box = orientRectangle(logical, config.direction);
        if (box.width <= 0 || box.height <= 0) continue;
        const gapX = Math.min(theme.gap, box.width / 4);
        const gapY = Math.min(theme.gap, box.height / 4);
        addNode(layer, box.node, {
          x: box.x + gapX / 2, y: box.y + gapY / 2,
          width: Math.max(0.1, box.width - gapX), height: Math.max(0.1, box.height - gapY),
          rx: theme.borderRadius,
        }, theme, { labels: box.width > theme.fontSize * 3 && box.height - gapY >= theme.fontSize * 1.4 });
      }
    } else {
      const boxes = layoutTree(root, { leafGap, padding: 0 });
      const positions = new Map(boxes.map(box => [box.node.id, box]));
      for (const box of boxes) {
        if (box.node === root) continue;
        const parent = positions.get(box.node.parent.id);
        layer.append(svgElement('path', {
          d: treeLinkPath(parent, box, config.direction),
          fill: 'none', stroke: theme.tree.linkColor, 'stroke-width': theme.tree.linkWidth,
        }));
      }
      for (const logical of boxes) {
        const box = orientPoint(logical, config.direction);
        addNode(layer, box.node, { cx: box.x, cy: box.y, r: 8 }, theme,
          { shape: 'circle', labels: leafGap >= 64 || box.node === root, labelWidth: Math.max(24, Math.min(right ? 88 : 120, leafGap - 10)) });
      }
    }
    viewer.replaceChildren(svg);
    // Measure rendered labels as well as shapes so centering does not clip text.
    const bounds = layer.getBBox();
    // Integer dimensions avoid aspect-ratio drift from fractional CSS pixel rounding.
    const width = Math.ceil(bounds.width + padding * 2);
    const height = Math.ceil(bounds.height + padding * 2);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    background.setAttribute('width', width);
    background.setAttribute('height', height);
    layer.setAttribute('transform', `translate(${padding - bounds.x} ${padding - bounds.y})`);
    viewer.scrollTo(scrollLeft, scrollTop);
  }

  async function load(target, loader) {
    const version = ++versions[target];
    controllers[target]?.abort();
    const controller = new AbortController();
    controllers[target] = controller;
    try {
      const value = await loader(controller.signal);
      if (version !== versions[target]) return;
      if (target === 'data') tree = prepareTree(value);
      else {
        const next = mergeTheme(value, colorScheme());
        themeOverrides = value;
        theme = next;
        applyTheme(theme);
      }
      setError(target, null);
      setError('input', null);
      render();
    } catch (error) {
      if (version === versions[target]) setError(target, error);
    }
  }

  document.addEventListener('dragover', event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
  document.addEventListener('drop', event => {
    event.preventDefault();
    const files = [...event.dataTransfer.files];
    if (files.length !== 1) {
      setError('input', new Error('Drop one JSON file at a time. Hold Shift to load a theme.'));
      return;
    }
    void load(event.shiftKey ? 'theme' : 'data', () => readFile(files[0]));
  });
  document.addEventListener('paste', event => {
    const text = event.clipboardData?.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    void load('data', () => parseJSON(text));
  });

  let resizeTimer;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 100);
  }).observe(viewer);

  darkMode.addEventListener('change', () => {
    theme = mergeTheme(themeOverrides, colorScheme());
    applyTheme(theme);
    render();
  });
  applyTheme(theme);
  render();
  if (config.dataUrl) void load('data', signal => readURL(config.dataUrl, location.href, { signal }));
  if (config.themeUrl) void load('theme', signal => readURL(config.themeUrl, location.href, { signal }));
}
