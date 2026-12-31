import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))
const PREFIX = '/canvas-v2'

/** Preview CSP allows only this origin path, so croquis and fabric tiles are copied in. */
const previewAssets: Plugin = {
  name: 'canvas-v2-assets',
  transform(code, id) {
    if (id.includes('node_modules') || id.includes('canvas-v2/preview')) return null
    if (!code.includes('/fabrics/') && !code.includes('/models/') && !code.includes('/assets/ui/models/')) return null
    return code
      .replaceAll('/assets/ui/models/', `${PREFIX}/assets/ui/models/`)
      .replace(/(^|[^A-Za-z0-9_-])\/fabrics\//g, `$1${PREFIX}/fabrics/`)
      .replace(/(^|[^A-Za-z0-9_-])\/models\//g, `$1${PREFIX}/models/`)
  },
  generateBundle() {
    const copy = (folder: string, suffix: string) => {
      const from = path.join(root, 'public', folder)
      if (!fs.existsSync(from)) return
      for (const file of fs.readdirSync(from).filter((name) => name.endsWith(suffix))) {
        this.emitFile({ type: 'asset', fileName: `${folder}/${file}`, source: fs.readFileSync(path.join(from, file)) })
      }
    }
    copy('models/library', '.png')
    copy('models', '.png')
    copy('assets/ui/models/library', '.png')
    copy('fabrics/defaults', '.png')
  },
}

export default defineConfig({
  root: path.join(root, 'src/canvas-v2/preview'),
  base: `${PREFIX}/`,
  publicDir: false,
  plugins: [react(), previewAssets],
  resolve: { alias: { '@': path.join(root, 'src') } },
  define: {
    'import.meta.env.VITE_BUILD_SHA': JSON.stringify(
      execSync('git rev-parse HEAD', { cwd: root, encoding: 'utf8' }).trim(),
    ),
  },
  build: {
    outDir: path.join(root, 'dist-canvas-v2'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.join(root, 'src/canvas-v2/preview/index.html'),
        baseline: path.join(root, 'src/canvas-v2/preview/baseline.html'),
      },
    },
  },
  server: { port: 5178, host: true },
})
