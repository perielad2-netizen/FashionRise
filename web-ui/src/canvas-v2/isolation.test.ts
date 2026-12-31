import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(__dirname, '../..')

describe('Canvas 2.0 stays out of the production app', () => {
  it('is not imported by the production entry or studio workspace', () => {
    const files = [
      'src/main.tsx',
      'src/components/studio/DrawingCanvas.tsx',
      'src/shell/components/DrawingWorkspace.tsx',
    ]
    for (const file of files) {
      const text = readFileSync(resolve(root, file), 'utf8')
      expect(text).not.toMatch(/canvas-v2/)
    }
  })

  it('keeps the production build script unchanged', () => {
    const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    expect(pkg.scripts.build).toBe('tsc -b && vite build && node scripts/assert-sw-access-safe.mjs && node scripts/assert-prod-api-base.mjs && node scripts/assert-prod-vite-flags.mjs')
    expect(pkg.scripts['build:canvas-v2-preview']).toContain('vite.canvas-v2-preview.config.ts')
  })
})
