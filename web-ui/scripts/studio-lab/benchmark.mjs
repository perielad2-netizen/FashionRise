/**
 * Measures the lab engine against the current DrawingCanvas in a production build,
 * with real browser touch input at 240 Hz.
 *
 *   npm i --prefix /tmp/webv1-qa playwright-core
 *   node scripts/studio-lab/benchmark.mjs [output.json]
 *
 * Numbers depend on the machine. Compare engines within one run only.
 */
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { build, preview } from 'vite'
import { DEVICES, launch } from './browser.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-lab-bench-'))
const report = process.argv[2] || path.join(out, 'results.json')
const RATE = 240
const REPEATS = Number(process.env.REPEATS || 3)
/** Run one scenario by id. */
const ONLY = process.env.ONLY

const config = {
  configFile: false,
  root: path.join(root, 'src/studio-lab/bench'),
  logLevel: 'error',
  plugins: [react()],
  resolve: { alias: { '@': path.join(root, 'src') } },
  build: { outDir: out, emptyOutDir: true },
  preview: { port: 5199, host: '127.0.0.1' },
}

const SCENARIOS = [
  { id: 'rapid', label: 'Rapid strokes, empty page', existing: 0, strokes: 12, ms: 300 },
  { id: 'art300', label: '300-stroke artwork', existing: 300, strokes: 4, ms: 700 },
  { id: 'art1000', label: '1,000-stroke artwork', existing: 1000, strokes: 10, ms: 700 },
  { id: 'long', label: 'One 8-second stroke', existing: 0, strokes: 1, ms: 8000 },
  { id: 'brushes', label: 'Every brush, 1,000-stroke artwork', existing: 1000, strokes: 4, ms: 700 },
  { id: 'pinch', label: 'Pinch zoom, 1,000-stroke artwork', existing: 1000, strokes: 0, ms: 2500 },
  { id: 'turn', label: 'Pinch and turn, 1,000-stroke artwork', existing: 1000, strokes: 0, ms: 2500, twist: 0.6 },
]
const ENGINES = [
  { id: 'current', label: 'Current engine, ink brush', query: 'engine=current&brush=tapered' },
  { id: 'current-airbrush', label: 'Current engine, airbrush', query: 'engine=current&brush=airbrush' },
  { id: 'lab', label: 'Studio Lab', query: 'engine=lab' },
]
const BRUSHES = ['pencil', 'fineliner', 'ink', 'marker', 'charcoal', 'airbrush', 'eraser']
  .map((id) => ({ id: `lab-${id}`, label: `Studio Lab, ${id}`, query: `engine=lab&labBrush=${id}` }))
  .concat({ id: 'lab-soft-eraser', label: 'Studio Lab, soft eraser', query: 'engine=lab&labBrush=eraser&hardness=0.3' })

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
const quantile = (values, q) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))] ?? 0
}

function strokePoint(index, t, ms) {
  const turns = (ms / 1000) * 2.2
  const phase = index * 0.7
  return {
    x: 195 + (110 + 20 * Math.sin(phase)) * Math.sin(turns * Math.PI * t + phase),
    y: 420 + (170 - 10 * index) * Math.cos(turns * 0.63 * Math.PI * t + phase),
    id: 1,
  }
}

/** Turning by `twist` radians on the way. */
function pinchPoints(t, twist = 0) {
  const spread = 60 + 90 * Math.sin(Math.PI * t)
  const x = spread * Math.cos(twist * t)
  const y = spread * Math.sin(twist * t)
  const middle = 420 + 20 * t
  return [
    { x: 195 - x, y: middle - y, id: 1 },
    { x: 195 + x, y: middle + y, id: 2 },
  ]
}

async function runCase(browser, engine, scenario, throttle) {
  const context = await browser.newContext(DEVICES.phone)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`http://127.0.0.1:5199/?${engine.query}&strokes=${scenario.existing}`)
  await page.waitForFunction(() => window.studioLabBench?.ready, null, { timeout: 120_000 })
  await page.waitForTimeout(1500)
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle })
  const run = { id: randomBytes(3).toString('hex'), startedAt: new Date().toISOString(), pauses: [] }
  await page.evaluate(() => {
    window.__tasks = []
    new PerformanceObserver((list) => window.__tasks.push(...list.getEntries())).observe({ entryTypes: ['longtask'] })
    window.__frames = []
    const tick = (at) => {
      window.__frames.push(at)
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })

  const busy = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics')
    return metrics.find((m) => m.name === 'TaskDuration').value * 1000
  }
  const takeFrames = () =>
    page.evaluate(async () => {
      // A freeze is only recorded by the frame that follows it.
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const gaps = window.__frames.slice(1).map((at, i) => at - window.__frames[i])
      // Without a long script in it, a pause came from the browser or this machine.
      const pauses = gaps.flatMap((ms, i) => {
        const [from, to] = [window.__frames[i], window.__frames[i + 1]]
        const script = window.__tasks.reduce(
          (sum, t) => sum + Math.max(0, Math.min(to, t.startTime + t.duration) - Math.max(from, t.startTime)),
          0,
        )
        return ms > 80 ? [{ ms: Math.round(ms), cause: script >= ms / 2 ? 'script' : 'browser' }] : []
      })
      window.__frames = window.__frames.slice(-1)
      return { gaps, pauses }
    })
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })

  await page.waitForTimeout(300)
  await takeFrames()
  const idleStart = await busy()
  await sleep(500)
  const idlePerMs = ((await busy()) - idleStart) / 500

  const drawGaps = []
  const releaseGaps = []
  const kept = []
  let drawBusy = 0
  let releaseBusy = 0
  let drawMs = 0
  const gestures = scenario.strokes || 1
  const pinch = scenario.strokes === 0
  const pointsAt = (s, t) => (pinch ? pinchPoints(t, scenario.twist) : [strokePoint(s, t, scenario.ms)])
  for (let s = 0; s < gestures; s += 1) {
    const total = Math.round((scenario.ms / 1000) * RATE)
    await takeFrames()
    const b0 = await busy()
    const startedAt = performance.now()
    const pending = [touch('touchStart', pointsAt(s, 0))]
    for (let sent = 1; sent < total; ) {
      const due = Math.min(total, Math.floor(((performance.now() - startedAt) / 1000) * RATE) + 1)
      for (; sent < due; sent += 1) {
        pending.push(touch('touchMove', pointsAt(s, sent / total)))
      }
      await sleep(2)
    }
    await Promise.all(pending)
    const b1 = await busy()
    // Includes any backlog the page still had to work through after the input ended.
    const elapsed = performance.now() - startedAt
    const drawn = await takeFrames()
    drawGaps.push(...drawn.gaps)
    run.pauses.push(...drawn.pauses.map((p) => ({ ...p, during: 'drawing' })))
    drawBusy += b1 - b0 - idlePerMs * elapsed
    drawMs += elapsed
    const b2 = await busy()
    const releasedAt = performance.now()
    await touch('touchEnd', [])
    await sleep(600)
    const b3 = await busy()
    releaseBusy += b3 - b2 - idlePerMs * (performance.now() - releasedAt)
    const released = await takeFrames()
    releaseGaps.push(Math.max(...released.gaps))
    run.pauses.push(...released.pauses.map((p) => ({ ...p, during: 'release' })))
    if (!pinch) kept.push((await page.evaluate(() => window.studioLabBench.lastStrokeSamples())) / total)
  }
  const stored = await page.evaluate(() => window.studioLabBench.strokeCount())
  if (stored !== scenario.existing + scenario.strokes) {
    errors.push(`expected ${scenario.existing + scenario.strokes} strokes, found ${stored}`)
  }
  await context.close()
  if (errors.length) throw new Error(`${engine.id}/${scenario.id}: ${errors.join('; ')}`)
  return {
    run,
    fps: 1000 / (drawGaps.reduce((a, b) => a + b, 0) / drawGaps.length),
    missedPercent: (100 * drawGaps.filter((g) => g > 20).length) / drawGaps.length,
    frameP95: quantile(drawGaps, 0.95),
    drawCpuPercent: (100 * drawBusy) / drawMs,
    releaseCpuMs: releaseBusy / gestures,
    releaseGaps,
    samplesKeptPercent: pinch ? null : 100 * median(kept),
  }
}

await build(config)
const server = await preview(config)
const browser = await launch()
const results = {
  environment: {
    chrome: browser.version(),
    cpu: os.cpus()[0].model,
    cores: os.cpus().length,
    renderer: 'unknown',
    inputHz: RATE,
    repeats: REPEATS,
  },
  engines: [],
}
try {
  const probe = await browser.newPage()
  results.environment.renderer = await probe.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'no WebGL2'
  })
  await probe.close()
  for (const throttle of [1, 4]) {
    for (const scenario of SCENARIOS.filter((s) => !ONLY || s.id === ONLY)) {
      const engines =
        scenario.id === 'brushes'
          ? BRUSHES
          : ENGINES.filter(
              (e) =>
                (e.id !== 'current-airbrush' || scenario.id === 'rapid') &&
                (!process.env.LAB_ONLY || e.id === 'lab'),
            )
      const runsOf = new Map(engines.map((e) => [e, []]))
      // Interleaved, so slow drift of the machine affects every engine alike.
      for (let i = 0; i < REPEATS; i += 1) {
        for (const engine of engines) {
          runsOf.get(engine).push(await runCase(browser, engine, scenario, throttle))
        }
      }
      for (const [engine, runs] of runsOf) {
        const row = { throttle, scenario: scenario.label, engine: engine.label }
        const gaps = runs.flatMap((r) => r.releaseGaps)
        const round = (value) => Math.round(value * 10) / 10
        row.releaseFreezeMs = {
          count: gaps.length,
          median: round(quantile(gaps, 0.5)),
          p95: round(quantile(gaps, 0.95)),
          max: round(Math.max(...gaps)),
        }
        for (const key of Object.keys(runs[0]).filter((k) => k !== 'releaseGaps' && k !== 'run')) {
          row[key] =
            runs[0][key] === null ? null : Math.round(median(runs.map((r) => r[key])) * 10) / 10
        }
        console.log(JSON.stringify(row))
        results.engines.push({ ...row, runs: runs.map((r) => ({ ...r.run, fps: round(r.fps) })) })
      }
    }
  }
  fs.mkdirSync(path.dirname(path.resolve(report)), { recursive: true })
  fs.writeFileSync(report, `${JSON.stringify(results, null, 2)}\n`)
  console.log(`wrote ${report}`)
} finally {
  await browser.close()
  await server.close()
}
