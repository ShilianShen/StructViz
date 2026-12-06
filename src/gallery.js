import light from '../themes/default.json' with { type: 'json' };
import dark from '../themes/dark.json' with { type: 'json' };

const visualizations = {
  icicle: 'Icicle plot', tree: 'Tree diagram', dag: 'Layered DAG',
  digraph: 'Directed force graph', graph: 'Undirected force graph', venn: 'Venn diagram',
  euler: 'Euler diagram',
  heatmap: 'Heatmap (0–2 axes)',
};
// Offer views supported by the selected structure without converting its data.
const allowedVisualizations = {
  'rooted-tree': ['icicle', 'tree', 'dag', 'digraph', 'graph'],
  dag: ['dag', 'digraph', 'graph'],
  digraph: ['digraph'],
  graph: ['graph'],
  'set-family': ['venn', 'euler'],
  tensor: ['heatmap'],
  matrix: ['heatmap'],
  sequence: ['heatmap'],
};
const gallery = document.querySelector('.gallery');
const dataType = document.getElementById('data-type');
const visualization = document.getElementById('visualization');
const example = document.getElementById('example');
const exampleControl = document.getElementById('example-control');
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

function randomChoice(values) {
  return values[Math.floor(Math.random() * values.length)];
}

function updateVisualizations() {
  const allowed = allowedVisualizations[dataType.value] ?? [];
  visualization.replaceChildren(...allowed.map(kind => new Option(visualizations[kind], kind)));
  visualization.disabled = allowed.length === 0;
  if (allowed.length) visualization.value = randomChoice(allowed);
  updateExamples();
}

function updateExamples() {
  const setFamily = dataType.value === 'set-family';
  exampleControl.hidden = !setFamily;
  const choices = setFamily ? [
    ...(visualization.value === 'euler' ? [['set-family-multiple', 'Six sets · Animal traits']] : []),
    ['set-family', 'Three sets · Nested and disjoint'],
  ] : [[dataType.value, dataType.selectedOptions[0].textContent]];
  example.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
  renderVisualization();
}

function renderVisualization() {
  clearPreview();
  const kind = visualization.value;
  status.textContent = '';
  if (!allowedVisualizations[dataType.value]?.includes(kind)) return;
  const article = document.createElement('article');
  article.id = kind;
  const heading = document.createElement('h2');
  heading.textContent = visualizations[kind];
  preview = document.createElement(`structviz-${kind}`);
  preview.className = 'preview';
  preview.setAttribute('aria-label', visualizations[kind]);
  preview.config = { dataUrl: `examples/${example.value}.js`, colorScheme, direction };
  article.append(heading, preview);
  gallery.append(article);
  transpose.disabled = false;
  status.textContent = `${dataType.selectedOptions[0].textContent} — ${visualizations[kind]}` +
    (dataType.value === 'set-family' ? ` — ${example.selectedOptions[0].textContent}` : '');
}

updateColorScheme();
dataType.value = randomChoice([...dataType.options].map(option => option.value));
updateVisualizations();
dataType.addEventListener('change', updateVisualizations);
visualization.addEventListener('change', updateExamples);
example.addEventListener('change', renderVisualization);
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
