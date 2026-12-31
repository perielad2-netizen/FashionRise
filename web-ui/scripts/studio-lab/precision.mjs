/** Phone touch checks for the private precision workflow. */
import assert from 'node:assert/strict'
import { DEVICES } from './browser.mjs'
import { button, difference, exported, line, open, page, picture, press, run, saved, stored, touch } from './studio.mjs'

const phone = { ...DEVICES.phone, viewport: { width: 360, height: 601 } }
const lens = () => page.getByTestId('precision-lens')
const send = (type, points = []) => touch.cdp.send('Input.dispatchTouchEvent', {
  type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })),
})
const brushes = () => page.getByRole('toolbar').getByRole('button').first().click()
const choose = name => page.getByRole('radio', { name: new RegExp('^' + name) }).click()
async function shot(name) {
  if (process.env.STUDIO_LAB_ARTIFACTS) {
    await page.screenshot({ path: process.env.STUDIO_LAB_ARTIFACTS + '/' + name + '.png', scale: 'css' })
  }
}

await run({
  async 'the dock starts in freehand with no shape panel'() {
    await open(phone)
    await press('Close')
    assert.equal(await button('Shapes and details').count(), 0)
    assert.ok(await page.getByRole('toolbar').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
    await brushes()
    await choose('Technical fineliner')
    await press('Close')
    await press('Precision pen')
    await send('touchStart', [[100, 290]])
    await send('touchMove', [[145, 292]])
    await lens().waitFor()
    await shot('precision')
    await send('touchStart', [[145, 292], [190, 290]])
    await lens().waitFor({ state: 'hidden' })
    await send('touchEnd')
    assert.equal(await button('Undo').isDisabled(), true)
  },
  async 'a held line snaps as a single stroke and a normal lift preserves the path'() {
    await send('touchStart', [[100, 290]])
    for (let x = 115; x <= 250; x += 15) await send('touchMove', [[x, 290 + (x % 2)]])
    await page.waitForTimeout(600)
    await send('touchEnd')
    await saved()
    const { strokes } = await stored()
    assert.equal(strokes.length, 1)
    assert.equal(strokes[0].samples, 2)
    await press('Undo')
    await press('Redo')
    await press('Precision pen')
    await touch.stroke(line(100, 305, 250, 305, 1))
    await saved()
    assert.ok((await stored()).strokes.some(s => s.samples > 2))
  },
  async 'buttons and pockets snap by holding, and moving again keeps the original gesture'() {
    const draw = async (points, resume = false) => {
      await send('touchStart', [points[0]])
      for (const point of points.slice(1)) await send('touchMove', [point])
      await page.waitForTimeout(600)
      if (resume) await send('touchMove', [[230, 260]])
      await send('touchEnd')
      await saved()
    }
    await press('Precision pen')
    const circle = Array.from({ length: 25 }, (_, i) => {
      const a = i * Math.PI / 12
      return [170 + 58 * Math.cos(a), 310 + 59 * Math.sin(a)]
    })
    await draw(circle)
    assert.ok((await stored()).strokes.some(s => s.samples === 65))
    await press('Undo')
    await draw([[120,250],[160,250],[220,250],[220,300],[220,350],[170,350],[120,350],[120,300],[120,250],[120,246]])
    assert.ok((await stored()).strokes.some(s => s.samples === 9))
    await press('Undo')
    await draw([[100,300],[140,301],[180,300],[225,301]], true)
    assert.ok((await stored()).strokes.some(s => s.samples === 5))
    await press('Undo')
    await press('Precision pen')
    // A small, imperfect nine-pixel loop with a gap, without using the loupe.
    await draw([[180,296],[184,297],[185,300],[183,303],[180,304],[176,303],[175,300],[177,297]])
    assert.ok((await stored()).strokes.some(s => s.samples === 65))
    await press('Undo')
  },
  async 'each detail is a single freehand stroke that survives reload and export'() {
    const ids = ['running', 'twin', 'zigzag', 'dots', 'lace', 'crystal', 'pearl', 'thread']
    let y = 140
    for (const name of ['Single stitch','Double stitch','Zigzag','Dotted seam','Flower lace','Rhinestones','Pearls','Embroidery']) {
      await brushes()
      await choose('Details')
      if (y === 140) await shot('details')
      await choose(name)
      await touch.stroke(line(85, y, 285, y + 4, 6))
      y += 40
    }
    await saved()
    const data = await stored()
    assert.equal(data.project.version, 4)
    assert.equal(data.strokes.length, ids.length + 2)
    for (const id of ids) assert.ok(data.strokes.some(s => s.brush === id))
    const before = await picture()
    await shot('strokes')
    await page.reload()
    await button('Undo').waitFor()
    await page.getByText('Saved', { exact: true }).waitFor()
    assert.ok(difference(before, await picture()) <= 2)
    const png = await exported('PNG with transparent background')
    assert.ok(png.painted > 500)
    assert.equal(png.corner[3], 0)
  },
  async 'one tap leaves a hollow circle, a drag makes a row and undo removes the row only'() {
    await brushes()
    await choose('Details')
    await choose('Small circles')
    const scale = 0.94 * phone.viewport.width / 2048
    const y = phone.viewport.height / 2 + (2048 - 1366) * scale
    await send('touchStart', [[180, y]])
    await send('touchEnd')
    await saved()
    const rings = async () => (await stored()).strokes.filter(s => s.brush === 'rings')
    assert.deepEqual((await rings()).map(s => s.samples), [1])
    await touch.stroke(line(100, 450, 260, 450, 0))
    await saved()
    assert.equal((await rings()).length, 2)
    await press('Undo')
    await saved()
    assert.deepEqual((await rings()).map(s => s.samples), [1])
    await press('Redo')
    await saved()
    assert.equal((await stored()).project.version, 5)
    await page.reload()
    await button('Undo').waitFor()
    await saved()
    assert.equal((await rings()).length, 2)
    const rowX = 1024 + (100 - 180) / scale
    const rowY = 1366 + (450 - phone.viewport.height / 2) / scale
    const { colors } = await exported('PNG with transparent background', {
      centre: [1024,2048], rim: [1034,2048], outside: [1039,2048],
      first: [rowX + 10, rowY], gap: [rowX + 18, rowY], second: [rowX + 47, rowY],
    })
    assert.equal(colors.centre[3], 0)
    assert.ok(colors.rim[3] > 200)
    assert.equal(colors.outside[3], 0)
    assert.ok(colors.first[3] > 160 && colors.second[3] > 160)
    assert.equal(colors.gap[3], 0)
  },
})
