import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    // Rapier3D WASM 패키지는 사전 번들링에서 제외하여 초기화 안정성 확보
    exclude: ['@dimforge/rapier3d-compat'],
  },
});
