import light from '../themes/default.json' with { type: 'json' };
import dark from '../themes/dark.json' with { type: 'json' };

const visualizations = {
  icicle: 'Icicle plot', tree: 'Tree diagram', dag: 'Layered DAG',
  digraph: 'Directed force graph', graph: 'Undirected force graph', venn: 'Venn diagram',
};
// Offer views supported by the selected structure without converting its data.
const allowedVisualizations = {
  'rooted-tree': ['icicle', 'tree', 'dag', 'digraph', 'graph'],
  dag: ['dag', 'digraph', 'graph'],
  digraph: ['digraph'],
  graph: ['graph'],
  'set-family': ['venn'],
};
const gallery = document.querySelector('.gallery');
const dataType = document.getElementById('data-type');
const visualization = document.getElementById('visualization');
const status = document.getElementById('selection-status');
const darkMode = document.getElementById('dark-mode');
const transpose = document.getElementById('transpose');
let preview = null;
let colorScheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
let direction = 'down';

function updateColorScheme() {
  const theme = colorScheme === 'dark' ? dark : light;
  for (const key of ['background', 'foreground', 'border']) {
    document.documentElement.style.setProperty(`--${key}`, theme[key]);
  }
  document.documentElement.style.colorScheme = colorScheme;
  darkMode.setAttribute('aria-pressed', String(colorScheme === 'dark'));
  if (preview) preview.config = { ...preview.config, colorScheme };
}

function clearPreview() {
  gallery.replaceChildren();
  preview = null;
  transpose.disabled = true;
}

dataType.addEventListener('change', () => {
  clearPreview();
  const allowed = allowedVisualizations[dataType.value] ?? [];
  visualization.replaceChildren(new Option(allowed.length ? 'Choose a visualization' : 'Choose a data type first', ''));
  for (const kind of allowed) visualization.add(new Option(visualizations[kind], kind));
  visualization.disabled = allowed.length === 0;
  status.textContent = allowed.length ? 'Choose a visualization.' : 'Choose a data type, then a visualization.';
});

visualization.addEventListener('change', () => {
  clearPreview();
  const kind = visualization.value;
  if (!allowedVisualizations[dataType.value]?.includes(kind)) {
    status.textContent = 'Choose a visualization.';
    return;
  }
  const article = document.createElement('article');
  article.id = kind;
  const heading = document.createElement('h2');
  heading.textContent = visualizations[kind];
  preview = document.createElement(`structviz-${kind}`);
  preview.className = 'preview';
  preview.setAttribute('aria-label', visualizations[kind]);
  preview.config = { dataUrl: `examples/${dataType.value}.js`, colorScheme, direction };
  article.append(heading, preview);
  gallery.append(article);
  transpose.disabled = false;
  status.textContent = `${dataType.selectedOptions[0].textContent} — ${visualizations[kind]}`;
});

updateColorScheme();
darkMode.addEventListener('click', () => {
  colorScheme = colorScheme === 'dark' ? 'light' : 'dark';
  updateColorScheme();
});

transpose.addEventListener('click', () => {
  direction = direction === 'down' ? 'right' : 'down';
  if (preview) preview.config = { ...preview.config, direction };
  transpose.setAttribute('aria-pressed', String(direction === 'right'));
  document.getElementById('direction').textContent = `Direction: ${direction === 'right' ? 'Right' : 'Down'}`;
});
