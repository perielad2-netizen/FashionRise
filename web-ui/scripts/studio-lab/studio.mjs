/** One phone-sized studio in a real browser, shared by the scripts that test it. */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { chromium, DEVICES, touchInput } from './browser.mjs'

const LAB = process.argv[2] || 'http://localhost:5180/studio-lab'
export const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-lab-'))
const errors = []
/** What the running step works with. */
export let context
export let page
export let touch

export async function open(device = DEVICES.phone) {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome-stable',
    args: ['--no-sandbox', '--remote-debugging-port=0'],
    acceptDownloads: true,
    ...device,
  })
  await visit()
}

export async function use(next) {
  page = next
  touch = await touchInput(next)
}

export async function visit() {
  const next = await context.newPage()
  next.on('pageerror', (e) => errors.push(e.message))
  next.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await next.goto(LAB)
  await next.getByRole('toolbar').or(next.getByRole('dialog', { name: 'Designs' })).first().waitFor()
  await settled(next)
  await use(next)
}

export const settled = (p = page) =>
  p.waitForFunction(() => ![...document.querySelectorAll('[role=status]')].some((e) => e.textContent.endsWith('…')))
export const button = (name, exact = true) => page.getByRole('button', { name, exact })
export const press = async (name, exact) => {
  await button(name, exact).first().click()
  await settled()
}
export const saved = () => page.waitForFunction(() => document.querySelector('header small')?.textContent === 'Saved')
export const line = (x0, y0, x1, y1, bend = 20, steps = 20) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    return { x: x0 + (x1 - x0) * t + Math.sin(t * Math.PI) * bend, y: y0 + (y1 - y0) * t }
  })
export const notice = (text) => page.getByRole('status').filter({ hasText: text }).waitFor()

/** Everything stored for one project, or the newest. */
export const stored = (name) =>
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
export const picture = () =>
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
export const difference = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])))

/** Saves a PNG and reads it back. `points` are places on the page whose color is wanted. */
export async function exported(name, points = {}, withCroquis = false) {
  await press('Export and tools')
  if (withCroquis) await page.getByRole('switch', { name: 'Include the croquis' }).click()
  const [download] = await Promise.all([page.waitForEvent('download'), press(name)])
  const bytes = fs.readFileSync(await download.path()).toString('base64')
  await settled()
  const info = await page.evaluate(async ({ data, points }) => {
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
    const colors = Object.fromEntries(
      Object.entries(points).map(([key, [x, y]]) => {
        const at = (Math.round(y) * image.width + Math.round(x)) * 4
        return [key, [...px.slice(at, at + 4)]]
      }),
    )
    return { width: image.width, height: image.height, corner: [...px.slice(0, 4)], painted, colors }
  }, { data: bytes, points })
  return { ...info, name: download.suggestedFilename() }
}

export async function run(steps) {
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
}
