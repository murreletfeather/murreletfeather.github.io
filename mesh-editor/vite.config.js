import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 用户页面仓库 (murreletfeather.github.io) 部署在根路径，base 保持 '/'
  base: '/',
})
