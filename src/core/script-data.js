import { parseJSON, readURL } from './load.js';
import { LIMITS } from './validation.js';

const documents = new WeakMap();

function captureData(document, script) {
  const window = document.defaultView;
  let state = documents.get(document);
  if (!state) {
    const original = Object.getOwnPropertyDescriptor(window, 'STRUCTVIZ_DATA');
    if (original && !original.configurable) throw new Error('window.STRUCTVIZ_DATA must be configurable to load data scripts.');
    state = { original, entries: new Map(), fallback: window.STRUCTVIZ_DATA, externalAssignment: false };
    // Associate each assignment with its executing script so concurrent instances stay isolated.
    Object.defineProperty(window, 'STRUCTVIZ_DATA', {
      configurable: true,
      get() { return state.entries.get(document.currentScript)?.value ?? state.fallback; },
      set(value) {
        const entry = state.entries.get(document.currentScript);
        if (entry) { entry.assigned = true; entry.value = value; }
        else {
          state.fallback = value;
          state.externalAssignment = true;
          state.original?.set?.call(window, value);
        }
      },
    });
    documents.set(document, state);
  }
  const entry = { assigned: false, value: undefined };
  state.entries.set(script, entry);
  return {
    entry,
    release() {
      state.entries.delete(script);
      if (state.entries.size) return;
      if (state.original) {
        const descriptor = { ...state.original };
        if ('value' in descriptor) descriptor.value = state.fallback;
        Object.defineProperty(window, 'STRUCTVIZ_DATA', descriptor);
      } else {
        delete window.STRUCTVIZ_DATA;
        if (state.externalAssignment) window.STRUCTVIZ_DATA = state.fallback;
      }
      documents.delete(document);
    },
  };
}

function jsonData(value) {
  let text;
  try {
    text = JSON.stringify(value, (_, item) => {
      if (['undefined', 'function', 'symbol', 'bigint'].includes(typeof item) ||
          (typeof item === 'number' && !Number.isFinite(item))) {
        throw new Error('Only JSON-compatible values are allowed.');
      }
      return item;
    });
  } catch (error) { throw new Error(`Data script must assign JSON-compatible data (${error.message}).`); }
  return parseJSON(text, 'Data script payload');
}

export async function readDataURL(value, base = location.href, { signal, document: owner = globalThis.document } = {}) {
  const url = new URL(value, base);
  if (!/\.js$/i.test(url.pathname)) return readURL(value, base, { signal });
  if (!['file:', 'http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Data script URLs must use file:// or HTTP(S), without credentials.');
  }
  return readDataScript(url, value, { signal, document: owner });
}

export async function readDataFile(file, { signal, document: owner = globalThis.document } = {}) {
  if (!file) throw new Error('Choose a JS data file first.');
  if (!/\.js$/i.test(file.name)) throw new Error('Only .js data files can be dropped. Hold Shift to load a JSON theme.');
  if (file.size > LIMITS.bytes) throw new Error('File exceeds the 10 MiB file limit.');
  if (signal?.aborted) throw new Error('Data script loading was cancelled.');
  const { URL, Blob } = owner.defaultView;
  const source = URL.createObjectURL(new Blob([file], { type: 'text/javascript' }));
  try {
    return await readDataScript(new URL(source), file.name, { signal, document: owner });
  } finally {
    URL.revokeObjectURL(source);
  }
}

async function readDataScript(url, name, { signal, document: owner }) {
  if (signal?.aborted) throw new Error('Data script loading was cancelled.');
  return new Promise((resolve, reject) => {
    const script = owner.createElement('script');
    script.src = url.href;
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    if (['http:', 'https:'].includes(url.protocol)) script.crossOrigin = 'anonymous';
    const capture = captureData(owner, script);
    let finished = false;
    function finish(error, data) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      owner.defaultView.removeEventListener('error', runtimeError);
      script.onload = null;
      script.onerror = null;
      script.remove();
      capture.release();
      if (error) reject(error);
      else resolve(data);
    }
    function abort() { finish(new Error('Data script loading was cancelled.')); }
    function runtimeError(event) {
      if (owner.currentScript !== script && event.filename !== url.href) return;
      event.preventDefault();
      finish(new Error(`Data script failed: ${event.message}`));
    }
    const timer = setTimeout(() => finish(new Error('Data script loading timed out after 15 seconds.')), 15000);
    script.onerror = () => finish(new Error(`Could not load data script: ${name}. Check the path, or drop a JS data file.`));
    script.onload = () => {
      try {
        if (!capture.entry.assigned) throw new Error('Data script must assign window.STRUCTVIZ_DATA.');
        finish(null, jsonData(capture.entry.value));
      } catch (error) { finish(error); }
    };
    owner.defaultView.addEventListener('error', runtimeError);
    signal?.addEventListener('abort', abort, { once: true });
    owner.head.append(script);
  });
}
