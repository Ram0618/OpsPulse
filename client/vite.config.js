import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  plugins: [tailwindcss()],
  server: { proxy: { '/api': 'http://localhost:' + (process.env.PORT || 3001) } },
});
