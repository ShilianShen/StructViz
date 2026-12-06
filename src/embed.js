import { createRenderer, RENDERER_TITLES } from './core/app.js';
import { DEFAULT_CONFIG } from './core/config.js';
import styles from './styles.css';

for (const kind of Object.keys(RENDERER_TITLES)) {
  const name = `structviz-${kind}`;
  if (customElements.get(name)) continue;

  customElements.define(name, class extends HTMLElement {
    constructor() {
      super();
      const root = this.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = `${styles}
        :host { display:block; position:relative; height:360px; min-width:0;
          background:var(--background); color:var(--foreground);
          font:14px/1.5 var(--fontFamily); }
        #viewport { height:100%; }
        #error { position:absolute; max-height:40%; }
      `;
      this._viewer = document.createElement('main');
      this._viewer.id = 'viewport';
      this._viewer.setAttribute('aria-label', 'Visualization');
      this._errorBox = document.createElement('p');
      this._errorBox.id = 'error';
      this._errorBox.setAttribute('role', 'alert');
      this._errorBox.hidden = true;
      root.append(style, this._viewer, this._errorBox);
      this._values = { data: null, theme: {}, config: DEFAULT_CONFIG };
      this._renderer = null;
      this._initialized = false;
    }

    connectedCallback() {
      if (!this.isConnected || this._renderer) return;
      // Recover values assigned before the defining script upgraded this element.
      for (const key of ['config', 'data', 'theme']) {
        if (Object.hasOwn(this, key)) {
          const value = this[key];
          delete this[key];
          this[key] = value;
        }
      }
      const connection = {};
      this._connection = connection;
      const reconnecting = this._initialized;
      this._initialized = true;
      this._renderer = createRenderer(kind, {
        viewer: this._viewer, errorBox: this._errorBox,
        themeElement: this, ...this._values,
        // A reconnect restores the snapshot; it must not reload the data source.
        loadInitialData: !reconnecting,
        onError: (error, source) => queueMicrotask(() => {
          if (!this.isConnected || this._connection !== connection) return;
          this.dispatchEvent(new CustomEvent('structviz-error', {
            detail: { source, message: error.message }, bubbles: true, composed: true,
          }));
        }),
      });
    }

    disconnectedCallback() {
      this._connection = null;
      if (!this._renderer) return;
      this._values = { data: this.data, theme: this.theme, config: this.config };
      this._renderer.destroy();
      this._renderer = null;
    }

    get data() { return this._renderer ? this._renderer.data : this._values.data; }
    set data(value) {
      if (this._initialized) throw new TypeError('Data is fixed after initialization. Create a new component to use different data.');
      this._values.data = value;
    }
    get theme() { return this._renderer ? this._renderer.theme : this._values.theme; }
    set theme(value) {
      if (!this._renderer || this._renderer.setTheme(value)) this._values.theme = value;
    }
    get config() { return this._renderer ? this._renderer.config : this._values.config; }
    set config(value) {
      if (this._initialized && !this._renderer && (value?.dataUrl ?? null) !== this._values.config.dataUrl) {
        throw new TypeError('dataUrl is fixed after initialization. Create a new component to load different data.');
      }
      if (!this._renderer || this._renderer.setConfig(value)) this._values.config = value;
    }
    get error() { return this._renderer?.error ?? null; }
  });
}
