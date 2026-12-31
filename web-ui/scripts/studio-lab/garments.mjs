/**
 * Colors and dresses a drawn outfit in a real browser: smart fill, garment regions,
 * fabrics, painting inside a garment, uploads, and rescuing damaged designs.
 *
 *   npm run dev:studio-lab -- --port 5180
 *   node scripts/studio-lab/garments.mjs [url]
 */
import assert from 'node:assert/strict'
import { DEVICES } from './browser.mjs'
import {
  button,
  difference,
  exported,
  notice,
  open,
  page,
  picture,
  press,
  run,
  saved,
  settled,
  stored,
  touch,
} from './studio.mjs'

const PAGE = { width: 2048, height: 2732 }
const SCREEN = DEVICES.phone.viewport
/** The room the garment panel leaves for the page: below the header, above 40% of the screen. */
const PANEL = { top: 62, height: SCREEN.height * 0.6 - 62 }

/** Where a point of the page is on the screen. The page is always fitted here. */
function onScreen([x, y], room = { top: 0, height: SCREEN.height }) {
  const scale = 0.94 * Math.min(SCREEN.width / PAGE.width, room.height / PAGE.height)
  return {
    x: (SCREEN.width - PAGE.width * scale) / 2 + x * scale,
    y: room.top + (room.height - PAGE.height * scale) / 2 + y * scale,
  }
}

function along(points, room) {
  const result = []
  points.slice(1).forEach((to, i) => {
    const from = points[i]
    const steps = Math.max(2, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 28))
    for (let s = 0; s < steps; s += 1) {
      result.push(onScreen([from[0] + ((to[0] - from[0]) * s) / steps, from[1] + ((to[1] - from[1]) * s) / steps], room))
    }
  })
  return [...result, onScreen(points.at(-1), room)]
}
const draw = (points) => touch.stroke(along(points))
const mirror = (points) => points.map(([x, y]) => [PAGE.width - x, y]).reverse()
const both = (points) => [...points, ...mirror(points), points[0]]

const BLOUSE = both([[958, 488], [838, 530], [764, 582], [746, 756], [728, 940], [829, 958], [852, 811], [884, 940], [880, 1000]])
const TROUSERS = both([[880, 1050], [815, 1130], [800, 1310], [838, 1677], [857, 1952], [894, 2300], [1004, 2300], [1004, 1952], [995, 1677], [1013, 1240]])
const SHOE = [[921, 2330], [907, 2505], [930, 2587], [1000, 2587], [1012, 2486], [1000, 2330], [921, 2330]]
const POCKET = [[850, 1330], [960, 1330], [960, 1480], [850, 1480], [850, 1330]]
/** Places that tell the garments, the skin and the openings apart. */
const PLACES = {
  blouse: [1090, 850],
  sleeve: [790, 800],
  leftLeg: [930, 1800],
  rightLeg: [1118, 1800],
  leftShoe: [960, 2460],
  rightShoe: [1088, 2460],
  waist: [1024, 1025],
  betweenLegs: [1024, 1900],
  face: [1024, 330],
  paper: [300, 1500],
}
const OUTLINE = { shoulder: [838, 530], hip: [800, 1310], ankle: [950, 2300] }

const tap = async (point) => {
  await touch.stroke([onScreen(point, PANEL)])
  await found()
}
const found = async () => {
  await page.waitForFunction(() => !document.querySelector('h2')?.textContent.startsWith('Finding'))
  await settled()
}
const tab = (name) => page.getByRole('radio', { name, exact: true }).click()
const option = tab
const color = (name) => page.getByRole('region', { name: 'Garments' }).getByRole('button', { name, exact: true }).click()
const slide = (name, value) => page.getByRole('slider', { name }).fill(String(value))
const front = async (name) => (await stored(name)).project.sides.front
const isBlue = ([r, g, b, a]) => a === 255 && b > r + 40 && b > g + 20
const isRed = ([r, g, b, a]) => a === 255 && r > g + 90 && r > b + 90
const isClear = ([, , , a]) => a === 0
const CLEAR = 'PNG with transparent background'
const PAPER = 'PNG on white paper'

/** Changes the database behind the studio's back, like a failing disk would. */
const damage = (what) =>
  page.evaluate(async (kind) => {
    const [{ name }] = (await indexedDB.databases()).filter((d) => d.name.startsWith('fashionrise-studio-lab:'))
    const get = (r) => new Promise((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))))
    const db = await get(indexedDB.open(name))
    const tx = db.transaction(['projects', 'strokes'], 'readwrite')
    const project = (await get(tx.objectStore('projects').getAll())).find((p) => p.name === 'Outfit')
    if (kind === 'stroke') {
      const range = IDBKeyRange.bound([project.id], [project.id, []])
      tx.objectStore('strokes').delete((await get(tx.objectStore('strokes').getAllKeys(range)))[0])
    } else tx.objectStore('projects').put({ ...project, sides: { front: 'broken' } })
    await new Promise((ok) => (tx.oncomplete = ok))
    db.close()
  }, what)

/** Fabrics are made in the background, so a design opens before they show. */
async function shows(expected) {
  let off
  for (let i = 0; i < 25; i += 1) {
    off = difference(expected, await picture())
    if (off <= 2) return
    await page.waitForTimeout(200)
  }
  assert.fail(`the picture differs by ${off}`)
}

let regionIds
let redLook

const steps = {
  async 'a designer draws a blouse, trousers and shoes on a croquis'() {
    await open()
    await press('Female standing')
    await press('Close')
    await draw(BLOUSE)
    await draw(TROUSERS)
    await draw(SHOE)
    await draw(mirror(SHOE))
    // Folds, on a layer of their own.
    await press('Layers')
    await press('Add layer')
    await press('Close')
    await draw([[880, 1560], [900, 1700], [890, 1900]])
    await draw([[1150, 1300], [1130, 1500], [1150, 1750]])
    await saved()
    assert.equal((await stored()).project.version, 1, 'without garments the format older builds read is kept')
  },

  async 'blue blouse, red trousers and shoes, one tap each'() {
    await press('Fill garments')
    await color('Navy')
    const before = await picture()
    await tap(PLACES.blouse)
    assert.ok(difference(before, await picture()) > 40, 'the fill is shown before it is applied')
    await saved()
    assert.equal((await front()).regions?.length ?? 0, 0, 'nothing is stored before it is applied')
    await press('Apply')
    await page.getByRole('radio', { name: 'Fabric', exact: true }).waitFor()
    await page.getByRole('heading', { name: 'Garment 1' }).waitFor()
    assert.equal(await button('Done').count(), 1, 'the panel stays open on the new garment')
    await press('New garment')
    await color('Scarlet')
    await tap(PLACES.leftLeg)
    await press('Apply')
    await press('New garment')
    await color('Camel')
    await tap(PLACES.leftShoe)
    await tap(PLACES.rightShoe)
    await press('Apply')
    await press('Done')
    await saved()

    const { colors } = await exported(CLEAR, PLACES)
    assert.ok(isBlue(colors.blouse) && isBlue(colors.sleeve), `blouse ${colors.blouse}, sleeve ${colors.sleeve}`)
    assert.ok(isRed(colors.leftLeg) && isRed(colors.rightLeg), `legs ${colors.leftLeg}, ${colors.rightLeg}`)
    assert.equal(colors.leftShoe[3], 255)
    assert.equal(colors.rightShoe[3], 255)
    for (const open of ['waist', 'betweenLegs', 'face', 'paper']) assert.ok(isClear(colors[open]), `${open} is clear`)

    const { regions, layers } = await front()
    assert.equal(regions.length, 3)
    assert.equal(layers.filter((l) => l.fill).length, 3, 'every garment has a layer of its own')
    assert.equal((await stored()).project.version, 2)
    regionIds = regions.map((r) => r.id)
  },

  async 'a garment is recolored on its own, in one undo step'() {
    const before = await picture()
    await press('Fill garments')
    await tap(PLACES.blouse)
    await color('Emerald')
    await press('Done')
    const { colors } = await exported(CLEAR, PLACES)
    assert.ok(colors.blouse[1] > colors.blouse[0] + 30, `blouse is green: ${colors.blouse}`)
    assert.ok(isRed(colors.leftLeg), 'the trousers kept their color')
    await press('Undo')
    assert.ok(difference(before, await picture()) <= 1)
  },

  async 'red trousers become denim with an adjusted pattern, under the same lines'() {
    redLook = await picture()
    const red = await exported(CLEAR, { ...PLACES, ...OUTLINE })
    await press('Fill garments')
    await tap(PLACES.leftLeg)
    await tab('Fabric')
    await press('Denim')
    await slide('Pattern size', 1)
    await slide('Turn', 45)
    await press('Move pattern')
    await touch.stroke(along([PLACES.leftLeg, [1100, 1600]], PANEL))
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/denim.png` })
    await press('Done')
    await saved()
    const denim = await exported(CLEAR, { ...PLACES, ...OUTLINE })
    assert.ok(denim.colors.leftLeg[2] > denim.colors.leftLeg[0], `denim is blue: ${denim.colors.leftLeg}`)
    for (const place of Object.keys(OUTLINE)) {
      assert.ok(denim.colors[place][0] < 60, `${place} still has its line: ${denim.colors[place]}`)
      assert.deepEqual(denim.colors[place], red.colors[place])
    }
    for (const place of ['blouse', 'waist', 'betweenLegs', 'face']) {
      assert.deepEqual(denim.colors[place], red.colors[place], `${place} did not change`)
    }
    const fill = (await front()).layers.find((l) => l.regionId === regionIds[1] && l.fill).fill
    assert.deepEqual([fill.fabric.source.id, fill.fabric.scale, fill.fabric.angle], ['denim', 2, 45])
    assert.ok(Math.abs(fill.fabric.x - 1024) > 100, 'the pattern moved with the finger')
  },

  async 'undo and redo go through the whole change'() {
    const denim = await picture()
    let undone = 0
    for (; difference(redLook, await picture()) > 1; undone += 1) {
      assert.ok(undone < 6, 'undo reaches the red trousers')
      await press('Undo')
    }
    assert.ok(undone > 1, 'choosing and adjusting are separate steps')
    for (; undone > 0; undone -= 1) await press('Redo')
    assert.ok(difference(denim, await picture()) <= 1)
  },

  async 'the outfit is the same after saving and reopening, and stays editable'() {
    const before = await picture()
    const file = await exported(CLEAR, PLACES)
    await saved()
    await page.reload()
    await button('Undo').waitFor()
    await settled()
    await shows(before)
    const again = await exported(CLEAR, PLACES)
    assert.equal(again.painted, file.painted, 'the exported picture is the same')
    assert.deepEqual((await front()).regions.map((r) => r.id), regionIds, 'garments keep their identity')
    await press('Fill garments')
    await tap(PLACES.leftLeg)
    await tab('Garment')
    await press('Trousers')
    await page.getByLabel('Material').fill('100% cotton denim')
    await page.keyboard.press('Enter')
    await press('Done')
    await saved()
    const trousers = (await front()).regions[1]
    assert.deepEqual([trousers.id, trousers.name, trousers.material.note], [regionIds[1], 'Trousers', '100% cotton denim'])
  },

  async 'export with and without the croquis'() {
    const without = await exported(PAPER, PLACES)
    const withIt = await exported(PAPER, PLACES, true)
    assert.ok(withIt.painted > without.painted + 1000, 'the croquis is there only when asked')
    assert.deepEqual(without.colors.face, [255, 255, 255, 255])
    assert.deepEqual(withIt.colors.blouse, without.colors.blouse, 'clothes cover the figure')
  },

  async 'a pocket on the trousers becomes a garment of its own'() {
    await press('Layers')
    await page.getByRole('dialog', { name: 'Layers' }).getByRole('button', { name: /^Layer 2/ }).first().click()
    await press('Close')
    await draw(POCKET)
    await press('Fill garments')
    if (await button('New garment').isVisible()) await press('New garment')
    else {
      await tap(PLACES.leftLeg)
      await press('New garment')
    }
    await color('Gold')
    await tap([905, 1405])
    await press('Apply')
    await press('Done')
    await saved()
    const { colors } = await exported(CLEAR, { pocket: [930, 1440], leg: PLACES.leftLeg })
    assert.ok(colors.pocket[0] > 150 && colors.pocket[2] < 120, `pocket is gold: ${colors.pocket}`)
    assert.ok(colors.leg[2] > colors.leg[0], 'the leg is still denim')
    assert.equal((await front()).regions.length, 4)
    await press('Undo')
    await press('Undo')
  },

  async 'the page around an outfit is never filled by accident'() {
    await press('Fill garments')
    const before = await picture()
    await tap(PLACES.paper)
    await page.getByRole('alert').filter({ hasText: 'open' }).waitFor()
    assert.ok(await button('Apply').isDisabled())
    assert.ok(difference(before, await picture()) <= 1, 'no color ran over the page')
    await press('Cancel changes')
    await tap(PLACES.blouse)
    await page.getByRole('heading', { name: 'Garment 1' }).waitFor()
  },

  async 'draw around an area, add to it, cut a hole, and take steps back'() {
    if (await button('New garment').isVisible()) await press('New garment')
    await option('Draw around')
    await color('Gold')
    const circle = (x, y, r) => Array.from({ length: 41 }, (_, i) => [x + r * Math.cos((i / 20) * Math.PI), y + r * Math.sin((i / 20) * Math.PI)])
    const around = async (...c) => {
      await touch.stroke(along(circle(...c), PANEL))
      await found()
    }
    await around(1650, 700, 200)
    await around(1650, 1000, 200)
    await option('Remove')
    await around(1650, 700, 90)
    await around(1650, 1000, 60)
    await press('Undo')
    await press('Apply')
    await press('Done')
    await saved()
    const { colors } = await exported(CLEAR, { hole: [1650, 700], ring: [1650, 560], lower: [1650, 1000], outside: [1900, 850] })
    assert.ok(isClear(colors.hole) && isClear(colors.outside), 'the hole is an opening')
    assert.ok(colors.ring[3] === 255 && colors.lower[3] === 255, 'both circles are filled, and undo gave the second hole back')
  },

  async 'painting inside a garment stays inside it'() {
    await press('Fill garments')
    await tap([1650, 1000])
    await tab('Garment')
    await press('Paint inside')
    await page.getByText('Painting inside Garment').waitFor()
    await draw([[1300, 1000], [1950, 1000]])
    await saved()
    const { colors } = await exported(CLEAR, { inside: [1600, 1000], left: [1380, 1000], right: [1900, 1000] })
    assert.ok(colors.inside[0] < 90, `the stroke shows: ${colors.inside}`)
    assert.ok(isClear(colors.left) && isClear(colors.right), 'and ends at the edge')
    await page.getByText('Painting inside Garment').click()
    await draw([[1300, 1200], [1950, 1200]])
    await saved()
    assert.equal((await exported(CLEAR, { out: [1380, 1200] })).colors.out[3], 255, 'afterwards drawing is free again')
    await press('Undo')
  },

  async 'an uploaded fabric is kept with the design'() {
    const png = Buffer.from(
      await page.evaluate(() => {
        const c = document.createElement('canvas')
        c.width = 200
        c.height = 160
        const x = c.getContext('2d')
        for (let i = 0; i < 10; i += 1) {
          x.fillStyle = i % 2 ? '#0a8a4a' : '#f4e9c8'
          x.fillRect(i * 20, 0, 20, 160)
        }
        return c.toDataURL().split(',')[1]
      }),
      'base64',
    )
    const { leftLeg, waist, face, paper, betweenLegs } = PLACES
    const around = { leftLeg, waist, face, paper, betweenLegs }
    const colors = (await exported(CLEAR, around)).colors
    await press('Fill garments')
    await tap(PLACES.blouse)
    await tab('Fabric')
    await page.getByLabel('Fabric picture').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('no') })
    await notice('could not be opened')
    await page.getByLabel('Fabric picture').setInputFiles({ name: 'stripes.png', mimeType: 'image/png', buffer: png })
    await page.getByRole('slider', { name: 'Pattern size' }).waitFor()
    await settled()
    await press('Done')
    await saved()
    const before = await picture()
    assert.deepEqual((await exported(CLEAR, around)).colors, colors, 'everything around the blouse is untouched')
    assert.equal((await stored()).assets, 1 + 1, 'the picture and the backup of the last opened version')
    await page.reload()
    await button('Undo').waitFor()
    await settled()
    await shows(before)
  },

  async 'a merge that would change blended colors is refused and explained'() {
    await press('Layers')
    await press('Add layer')
    await page.getByRole('radio', { name: 'Multiply' }).click()
    await press('Close')
    await draw([[750, 700], [1300, 720]])
    const before = await picture()
    const { layers } = await front()
    await press('Layers')
    await press('Merge down')
    await page.getByRole('status').filter({ hasText: /merg|look|chang/i }).first().waitFor()
    await press('Close')
    await saved()
    assert.ok(difference(before, await picture()) <= 1, 'the drawing looks the same')
    assert.ok((await front()).layers.length >= layers.length, 'no layer is gone')
  },

  async 'a design with a lost stroke continues as a copy, and the original is left alone'() {
    await press('Designs')
    await press('Rename Untitled design')
    await page.getByLabel('Design name').fill('Outfit')
    await page.keyboard.press('Enter')
    await press('New design')
    await press(/Standard/)
    await press('Close')
    await saved()
    await damage('stroke')
    const before = JSON.stringify((await stored('Outfit')).project)
    await press('Designs')
    await press('Open Outfit')
    await notice('1 stroke could not be read')
    await page.locator('header').getByText('Outfit (recovered)').waitFor()
    await draw([[300, 300], [600, 400]])
    await saved()
    assert.equal(JSON.stringify((await stored('Outfit')).project), before, 'the original was not written to')
    const copy = await stored('Outfit (recovered)')
    assert.ok(copy.strokes.length > 0)
    assert.equal(copy.project.sides.front.regions.length, (await front('Outfit')).regions.length, 'garments came along')

    await press('Designs')
    await press('Open Outfit')
    await notice('recovered copy was opened instead')
    assert.equal((await stored()).projects, 3, 'no second copy')
  },

  async 'a design whose description is broken opens from its backup'() {
    await press('Designs')
    await press('Open Untitled design')
    await press('Designs')
    await press('Delete Outfit (recovered)')
    await press('Delete')
    // The backup needs the lost stroke too, so this counts as a rescue of both kinds.
    await damage('manifest')
    await press('Open Outfit')
    await notice('This is a recovered copy')
    assert.ok((await front('Outfit (recovered)')).regions.length > 0)
    assert.equal((await stored('Outfit')).project.sides.front, 'broken', 'the original was not written to')
  },
}

await run(steps)
