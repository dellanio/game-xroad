import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build` makes the normal site in dist/. `vite build --mode single` packs everything into one HTML file.
export default defineConfig(({ mode }) => ({
  base: './',
  build: { target: 'esnext', chunkSizeWarningLimit: 5000, outDir: mode === 'single' ? 'dist-single' : 'dist', ...(mode === 'single' ? { assetsInlineLimit: 1e8 } : {}) },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
}));
