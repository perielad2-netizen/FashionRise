import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))

/** The lab may load nothing outside /studio-lab, so it gets its own copy of the croquis. */
const croquis: Plugin = {
  name: 'studio-lab-croquis',
  generateBundle() {
    for (const folder of ['models/library', 'assets/ui/models/library']) {
      const from = path.join(root, 'public', folder)
      for (const file of fs.readdirSync(from).filter((f) => f.endsWith('.png'))) {
        const source = fs.readFileSync(path.join(from, file))
        this.emitFile({ type: 'asset', fileName: `${folder}/${file}`, source })
      }
    }
  },
}

/**
 * Private Studio Lab preview, kept apart from the FashionRise build on purpose: its own
 * entry, its own output folder and no service worker. See deploy/studio-lab/README.md.
 */
export default defineConfig({
  root: path.join(root, 'src/studio-lab/preview'),
  base: '/studio-lab/',
  publicDir: false,
  plugins: [react(), croquis],
  resolve: { alias: { '@': path.join(root, 'src') } },
  define: {
    'import.meta.env.VITE_BUILD_SHA': JSON.stringify(
      execSync('git rev-parse HEAD', { cwd: root, encoding: 'utf8' }).trim(),
    ),
  },
  build: { outDir: path.join(root, 'dist-studio-lab'), emptyOutDir: true },
})
