import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Tên web: sửa ở brand.json rồi chạy lại client và server
const { name: appName } = JSON.parse(readFileSync(new URL('../brand.json', import.meta.url), 'utf8'));

export default defineConfig({
  plugins: [react(), tailwindcss(), { name: 'app-name', transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', appName) }],
  define: { __APP_NAME__: JSON.stringify(appName) },
  build: {
    rollupOptions: {
      output: {
        // three.js và React ít đổi, tách riêng để trình duyệt giữ trong bộ đệm. Các thư viện còn lại (R3F, drei...)
        // để Vite tự chia theo trang dùng chúng, nhờ vậy trang không có 3D không phải tải phần 3D.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\/]node_modules[\/]three[\/]/.test(id)) return 'three';
          if (/[\/]node_modules[\/](react|react-dom|react-router|scheduler)[\/]/.test(id)) return 'react';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    // Gọi /api từ trình duyệt sẽ được chuyển tới server Express
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});
