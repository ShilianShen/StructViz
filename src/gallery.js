import light from '../themes/default.json' with { type: 'json' };
import dark from '../themes/dark.json' with { type: 'json' };

const previews = document.querySelectorAll('.gallery .preview');
const darkMode = document.getElementById('dark-mode');
let colorScheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

function updateColorScheme() {
  const theme = colorScheme === 'dark' ? dark : light;
  for (const key of ['background', 'foreground', 'border']) {
    document.documentElement.style.setProperty(`--${key}`, theme[key]);
  }
  document.documentElement.style.colorScheme = colorScheme;
  darkMode.setAttribute('aria-pressed', String(colorScheme === 'dark'));
  for (const preview of previews) {
    preview.config = { ...preview.config, colorScheme };
  }
}

for (const preview of previews) {
  preview.config = { dataUrl: preview.dataset.source, colorScheme };
}
updateColorScheme();
darkMode.addEventListener('click', () => {
  colorScheme = colorScheme === 'dark' ? 'light' : 'dark';
  updateColorScheme();
});

const transpose = document.getElementById('transpose');
transpose.addEventListener('click', () => {
  const right = transpose.getAttribute('aria-pressed') !== 'true';
  const direction = right ? 'right' : 'down';
  for (const preview of previews) {
    preview.config = { ...preview.config, direction };
  }
  transpose.setAttribute('aria-pressed', String(right));
  document.getElementById('direction').textContent = `Direction: ${right ? 'Right' : 'Down'}`;
});
