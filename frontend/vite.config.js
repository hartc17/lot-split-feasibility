import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/static/',
  build: {
    outDir: '../app/static',
    emptyOutDir: true,
  },
  server: {
    fs: { allow: ['..'] }, // the sample parcel lives in the repo's data/ folder
    proxy: {
      '/v1': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
});
