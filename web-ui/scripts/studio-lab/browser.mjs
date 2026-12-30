/** Shared browser helpers for the Studio Lab scripts. Uses real CDP touch input. */
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
export const { chromium } = require(
  process.env.PLAYWRIGHT_CORE || '/tmp/webv1-qa/node_modules/playwright-core',
)

export const DEVICES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tabletLandscape: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
}

export function launch() {
  return chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable',
    args: ['--no-sandbox'],
  })
}

export async function touchInput(page) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  return {
    cdp,
    async stroke(points) {
      await send('touchStart', [{ ...points[0], id: 1 }])
      for (const p of points.slice(1)) await send('touchMove', [{ ...p, id: 1 }])
      await send('touchEnd', [])
    },
    async pinch(from, to, steps = 12) {
      const at = (t) =>
        from.map((p, i) => ({
          x: p.x + (to[i].x - p.x) * t,
          y: p.y + (to[i].y - p.y) * t,
          id: i + 1,
        }))
      await send('touchStart', [at(0)[0]])
      await send('touchStart', at(0))
      for (let i = 1; i <= steps; i += 1) await send('touchMove', at(i / steps))
      await send('touchEnd', [])
    },
  }
}
