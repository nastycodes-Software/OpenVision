import { cpSync } from 'node:fs';
import { defineConfig, type Plugin, type UserConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);

/** WordPress brings React along and prints it before the interface (`Admin::app()`); a second copy is not allowed in its directory. */
const GLOBALS: Record<string, string> = { react: 'React', 'react-dom': 'ReactDOM', 'react-dom/client': 'ReactDOM', 'react/jsx-runtime': 'ReactJSXRuntime' };
const wordpressReact = {
  name: 'wordpress-react',
  enforce: 'pre' as const,
  resolveId: (id: string) => (id in GLOBALS ? `\0${id}` : undefined),
  load: (id: string) => {
    const name = GLOBALS[id.slice(1)];
    if (!id.startsWith('\0') || !name) return undefined;
    const names = Object.keys(require(id.slice(1))).filter((key) => /^[a-z]\w*$/i.test(key));
    return `const library = window.${name};\nexport default library;\nexport const { ${names.join(', ')} } = library;`;
  },
};

/** The Draco decoder is only fetched for models compressed with it. three.js would have Vite pack it into the script. */
const draco: Plugin = {
  name: 'draco',
  enforce: 'pre',
  transform: (code, id) => id.includes('DRACOLoader.js') ? code.replaceAll('import.meta.url', 'document.baseURI') : null,
  closeBundle: () => cpSync('node_modules/three/examples/jsm/libs/draco/gltf', '../plugin/dist/draco', { recursive: true }),
};

const shared: UserConfig = {
  plugins: [draco],
  // Relative, because nobody knows where WordPress keeps its plugins.
  base: './',
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
};

/** Two results: the interface as a module, and `--mode scene` one classic script for visitors. */
export default defineConfig(({ mode }) => mode === 'scene' ? {
  ...shared,
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: '../plugin/dist',
    emptyOutDir: false,
    chunkSizeWarningLimit: 1600,
    lib: { entry: 'src/scene/index.ts', name: 'OpenVision', formats: ['iife'], fileName: () => 'scene.js' },
  },
} : {
  ...shared,
  plugins: [wordpressReact, draco, react(), tailwindcss()],
  build: {
    outDir: '../plugin/dist',
    emptyOutDir: true,
    manifest: true,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 1600,
    rollupOptions: { input: 'src/main.tsx' },
  },
});
