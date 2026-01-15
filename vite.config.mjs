import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const repoName = 'service-templates'

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? `/${repoName}/` : '/',
  plugins: [vue()],
  build: {
    outDir: 'docs',
  },
}))
