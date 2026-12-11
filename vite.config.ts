import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Vite 构建配置：启用 React 与 Tailwind CSS v4 插件，使用相对路径以兼容 GitHub Pages 和 Vercel 部署
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
});
