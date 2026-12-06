import { readURL } from './load.js';
import { readDataURL } from './script-data.js';
import { DEFAULT_CONFIG, parseConfig, validateConfig } from './config.js';
import { prepareTree } from './tree.js';
import { prepareGraph } from './graph.js';
import { prepareSetFamily } from './set-family.js';
import { addVenn } from './venn-svg.js';
import { addEuler } from './euler-svg.js';
import { prepareTensor } from './tensor.js';
import { addHeatmap } from './heatmap-svg.js';
import { mergeTheme, applyTheme } from './theme.js';
import { svgElement, addNode, addGraph } from './svg.js';
import { createTextMeasurer, circleLabelWidths } from './labels.js';
import { orientPoint, orientRectangle, treeLinkPath } from './direction.js';
import { layoutIcicle } from '../renderers/icicle.js';
import { layoutTree } from '../renderers/tree.js';
import { layoutGraph } from '../renderers/graph.js';
import { layoutDAG } from '../renderers/dag.js';

export const RENDERER_TITLES = Object.freeze({
  icicle: 'Icicle plot', tree: 'Tree diagram',
  'digraph': 'Directed graph', 'graph': 'Undirected graph', dag: 'DAG',
  venn: 'Venn diagram', euler: 'Euler diagram',
  heatmap: 'Heatmap',
});

export function createRenderer(kind, {
  viewer, errorBox, themeElement,
  config: initialConfig = DEFAULT_CONFIG, data = null, theme: initialTheme = {},
  onError = () => {}, loadInitialData = true,
}) {
  const title = RENDERER_TITLES[kind];
  const graphKind = ['digraph', 'graph', 'dag'].includes(kind);
  const setKind = ['venn', 'euler'].includes(kind);
  const darkMode = matchMedia('(prefers-color-scheme: dark)');
  let config = DEFAULT_CONFIG;
  const colorScheme = () => config.colorScheme === 'system' ? (darkMode.matches ? 'dark' : 'light') : config.colorScheme;
  let structure = null;
  let graphPositions = null;
  let themeOverrides = {};
  let theme = mergeTheme({}, colorScheme());
  let measure = null;
  let measuredFont = '';
  let initializing = true;
  let destroyed = false;
  const errors = new Map();
  const versions = { data: 0, theme: 0 };
  const controllers = {};

  function setError(scope, error) {
    if (error) errors.set(scope, error);
    else errors.delete(scope);
    errorBox.textContent = [...errors.values()].map(value => value.message).join('\n');
    errorBox.hidden = errors.size === 0;
    if (error) onError(error, scope);
  }

  function render() {
    if (destroyed || initializing) return;
    if (!structure || (graphKind && !structure.nodes.length)) { viewer.replaceChildren(); return; }
    if (!viewer.clientWidth || !viewer.clientHeight) return;
    const scrollLeft = viewer.scrollLeft;
    const scrollTop = viewer.scrollTop;
    const { root } = structure;
    const right = config.direction === 'right';
    const padding = viewer.clientWidth <= 600 ? 12 : 24;
    const availableBreadth = Math.max(1, (right ? viewer.clientHeight : viewer.clientWidth) - padding * 2);
    const labelWidth = Math.max(0, viewer.clientWidth - padding * 2);
    const font = `${theme.fontSize}px ${theme.fontFamily}`;
    if (!measure || font !== measuredFont) {
      measure = createTextMeasurer(theme);
      measuredFont = font;
    }
    const leafSpan = Math.max(0, (root?.leaves ?? 1) - 1);
    const leafGap = Math.min(144, 59800 / Math.max(1, leafSpan));
    const svg = svgElement('svg', {
      width: viewer.clientWidth, height: viewer.clientHeight,
      role: 'img', 'aria-label': kind === 'heatmap' ? `${title}: ${structure.data.label ?? 'Matrix'}, shape [${structure.data.shape.join(', ')}]` :
        setKind ? `${title}: ${structure.elements.length} elements, ${structure.sets.length} sets` :
        root ? `${title}: ${root.label}` : `${title}: ${structure.nodes.length} nodes, ${structure.edges.length} edges`,
      'font-family': theme.fontFamily, 'font-size': theme.fontSize,
    });
    const background = svgElement('rect', { fill: theme.background });
    svg.append(background);
    const layer = svgElement('g');
    svg.append(layer);

    if (kind === 'heatmap') {
      addHeatmap(layer, structure, theme, { direction: config.direction, measure });
    } else if (setKind) {
      const addSets = kind === 'euler' ? addEuler : addVenn;
      addSets(layer, structure, theme, { width: labelWidth, height: viewer.clientHeight - padding * 2,
        direction: config.direction, measure });
    } else if (graphKind) {
      graphPositions ??= kind === 'dag' ? layoutDAG(structure) : layoutGraph(structure);
      addGraph(layer, structure, graphPositions.map(position => config.direction === 'right' ? orientPoint(position, 'right') : position), theme,
        { layered: kind === 'dag', direction: config.direction, labelWidth, measure });
    } else if (kind === 'icicle') {
      const leafDepth = (node, breadth) => {
        const thickness = breadth - Math.min(theme.gap, breadth / 4);
        // Thin leaf strips cannot show labels and must not require font measurements.
        if (thickness < theme.fontSize + 2) return 0;
        return measure(node.label) + 20 + theme.gap;
      };
      for (const logical of layoutIcicle(root, { width: availableBreadth, sizing: config.sizing, leafDepth })) {
        const box = orientRectangle(logical, config.direction);
        if (box.width <= 0 || box.height <= 0) continue;
        const gapX = Math.min(theme.gap, box.width / 4);
        const gapY = Math.min(theme.gap, box.height / 4);
        const vertical = !right && !box.node.children.length;
        const thickness = vertical ? box.width - gapX : box.height - gapY;
        const length = vertical ? box.height - gapY : box.width - gapX;
        // Dense leaf columns often cannot show text. Reject them before asking
        // the browser to measure thousands of labels that will stay hidden.
        const labels = length > 20 && thickness >= theme.fontSize + 2 &&
          thickness >= measure.height(box.node.label) + 2;
        addNode(layer, box.node, {
          x: box.x + gapX / 2, y: box.y + gapY / 2,
          width: Math.max(0.1, box.width - gapX), height: Math.max(0.1, box.height - gapY),
          rx: theme.borderRadius,
        }, theme, { vertical, labels, measure });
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
      const oriented = boxes.map(box => orientPoint(box, config.direction));
      const widths = circleLabelWidths(oriented, { maxWidth: labelWidth, fontSize: theme.fontSize, measure,
        radius: 8, offset: 31, labels: oriented.filter(box => leafGap >= 64 || box.node === root) });
      for (const box of oriented) {
        addNode(layer, box.node, { cx: box.x, cy: box.y, r: 8 }, theme,
          { shape: 'circle', labels: widths.has(box), labelWidth: widths.get(box), measure });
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

  function cancel(target) {
    ++versions[target];
    controllers[target]?.abort();
  }

  function copyTheme(value) {
    const copy = { ...value };
    if (value.palette) copy.palette = [...value.palette];
    if (value.tree) copy.tree = { ...value.tree };
    if (value.graph) copy.graph = { ...value.graph };
    return copy;
  }

  function applyValue(target, value) {
    if (destroyed) return false;
    try {
      if (target === 'data') {
        // Own a fixed snapshot so caller mutations cannot change later redraws.
        const snapshot = structuredClone(value);
        const next = kind === 'heatmap' ? prepareTensor(snapshot, 'matrix') : setKind ? prepareSetFamily(snapshot) :
          graphKind ? prepareGraph(snapshot, kind) : prepareTree(snapshot);
        const pending = [snapshot];
        while (pending.length) {
          const item = pending.pop();
          if (!item || typeof item !== 'object' || Object.isFrozen(item)) continue;
          Object.freeze(item);
          for (const child of Object.values(item)) pending.push(child);
        }
        if (kind === 'venn' && next?.sets.length > 3) {
          throw new Error(`${title} supports at most 3 sets. The Set Family data format allows more sets.`);
        }
        structure = next;
        graphPositions = null;
      } else {
        const next = mergeTheme(value, colorScheme());
        themeOverrides = copyTheme(value);
        theme = next;
        applyTheme(theme, themeElement);
      }
      setError(target, null);
      render();
      return true;
    } catch (error) {
      setError(target, error);
      return false;
    }
  }

  async function load(target, loader) {
    cancel(target);
    const version = versions[target];
    const controller = new AbortController();
    controllers[target] = controller;
    try {
      const value = await loader(controller.signal);
      if (destroyed || version !== versions[target]) return;
      applyValue(target, value);
    } catch (error) {
      if (!destroyed && version === versions[target]) setError(target, error);
    }
  }

  function loadSource(target, url) {
    cancel(target);
    setError(target, null);
    if (url) void load(target, signal => {
      const owner = themeElement.ownerDocument;
      return target === 'data' ? readDataURL(url, owner.baseURI, { signal, document: owner }) : readURL(url, owner.baseURI, { signal });
    });
  }

  function setConfig(value) {
    if (destroyed) return false;
    let next;
    try { next = validateConfig(value); }
    catch (error) { setError('config', error); return false; }
    if (!initializing && next.dataUrl !== config.dataUrl) {
      setError('config', new Error('dataUrl is fixed after initialization. Create a new instance to load different data.'));
      return false;
    }
    const previous = config;
    config = next;
    setError('config', null);
    if (previous.colorScheme !== next.colorScheme) {
      theme = mergeTheme(themeOverrides, colorScheme());
      applyTheme(theme, themeElement);
    }
    if (previous.direction !== next.direction || previous.sizing !== next.sizing ||
        previous.colorScheme !== next.colorScheme) render();
    for (const target of ['data', 'theme']) {
      if ((initializing && loadInitialData && target === 'data' && data === null) ||
          (target === 'theme' && previous.themeUrl !== next.themeUrl)) {
        loadSource(target, next[`${target}Url`]);
      }
    }
    return true;
  }

  let resizeTimer;
  const observer = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 100);
  });
  observer.observe(viewer);

  const fonts = viewer.ownerDocument.fonts;
  function updateFonts() {
    measure = null;
    render();
  }
  fonts?.addEventListener('loadingdone', updateFonts);

  function updateMode() {
    if (config.colorScheme !== 'system') return;
    theme = mergeTheme(themeOverrides, colorScheme());
    applyTheme(theme, themeElement);
    render();
  }
  darkMode.addEventListener('change', updateMode);
  applyTheme(theme, themeElement);
  if (data !== null) applyValue('data', data);
  applyValue('theme', initialTheme);
  setConfig(initialConfig);
  initializing = false;
  render();

  return {
    get data() { return structure?.data ?? null; },
    get theme() { return copyTheme(themeOverrides); },
    get config() { return { ...config }; },
    get error() { return errors.values().next().value ?? null; },
    setTheme(value) { cancel('theme'); return applyValue('theme', value); },
    setConfig,
    reportError: setError,
    destroy() {
      destroyed = true;
      cancel('data');
      cancel('theme');
      clearTimeout(resizeTimer);
      observer.disconnect();
      fonts?.removeEventListener('loadingdone', updateFonts);
      measure = null;
      darkMode.removeEventListener('change', updateMode);
    },
  };
}

export function boot(kind) {
  document.title = `${RENDERER_TITLES[kind]} · StructViz`;
  let config = DEFAULT_CONFIG;
  let configError;
  try {
    const element = document.getElementById('structviz-config');
    if (!element) throw new Error('Missing renderer config block: #structviz-config.');
    config = parseConfig(element.textContent);
  } catch (error) { configError = error; }
  const renderer = createRenderer(kind, {
    viewer: document.getElementById('viewport'),
    errorBox: document.getElementById('error'),
    themeElement: document.documentElement,
    config,
  });
  if (configError) renderer.reportError('config', configError);
  return renderer;
}
