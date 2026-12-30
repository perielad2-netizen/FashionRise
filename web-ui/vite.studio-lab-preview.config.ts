import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))

/**
 * Private Studio Lab preview, kept apart from the FashionRise build on purpose: its own
 * entry, its own output folder and no service worker. See deploy/studio-lab/README.md.
 */
export default defineConfig({
  root: path.join(root, 'src/studio-lab/preview'),
  base: '/studio-lab/',
  publicDir: false,
  plugins: [react()],
  resolve: { alias: { '@': path.join(root, 'src') } },
  define: {
    'import.meta.env.VITE_BUILD_SHA': JSON.stringify(
      execSync('git rev-parse HEAD', { cwd: root, encoding: 'utf8' }).trim(),
    ),
  },
  build: { outDir: path.join(root, 'dist-studio-lab'), emptyOutDir: true },
})
