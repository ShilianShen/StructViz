import sample from '../../examples/tree.json' with { type: 'json' };
import { parseJSON, readFile, readURL, parseOptions } from './load.js';
import { prepareTree, subtreeNodes } from './tree.js';
import { mergeTheme, applyTheme } from './theme.js';
import { svgElement, addNode } from './svg.js';
import { exportDiagram } from './export.js';
import { layoutIcicle } from '../renderers/icicle/layout.js';
import { layoutTree } from '../renderers/tree/layout.js';

export function boot(kind) {
  const $ = id => document.getElementById(id);
  const errors = new Map();
  const title = kind === 'icicle' ? 'Icicle plot' : 'Tree diagram';
  document.title = `${title} · StructViz`;
  $('renderer-title').textContent = title;
  $('renderer-description').textContent = kind === 'icicle'
    ? 'Follow the hierarchy. See how each part contributes to the whole.'
    : 'Trace the connections. Explore each branch, from root to leaf.';
  $('renderer-number').textContent = kind === 'icicle' ? '01 / TREE' : '02 / TREE';
  $('switch-renderer').href = `${kind === 'icicle' ? 'tree' : 'icicle'}.html${location.search}`;
  $('switch-renderer').textContent = kind === 'icicle' ? 'Tree diagram ↗' : 'Icicle plot ↗';
  $('sizing-control').hidden = kind !== 'icicle';
  let options;
  let optionsError;
  try { options = parseOptions(location.search); }
  catch (error) { options = { sizing: 'weight' }; optionsError = error; }
  if (options.embed) document.body.classList.add('embed');
  $('sizing').value = options.sizing;
  let tree;
  let root;
  let selected;
  let theme = mergeTheme();
  let zoom = 1;
  let visible = [];
  let elements = new Map();
  const versions = { data: 0, theme: 0 };
  const controllers = {};

  function showError(error, scope = 'interaction') {
    errors.set(scope, error.message);
    refreshErrors();
  }

  function clearError(scope = 'interaction') {
    errors.delete(scope);
    refreshErrors();
  }

  function refreshErrors() {
    $('error').textContent = [...errors.values()].join('\n');
    $('error').hidden = errors.size === 0;
  }

  function updateDetails(node) {
    if (selected && elements.has(selected.id)) elements.get(selected.id).removeAttribute('data-selected');
    selected = node;
    const group = elements.get(node.id);
    if (group) {
      group.setAttribute('data-selected', 'true');
      elements.forEach(element => element.setAttribute('tabindex', element === group ? '0' : '-1'));
    }
    $('detail-label').textContent = node.label;
    $('detail-id').textContent = node.id;
    $('detail-depth').textContent = node.depth;
    $('detail-leaves').textContent = node.leaves.toLocaleString('en-US');
    $('detail-weight').textContent = node.value.toLocaleString('en-US', { maximumSignificantDigits: 8 });
    $('detail-children').textContent = node.children.length;
    try { $('detail-attributes').textContent = JSON.stringify(node.data.attributes ?? {}, null, 2); }
    catch { $('detail-attributes').textContent = 'Metadata is too deeply nested to display.'; }
    $('focus-node').disabled = node === root || !node.children.length;
  }

  function render() {
    if (!tree) return;
    const viewer = $('viewport');
    const availableWidth = Math.max(320, viewer.clientWidth - 48);
    const nodes = subtreeNodes(root);
    visible = nodes;
    const levels = Math.max(...nodes.map(node => node.depth)) - root.depth + 1;
    const width = kind === 'icicle' ? Math.max(320, availableWidth * zoom) :
      Math.max(availableWidth, Math.min(60000, Math.max(1, root.leaves - 1) * 144 + 160)) * zoom;
    const height = (kind === 'icicle' ? levels * 64 + 48 : levels * 104 + 80) * zoom;
    const svg = svgElement('svg', {
      width, height, viewBox: `0 0 ${width / zoom} ${height / zoom}`,
      role: 'group', 'aria-label': `${title}: ${root.label}`,
      'font-family': theme.fontFamily, 'font-size': theme.fontSize,
    });
    svg.append(svgElement('rect', { width: width / zoom, height: height / zoom, fill: theme.background }));
    const layer = svgElement('g', { transform: 'translate(24 24)' });
    svg.append(layer);
    elements = new Map();
    if (kind === 'icicle') {
      for (const box of layoutIcicle(root, { width: width / zoom - 48, sizing: $('sizing').value })) {
        if (box.width <= 0) continue;
        const gap = Math.min(theme.gap, box.width / 4);
        elements.set(box.node.id, addNode(layer, box.node, {
          x: box.x + gap / 2, y: box.y + theme.gap / 2,
          width: Math.max(0.1, box.width - gap), height: box.height - theme.gap,
          rx: theme.borderRadius,
        }, theme, { labels: box.width > theme.fontSize * 3 }));
      }
    } else {
      const leafGap = Math.min(144, 59800 / Math.max(1, root.leaves - 1));
      const boxes = layoutTree(root, { leafGap, padding: 56 });
      const positions = new Map(boxes.map(box => [box.node.id, box]));
      for (const box of boxes) {
        if (box.node === root) continue;
        const parent = positions.get(box.node.parent.id);
        const mid = (parent.y + box.y) / 2;
        layer.append(svgElement('path', {
          d: `M${parent.x},${parent.y} C${parent.x},${mid} ${box.x},${mid} ${box.x},${box.y}`,
          fill: 'none', stroke: theme.tree.linkColor, 'stroke-width': theme.tree.linkWidth,
        }));
      }
      for (const box of boxes) {
        elements.set(box.node.id, addNode(layer, box.node, { cx: box.x, cy: box.y, r: 8 }, theme,
          { shape: 'circle', labels: leafGap >= 90 || box.node === root, labelWidth: Math.max(24, Math.min(120, leafGap - 10)) }));
      }
    }
    viewer.replaceChildren(svg);
    visible = visible.filter(node => elements.has(node.id));
    $('focus-label').textContent = root.label;
    $('reset-focus').disabled = root === tree.root;
    $('node-count').textContent = `${nodes.length.toLocaleString('en-US')} nodes`;
    $('tree-stats').textContent = `${tree.nodes.length.toLocaleString('en-US')} nodes · ${tree.root.leaves.toLocaleString('en-US')} leaves · ${tree.depth + 1} levels`;
    $('zoom-level').textContent = `${Math.round(zoom * 100)}%`;
    updateDetails(selected && elements.has(selected.id) ? selected : root);
  }

  async function load(target, loader, source) {
    const version = ++versions[target];
    controllers[target]?.abort();
    const controller = new AbortController();
    controllers[target] = controller;
    $('load-status').textContent = `Loading ${target}…`;
    try {
      const value = await loader(controller.signal);
      if (version !== versions[target]) return false;
      if (target === 'data') {
        const next = prepareTree(value);
        tree = next;
        root = tree.root;
        selected = root;
        zoom = 1;
        $('data-source').textContent = source;
        $('data-source').title = source;
      } else {
        theme = mergeTheme(value);
        applyTheme(theme);
        $('theme-name').textContent = source;
      }
      clearError(target);
      clearError();
      render();
      $('load-status').textContent = `${target === 'data' ? 'Data' : 'Theme'} loaded.`;
      return true;
    } catch (error) {
      if (version === versions[target]) { showError(error, target); $('load-status').textContent = 'Loading failed. Previous valid content is preserved.'; }
      return false;
    }
  }

  for (const target of ['data', 'theme']) {
    $(`${target}-file`).addEventListener('change', event => {
      const file = event.target.files[0];
      if (file) void load(target, () => readFile(file), file.name);
      event.target.value = '';
    });
  }
  $('open-data').onclick = () => $('data-file').click();
  $('open-theme').onclick = () => $('theme-file').click();
  $('reset-theme').onclick = () => void load('theme', () => ({}), 'Default');
  $('load-example').onclick = () => void load('data', () => sample, 'Built-in example');
  $('paste-open').onclick = () => { $('import-dialog').showModal(); $('json-text').focus(); };
  $('paste-close').onclick = () => $('import-dialog').close();
  $('paste-load').onclick = async () => {
    const success = await load($('import-target').value, () => parseJSON($('json-text').value), 'Pasted JSON');
    if (success) $('import-dialog').close();
    else $('import-error').textContent = $('error').textContent;
  };
  $('url-load').onclick = async () => {
    const success = await load($('import-target').value, signal => readURL($('json-url').value, location.href, { signal }), 'URL JSON');
    if (success) $('import-dialog').close();
    else $('import-error').textContent = $('error').textContent;
  };
  $('import-dialog').addEventListener('close', () => { $('import-error').textContent = ''; });

  let dragDepth = 0;
  document.addEventListener('dragenter', event => {
    if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); dragDepth++; document.body.classList.add('dragging'); }
  });
  document.addEventListener('dragover', event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); });
  document.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging'); } });
  document.addEventListener('drop', event => {
    event.preventDefault();
    dragDepth = 0;
    document.body.classList.remove('dragging');
    const files = [...event.dataTransfer.files];
    if (files.length !== 1) { showError(new Error('Drop one JSON file at a time. Choose Data or Theme in the drop target control.')); return; }
    void load($('drop-target').value, () => readFile(files[0]), files[0].name);
  });

  function eventNode(event) { return tree?.byId.get(event.target.closest('[data-node]')?.getAttribute('data-node')); }
  $('viewport').addEventListener('click', event => { const node = eventNode(event); if (node) updateDetails(node); });
  $('viewport').addEventListener('dblclick', event => { const node = eventNode(event); if (node?.children.length) { root = node; render(); } });
  $('viewport').addEventListener('keydown', event => {
    const node = eventNode(event);
    if (!node) return;
    const index = visible.indexOf(node);
    let next;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = visible[Math.min(index + 1, visible.length - 1)];
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = visible[Math.max(0, index - 1)];
    if (event.key === 'Home') next = visible[0];
    if (event.key === 'End') next = visible.at(-1);
    if (event.key === 'Enter' || event.key === ' ') next = node;
    if (next) { event.preventDefault(); updateDetails(next); elements.get(next.id)?.focus(); }
  });
  $('focus-node').onclick = () => { if (selected?.children.length) { root = selected; render(); $('viewport').scrollTo(0, 0); } };
  $('reset-focus').onclick = () => { root = tree.root; render(); $('viewport').scrollTo(0, 0); };
  $('sizing').onchange = render;
  $('zoom-in').onclick = () => { zoom = Math.min(4, zoom * 1.25); render(); };
  $('zoom-out').onclick = () => { zoom = Math.max(0.01, zoom / 1.25); render(); };
  $('fit').onclick = () => {
    if (!tree) return;
    zoom = kind === 'tree' ? Math.max(0.01, Math.min(1, ($('viewport').clientWidth - 48) / Math.min(60000, Math.max(1, root.leaves - 1) * 144 + 160))) : 1;
    render();
    $('viewport').scrollTo(0, 0);
  };
  $('search-form').onsubmit = event => {
    event.preventDefault();
    if (!tree) return;
    const query = $('search').value.trim();
    const node = tree.byId.get(query) ?? tree.nodes.find(item => item.label.toLowerCase().includes(query.toLowerCase()));
    if (!node) { showError(new Error(`No node found for ${JSON.stringify(query)}.`)); return; }
    if (!elements.has(node.id)) { root = tree.root; if (kind === 'icicle' && node.value === 0) $('sizing').value = 'leaves'; render(); }
    clearError();
    updateDetails(node);
    elements.get(node.id)?.scrollIntoView({ block: 'center', inline: 'center' });
    elements.get(node.id)?.focus({ preventScroll: true });
  };
  for (const format of ['svg', 'png']) $('export-' + format).onclick = async () => {
    const svg = $('viewport').querySelector('svg');
    if (!svg) return;
    try { await exportDiagram(svg, format, `structviz-${kind}`); clearError(); }
    catch (error) { showError(error); }
  };
  let resizeTimer;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 100);
  }).observe($('viewport'));

  applyTheme(theme);
  // URL requests start after the example is prepared; user input supersedes pending requests.
  void load('data', () => sample, 'Built-in example').then(() => {
    if (optionsError) showError(optionsError, 'options');
    if (options.data) void load('data', signal => readURL(options.data, location.href, { signal }), 'URL JSON');
    if (options.theme) void load('theme', signal => readURL(options.theme, location.href, { signal }), 'URL theme');
  });
}
