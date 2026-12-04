import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // 개발 중에는 Vite(5173)가 온라인 대전 통신을 Node 서버(3000)로 넘겨준다
    proxy: {
      '/socket.io': { target: 'http://localhost:3000', ws: true },
    },
  },
});
