import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Regression lock for Android Testers finding #1 (status bar overlap).
 * Keep Capacitor overlay + CSS floor; do not reintroduce EdgeToEdge double-inset.
 */
describe('Android status bar safe-top (tester feedback #1)', () => {
  const root = resolve(__dirname, '../..')

  it('keeps Android status-top floor and shell padding on --fr-safe-top', () => {
    const tokens = readFileSync(resolve(root, 'src/shell/shellTokens.css'), 'utf8')
    expect(tokens).toMatch(/--fr-safe-top:\s*max\(env\(safe-area-inset-top/)
    expect(tokens).toMatch(/html\.fr-native-android\s*\{[^}]*--fr-status-top-floor:\s*32px/s)

    const shellCss = readFileSync(
      resolve(root, 'src/shell/components/FashionRiseAppShell.module.css'),
      'utf8',
    )
    expect(shellCss).toMatch(/padding:\s*var\(--fr-safe-top/)

    const bootstrap = readFileSync(
      resolve(root, 'src/services/native/bootstrap.ts'),
      'utf8',
    )
    expect(bootstrap).toMatch(/setOverlaysWebView\(\{\s*overlay:\s*true\s*\}/)
    expect(bootstrap).toMatch(/fr-native-\$\{platform\}/)
    expect(bootstrap).toMatch(/requestAndroidRootExitConfirm/)

    const mainActivity = readFileSync(
      resolve(root, 'android/app/src/main/java/app/fashionrise/studio/MainActivity.java'),
      'utf8',
    )
    expect(mainActivity).toMatch(/Do not call EdgeToEdge\.enable/)
    expect(mainActivity).not.toMatch(/import\s+.*EdgeToEdge/)
  })
})


