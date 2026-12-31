/**
 * Phase 1B.2 in a phone-sized browser: Apply keeps the garment open, shapes and
 * fashion details stay editable after save, and the 360×601 layout stays usable.
 *
 *   npm run dev:studio-lab -- --port 5180
 *   node scripts/studio-lab/shapes.mjs [url]
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { DEVICES } from './browser.mjs'
import { button, open, page, press, run, saved, settled, stored, touch } from './studio.mjs'

const PHONE = DEVICES.phone
const PAGE = { width: 2048, height: 2732 }
const SCREEN = PHONE.viewport
const PANEL = { top: 62, height: SCREEN.height * 0.6 - 62 }
const ART = process.env.STUDIO_LAB_ARTIFACTS || '/tmp/studio-lab-artifacts'

function onScreen([x, y], room = { top: 0, height: SCREEN.height }) {
  const scale = 0.94 * Math.min(SCREEN.width / PAGE.width, room.height / PAGE.height)
  return {
    x: (SCREEN.width - PAGE.width * scale) / 2 + x * scale,
    y: room.top + (room.height - PAGE.height * scale) / 2 + y * scale,
  }
}

async function openRoom() {
  const panel = page.getByRole('heading', { name: /^(Shapes and details|Selection)$/ })
  if ((await panel.count()) === 0) return { top: 0, height: SCREEN.height }
  const box = await panel.locator('xpath=ancestor::section[1]').boundingBox()
  if (!box) return { top: 0, height: SCREEN.height }
  return { top: 62, height: Math.max(120, box.y - 62) }
}

async function drag(from, to) {
  const room = await openRoom()
  const a = onScreen(from, room)
  const b = onScreen(to, room)
  await touch.stroke([a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b])
  await settled()
}

async function tapPage(point) {
  const room = await openRoom()
  await touch.stroke([onScreen(point, room)])
  await settled()
}

async function shot(name) {
  fs.mkdirSync(ART, { recursive: true })
  await page.screenshot({ path: `${ART}/${name}.png` })
}

const steps = {
  async 'Apply leaves the new garment open for colour and fabric'() {
    await open(PHONE)
    await press('Female standing')
    await press('Close')
    const blouse = [
      [958, 488],
      [838, 530],
      [764, 582],
      [746, 756],
      [728, 940],
      [829, 958],
      [852, 811],
      [884, 940],
      [880, 1000],
      [1168, 1000],
      [1164, 940],
      [1196, 811],
      [1219, 958],
      [1320, 940],
      [1302, 756],
      [1284, 582],
      [1210, 530],
      [1090, 488],
      [958, 488],
    ]
    const points = []
    for (let i = 1; i < blouse.length; i += 1) {
      const from = blouse[i - 1]
      const to = blouse[i]
      for (let s = 0; s < 4; s += 1) {
        points.push(onScreen([from[0] + ((to[0] - from[0]) * s) / 4, from[1] + ((to[1] - from[1]) * s) / 4]))
      }
    }
    points.push(onScreen(blouse.at(-1)))
    await touch.stroke(points)
    await press('Fill garments')
    await touch.stroke([onScreen([1024, 780], PANEL)])
    await page.waitForFunction(() => !document.querySelector('h2')?.textContent.startsWith('Finding'))
    await press('Apply')
    await page.getByRole('heading', { name: 'Garment 1' }).waitFor()
    await page.getByRole('radio', { name: 'Fabric', exact: true }).waitFor()
    await page.getByRole('radio', { name: 'Color', exact: true }).waitFor()
    const done = await button('Done').boundingBox()
    const applyGone = (await button('Apply').count()) === 0
    assert.ok(applyGone && done && done.x < 80, 'Done is on the left, away from where Apply was')
    await press('Hide settings')
    await page.getByRole('heading', { name: 'Garment 1' }).waitFor()
    await shot('1b2-apply-keeps-garment')
    await press('Show settings')
    await press('Done')
  },

  async 'shapes, a button row and a pocket stay editable after save'() {
    await press('Export and tools')
    await press('Shapes and details')
    await press('Square')
    await drag([700, 1080], [980, 1260])
    await page.getByRole('heading', { name: 'Selection' }).waitFor()
    await press('Duplicate')
    await press('Export and tools')
    await press('Shapes and details')
    await press('Button row')
    await tapPage([900, 700])
    await tapPage([1040, 860])
    await page.getByRole('heading', { name: 'Selection' }).waitFor()
    await page.getByRole('slider', { name: 'Size', exact: true }).waitFor()
    await press('Export and tools')
    await press('Shapes and details')
    await press('Pocket')
    await press('Jeans')
    await drag([860, 1280], [1040, 1460])
    await press('Export and tools')
    await press('Shapes and details')
    await press('Stitch')
    await tapPage([880, 1260])
    await tapPage([1020, 1260])
    await tapPage([1020, 1440])
    await press('Finish')
    await saved()
    const savedProject = (await stored()).project
    assert.equal(savedProject.version, 3, 'shapes raise the saved format')
    const items = savedProject.sides.front.layers.flatMap((layer) => layer.items)
    const shapes = items.filter((item) => item.type === 'shape')
    assert.ok(shapes.length >= 4, `expected shapes, found ${shapes.length}`)
    assert.ok(shapes.some((s) => s.detail?.role === 'buttonRow' && s.detail.count === 4))
    assert.ok(shapes.some((s) => s.detail?.pocket === 'jeans'))
    assert.ok(shapes.some((s) => s.detail?.stitch === 'double'))
    await shot('1b2-shapes-and-details')
    await page.reload()
    await page.getByRole('toolbar').waitFor()
    await settled()
    const again = (await stored()).project.sides.front.layers.flatMap((layer) => layer.items)
    assert.equal(
      again.filter((item) => item.type === 'shape').length,
      shapes.length,
      'every shape comes back after reload',
    )
    await press('Export and tools')
    await press('Select')
    await tapPage([840, 1170])
    await page.getByRole('heading', { name: 'Selection' }).waitFor()
    await shot('1b2-selection-360')
  },

  async 'the tool dock still fits a 360 pixel phone'() {
    await page.setViewportSize({ width: 360, height: 601 })
    await page.waitForTimeout(300)
    const narrow = await page.getByRole('toolbar', { name: 'Drawing tools' }).boundingBox()
    assert.ok(narrow && narrow.x >= 0 && narrow.x + narrow.width <= 361, `dock at 360 is ${JSON.stringify(narrow)}`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
    assert.ok(overflow, 'the page does not scroll sideways')
    await shot('1b2-layout-360')
  },
}

await run(steps)
