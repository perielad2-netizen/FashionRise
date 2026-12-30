/**
 * Drives the studio in a real browser: drawing, layers, croquis, saving, a killed
 * browser, two tabs, a full disk, rotation, full screen and export.
 *
 *   npm run dev:studio-lab -- --port 5180
 *   node scripts/studio-lab/acceptance.mjs [url]
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium, DEVICES, touchInput } from './browser.mjs'

const URL = process.argv[2] || 'http://localhost:5180/studio-lab'
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-lab-'))
const errors = []
let context
let page
let touch

async function open(device = DEVICES.phone) {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable',
    args: ['--no-sandbox', '--remote-debugging-port=0'],
    acceptDownloads: true,
    ...device,
  })
  page = await visit()
}

async function visit() {
  const next = await context.newPage()
  next.on('pageerror', (e) => errors.push(e.message))
  next.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await next.goto(URL)
  await next.getByRole('toolbar').or(next.getByRole('dialog', { name: 'Designs' })).first().waitFor()
  await settled(next)
  touch = await touchInput(next)
  return next
}

const settled = (p = page) =>
  p.waitForFunction(() => ![...document.querySelectorAll('[role=status]')].some((e) => e.textContent.endsWith('…')))
const button = (name, exact = true) => page.getByRole('button', { name, exact })
const press = async (name, exact) => {
  await button(name, exact).first().click()
  await settled()
}
const saved = () => page.waitForFunction(() => document.querySelector('header small')?.textContent === 'Saved')
const line = (x0, y0, x1, y1, bend = 20, steps = 20) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    return { x: x0 + (x1 - x0) * t + Math.sin(t * Math.PI) * bend, y: y0 + (y1 - y0) * t }
  })
const notice = (text) => page.getByRole('status').filter({ hasText: text }).waitFor()

/** Everything stored for one project, or the newest. */
const stored = (name) =>
  page.evaluate(async (wanted) => {
    const [{ name: db }] = (await indexedDB.databases()).filter((d) => d.name.startsWith('fashionrise-studio-lab:'))
    const get = (r) => new Promise((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))))
    const base = await get(indexedDB.open(db))
    const tx = base.transaction(['projects', 'strokes', 'assets', 'summaries'])
    const projects = await get(tx.objectStore('projects').getAll())
    const project = wanted ? projects.find((p) => p.name === wanted) : projects.sort((a, b) => b.updatedAt - a.updatedAt)[0]
    const range = IDBKeyRange.bound([project.id], [project.id, []])
    const strokes = await get(tx.objectStore('strokes').getAll(range))
    const assets = await get(tx.objectStore('assets').getAll(range))
    const summary = await get(tx.objectStore('summaries').get(project.id))
    base.close()
    return {
      project,
      projects: projects.length,
      preview: summary.preview?.slice(0, 22),
      assets: assets.length,
      strokes: strokes.map((s) => ({ id: s.id, brush: s.brush, samples: s.points.length / 4 })),
    }
  }, name)

/** What the page shows, as a coarse picture that can be compared between sessions. */
const picture = () =>
  page.evaluate(async () => {
    // Changes are drawn on the next frame.
    for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame)
    const source = document.querySelector('canvas[aria-label="Drawing canvas"]')
    const small = document.createElement('canvas')
    small.width = 60
    small.height = 130
    const ctx = small.getContext('2d')
    ctx.drawImage(source, 0, 0, 60, 130)
    return [...ctx.getImageData(0, 0, 60, 130).data]
  })
const difference = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))

async function exported(name) {
  await press('Export and tools')
  const [download] = await Promise.all([page.waitForEvent('download'), press(name)])
  const bytes = fs.readFileSync(await download.path()).toString('base64')
  await settled()
  const info = await page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const { data: px } = ctx.getImageData(0, 0, image.width, image.height)
    let painted = 0
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 0 && px[i] + px[i + 1] + px[i + 2] < 740) painted += 1
    return { width: image.width, height: image.height, corner: [...px.slice(0, 4)], painted }
  }, bytes)
  return { ...info, name: download.suggestedFilename() }
}

const steps = {
  async 'first visit offers a croquis and shows it on both sides'() {
    await open()
    await page.getByRole('dialog', { name: 'Croquis' }).waitFor()
    const blank = await picture()
    await press('Female standing')
    await press('Close')
    const front = await picture()
    assert.ok(difference(blank, front) > 15, 'croquis is visible')
    await press('Showing the front', false)
    assert.ok(difference(front, await picture()) > 5, 'the back view differs')
    await press('Showing the back', false)
    assert.ok(difference(front, await picture()) <= 1, 'the front is unchanged')
  },

  async 'every brush draws with a finger and is saved as editable strokes'() {
    let y = 290
    for (const brush of ['Graphite pencil', 'Technical fineliner', 'Pressure ink', 'Fashion marker', 'Soft charcoal', 'Soft airbrush']) {
      await press(await page.getByRole('toolbar').getByRole('button').first().getAttribute('aria-label'))
      await page.getByRole('radio', { name: new RegExp(brush) }).click()
      await press('Close')
      await touch.stroke(line(90, y, 300, y + 10))
      y += 45
    }
    await press('Eraser')
    await touch.stroke(line(195, 280, 195, 540))
    await saved()
    const { strokes, preview, project } = await stored()
    assert.deepEqual(
      strokes.map((s) => s.brush).sort(),
      ['airbrush', 'charcoal', 'eraser', 'fineliner', 'ink', 'marker', 'pencil'],
    )
    assert.ok(strokes.every((s) => s.samples > 10))
    assert.equal(preview, 'data:image/webp;base64')
    assert.equal(project.version, 1)
  },

  async 'saving never happens while a finger is drawing'() {
    const before = (await stored()).strokes.length
    const send = (type, touchPoints) => touch.cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await touch.stroke(line(100, 300, 280, 320))
    await send('touchStart', [{ x: 100, y: 400, id: 1 }])
    for (let i = 0; i < 30; i += 1) {
      await send('touchMove', [{ x: 100 + i * 5, y: 400, id: 1 }])
      await page.waitForTimeout(100)
    }
    assert.equal((await stored()).strokes.length, before, 'nothing was written mid-stroke')
    await send('touchEnd', [])
    await saved()
    assert.equal((await stored()).strokes.length, before + 2)
    await press('Undo')
    await press('Undo')
    await saved()
    assert.equal((await stored()).strokes.length, before, 'undone strokes leave the saved design')
  },

  async 'steady drawing without a pause is saved too'() {
    const before = (await stored()).strokes.length
    const until = Date.now() + 7000
    let drawn = 0
    while (Date.now() < until) {
      await touch.stroke(line(100, 300 + (drawn % 20) * 8, 200, 300 + (drawn % 20) * 8, 0, 6))
      drawn += 1
    }
    assert.ok((await stored()).strokes.length > before, 'some strokes are stored before any pause')
    for (; drawn > 0; drawn -= 1) await press('Undo')
    await saved()
    assert.equal((await stored()).strokes.length, before)
  },

  async 'layers: add, blend, clip, rename, lock, merge, and undo of one layer'() {
    await press('Layers')
    await press('Add layer')
    await page.getByRole('radio', { name: 'Multiply' }).click()
    await page.getByRole('switch', { name: 'Clip to layer below' }).click()
    await press('Rename layer')
    await page.getByLabel('Layer name').fill('Shading')
    await page.keyboard.press('Enter')
    await press('Close')
    await page.getByRole('toolbar').getByRole('button').first().click()
    await touch.stroke(line(120, 330, 280, 520))
    await press('Layers')
    await press('Lock Shading')
    await press('Close')
    await touch.stroke(line(120, 330, 280, 520))
    await notice('This layer is locked')
    await saved()
    let { project } = await stored()
    const [, top] = project.sides.front.layers
    assert.equal(project.sides.front.layers.length, 2)
    assert.deepEqual([top.name, top.blend, top.clipped, top.locked, top.items.length], ['Shading', 'multiply', true, true, 1])

    await press('Layers')
    await press('Unlock Shading')
    await press('Undo on this layer')
    await press('Redo on this layer')
    const before = await picture()
    await press('Merge down')
    assert.ok(difference(before, await picture()) <= 6, 'merging keeps the look')
    await press('Close')
    await saved()
    ;({ project } = await stored())
    assert.equal(project.sides.front.layers.length, 1)
    assert.equal(project.sides.front.layers[0].items.at(-1).type, 'group', 'merged strokes stay editable')
    await press('Undo')
    await saved()
    assert.equal((await stored()).project.sides.front.layers.length, 2)
  },

  async 'front and back keep their own artwork and history'() {
    const front = await picture()
    await press('Showing the front', false)
    assert.ok(await button('Undo').isDisabled(), 'the back has its own history')
    await touch.stroke(line(130, 300, 260, 480))
    const back = await picture()
    await press('Showing the back', false)
    assert.ok(difference(front, await picture()) <= 1)
    assert.ok(await button('Undo').isEnabled(), 'the front kept its history')
    await press('Showing the front', false)
    assert.ok(difference(back, await picture()) <= 1)
  },

  async 'a picture of your own goes behind one side only'() {
    await press('Croquis')
    const png = Buffer.from(
      await page.evaluate(() => {
        const c = document.createElement('canvas')
        c.width = 300
        c.height = 500
        const x = c.getContext('2d')
        x.fillStyle = '#2266cc'
        x.fillRect(0, 0, 300, 500)
        return c.toDataURL().split(',')[1]
      }),
      'base64',
    )
    await page.locator('input[type=file]').setInputFiles({ name: 'mood.png', mimeType: 'image/png', buffer: png })
    await page.getByRole('heading', { name: 'mood.png' }).waitFor()
    await settled()
    await page.locator('input[type=file]').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('no') })
    await notice('could not be opened')
    await press('Close')
    await saved()
    const { project, assets } = await stored()
    assert.equal(assets, 1)
    assert.equal(project.sides.back.reference.source.kind, 'import')
    assert.equal(project.sides.front.reference.source.id, 'female-straight')
  },

  async 'a killed browser loses nothing that was saved, and says so'() {
    const before = await picture()
    const { strokes } = await stored()
    // The profile path identifies this browser's processes and no others.
    spawnSync('pkill', ['-KILL', '-f', '--', `--user-data-dir=${profile}`])
    await context.close().catch(() => undefined)
    await open()
    await notice('Your drawing was recovered')
    assert.ok(difference(before, await picture()) <= 2, 'the same drawing is back')
    assert.equal((await stored()).strokes.length, strokes.length)
    await page.reload()
    await button('Undo').waitFor()
    await settled()
    assert.equal(await page.getByText('recovered').count(), 0, 'a normal reload is not a crash')
  },

  async 'leaving the page saves straight away'() {
    const before = (await stored()).strokes.length
    await touch.stroke(line(140, 320, 250, 420))
    await page.reload()
    await button('Undo').waitFor()
    await settled()
    assert.equal((await stored()).strokes.length, before + 1)
  },

  async 'a second tab cannot edit the same design, and deleting there leaves no unsaved page'() {
    const first = page
    page = await visit()
    await page.getByRole('dialog', { name: 'Designs' }).waitFor()
    await notice('open in another tab')
    await press('New design')
    await press(/Standard/)
    await press('Close')
    await saved()
    await press('Designs')
    await press('Delete Untitled design 2')
    await press('Delete')
    // The only other design is open in the first tab, so there is nothing to go back to.
    await page.getByRole('dialog', { name: 'Designs' }).waitFor()
    await notice('open in another tab')
    assert.equal(await button('Close').isVisible(), false, 'a design has to be chosen')
    await page.close()
    page = first
    touch = await touchInput(page)
  },

  async 'a dropped database connection is opened again'() {
    const before = (await stored()).strokes.length
    await page.evaluate(() => {
      const real = IDBDatabase.prototype.transaction
      IDBDatabase.prototype.transaction = function (...args) {
        IDBDatabase.prototype.transaction = real
        this.close()
        return real.apply(this, args)
      }
    })
    await touch.stroke(line(100, 500, 200, 520))
    await saved()
    assert.equal((await stored()).strokes.length, before + 1)
    await press('Undo')
    await saved()
  },

  async 'designs can be renamed, duplicated, created, reopened and deleted'() {
    const before = await picture()
    await press('Designs')
    await press('Rename Untitled design')
    await page.getByLabel('Design name').fill('Evening gown')
    await page.keyboard.press('Enter')
    await press('Duplicate Evening gown')
    await press('Open Evening gown copy')
    assert.ok(difference(before, await picture()) <= 2, 'the copy looks the same')
    await touch.stroke(line(100, 300, 280, 500))
    await saved()
    assert.equal((await stored('Evening gown copy')).strokes.length, (await stored('Evening gown')).strokes.length + 1)

    await press('Designs')
    await press('New design')
    await press(/Large/)
    await press('Close')
    await saved()
    assert.equal((await stored()).project.canvas.width, 3072)
    await press('Designs')
    await press('Delete Evening gown copy')
    await press('Delete')
    await press('Open Evening gown')
    assert.ok(difference(before, await picture()) <= 2)
    assert.equal((await stored()).projects, 2)
  },

  async 'a full disk is reported and can be retried'() {
    await page.evaluate(() => {
      window.realPut = IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('full', 'QuotaExceededError')
      }
    })
    await touch.stroke(line(100, 300, 200, 400))
    await page.getByRole('alert').filter({ hasText: 'no space left' }).waitFor()
    await page.evaluate(() => (IDBObjectStore.prototype.put = window.realPut))
    await press('Try again')
    await saved()
    assert.equal(await page.getByRole('alert').count(), 0)
  },

  async 'a design from a newer version is refused and left as it was'() {
    const change = (version) =>
      page.evaluate(async (to) => {
        const [{ name }] = (await indexedDB.databases()).filter((d) => d.name.startsWith('fashionrise-studio-lab:'))
        const get = (r) => new Promise((ok) => (r.onsuccess = () => ok(r.result)))
        const db = await get(indexedDB.open(name))
        const store = db.transaction('projects', 'readwrite').objectStore('projects')
        const project = (await get(store.getAll())).find((p) => p.name === 'Untitled design')
        const was = project.version
        if (to) store.put({ ...project, version: to, technical: { keep: 'me' } })
        db.close()
        return { was, technical: project.technical }
      }, version)
    await change(2)
    await press('Designs')
    await press('Open Untitled design')
    await notice('newer version')
    assert.equal((await change(1)).was, 2, 'untouched')
    await press('Open Untitled design')
    await touch.stroke(line(100, 300, 200, 400))
    await saved()
    assert.deepEqual((await change(0)).technical, { keep: 'me' }, 'unknown sections survive a save')
    await press('Designs')
    await press('Open Evening gown')
  },

  async 'two fingers turn and zoom the page, and it can be straightened'() {
    const upright = await picture()
    const a = 0.7
    await touch.pinch(
      [{ x: 120, y: 420 }, { x: 270, y: 420 }],
      [
        { x: 195 - 100 * Math.cos(a), y: 420 - 100 * Math.sin(a) },
        { x: 195 + 100 * Math.cos(a), y: 420 + 100 * Math.sin(a) },
      ],
    )
    await button('Straighten', false).waitFor()
    const { strokes } = await stored('Evening gown')
    await touch.stroke(line(150, 400, 250, 440, 0))
    await saved()
    assert.equal((await stored('Evening gown')).strokes.length, strokes.length + 1, 'drawing works while turned')
    await press('Undo')
    await press('Straighten', false)
    assert.ok(difference(upright, await picture()) <= 2)
  },

  async 'full screen leaves only a few tools and a clean way back'() {
    await press('Full screen')
    assert.equal(await page.getByRole('toolbar').getByRole('button').count(), 3)
    await touch.stroke(line(150, 500, 250, 520))
    await press('Undo')
    await press('Leave full screen')
    await button('Layers').waitFor()
  },

  async 'a sheet grows with a tap on its handle, and shrinks and closes when pulled down'() {
    const sheet = page.getByRole('dialog', { name: 'Layers' })
    const pull = async (distance) => {
      await page.waitForTimeout(300)
      const box = await sheet.boundingBox()
      const [x, y] = [box.x + box.width / 2, box.y + 12]
      await touch.stroke(line(x, y, x, y + distance))
    }
    await press('Layers')
    await pull(0)
    await button('Make panel smaller').waitFor()
    await pull(160)
    await button('Make panel larger').waitFor()
    await pull(160)
    await sheet.waitFor({ state: 'hidden' })
  },

  async 'export: white paper, transparent, and with the croquis only when asked'() {
    const paper = await exported('PNG on white paper')
    assert.deepEqual([paper.width, paper.height, ...paper.corner], [2048, 2732, 255, 255, 255, 255])
    assert.match(paper.name, /^Evening-gown-(front|back)\.png$/)
    const clear = await exported('PNG with transparent background')
    assert.deepEqual(clear.corner, [0, 0, 0, 0])
    await press('Export and tools')
    await page.getByRole('switch', { name: 'Include the croquis' }).click()
    const [download] = await Promise.all([page.waitForEvent('download'), press('PNG on white paper')])
    assert.ok(fs.statSync(await download.path()).size > 0)
  },

  async 'turning the phone keeps the drawing and moves the tools aside'() {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.waitForTimeout(300)
    const dock = await page.getByRole('toolbar').boundingBox()
    assert.ok(dock.height > dock.width && dock.x > 700, 'the dock stands at the side')
    assert.ok(dock.y >= 0 && dock.y + dock.height <= 390, 'the dock fits')
    await touch.stroke(line(380, 120, 460, 250))
    await saved()
    await press('Undo')
    await page.setViewportSize(DEVICES.phone.viewport)
  },
}

let failed = 0
for (const [name, step] of Object.entries(steps)) {
  try {
    await step()
    console.log(`ok    ${name}`)
  } catch (error) {
    failed += 1
    console.log(`FAIL  ${name}\n      ${String(error.message).split('\n').slice(0, 12).join('\n      ')}`)
    await page?.screenshot({ path: '/tmp/studio-lab-failure.png' }).catch(() => undefined)
    break
  }
}
if (errors.length > 0) console.log('page errors:', [...new Set(errors)])
await context.close()
fs.rmSync(profile, { recursive: true, force: true })
process.exit(failed || errors.length > 0 ? 1 : 0)
