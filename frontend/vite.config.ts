import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const VTRACER_VIRTUAL_ID = 'virtual:vtracer-browser';
const VTRACER_RESOLVED_ID = `\0${VTRACER_VIRTUAL_ID}`;

/**
 * The npm @visioncortex/vtracer package ships a Node-only wasm-bindgen loader
 * that reads the wasm file with `require('fs')`. This virtual module reuses
 * the package's own generated JS glue, removes the two Node `exports.*` lines
 * and the fs bootstrap, then exposes the same functions with a fetch-based
 * initializer so the exact installed WASM binary runs inside a Web Worker.
 */
function vtracerBrowserPlugin(): Plugin {
  return {
    name: 'nyrven-vtracer-browser',
    resolveId(id) {
      if (id === VTRACER_VIRTUAL_ID) return VTRACER_RESOLVED_ID;
      return null;
    },
    load(id) {
      if (id !== VTRACER_RESOLVED_ID) return null;
      const pkgDir = path.resolve(__dirname, 'node_modules/@visioncortex/vtracer/pkg');
      const gluePath = path.join(pkgDir, 'vtracer_wasm.js');
      let source = fs.readFileSync(gluePath, 'utf8');
      source = source.replace(/^exports\.vectorize_(?:bytes|rgba)\s*=\s*.*$/gm, '');
      const cut = source.indexOf('const wasmPath =');
      if (cut === -1) {
        throw new Error('Unexpected @visioncortex/vtracer glue: wasmPath bootstrap not found.');
      }
      source = source.slice(0, cut);
      if (!source.includes('function __wbg_get_imports()')) {
        throw new Error('Unexpected @visioncortex/vtracer glue: import builder not found.');
      }
      const prelude = `let wasm;
let initPromise = null;
export async function initVtracer(wasmUrl) {
  if (wasm) return;
  if (!initPromise) {
    initPromise = (async () => {
      const response = await fetch(wasmUrl);
      if (!response.ok) {
        throw new Error('Failed to load VTracer WebAssembly: HTTP ' + response.status);
      }
      const module = await WebAssembly.compile(await response.arrayBuffer());
      const instance = await WebAssembly.instantiate(module, __wbg_get_imports());
      wasm = instance.exports;
      wasm.__wbindgen_start();
    })().catch((error) => {
      initPromise = null;
      throw error;
    });
  }
  await initPromise;
}
`;
      return `${prelude}${source}\nexport { vectorize_bytes, vectorize_rgba };\n`;
    },
  };
}

export default defineConfig({
  plugins: [react(), vtracerBrowserPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  worker: {
    format: 'es',
    // Worker bundles use their own plugin pipeline, so the virtual VTracer
    // module must be registered here as well as in the top-level plugins.
    plugins: () => [vtracerBrowserPlugin()],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('/react-router') || id.includes('/@remix-run/router')) {
            return 'router';
          }
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
});
