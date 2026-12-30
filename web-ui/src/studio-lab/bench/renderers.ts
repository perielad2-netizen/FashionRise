/**
 * Compares ways to repaint one frame of a live stroke. Every candidate extends the
 * same stroke over the same artwork at phone resolution, and every frame ends with
 * a one-pixel readback so deferred raster work is included in its time.
 *
 * "Full-size bitmaps + dirty rectangle" exists to separate the two ideas in the lab
 * renderer: it shares the caching and dirty rectangle, but not the tiles.
 */
import { ArtworkDocument } from '../engine/artworkDocument'
import { distribution, type Distribution } from '../engine/perfMonitor'
import { StudioRenderer } from '../engine/renderer'
import { StrokeBuilder } from '../engine/strokeBuilder'
import { fillPolyline, polylineBounds } from '../engine/strokeRaster'
import { createStressStrokes, seededRandom, wanderingPath } from '../engine/stressScene'
import { context2d, createDomCanvas, unionRect, type LabView, type Rect, type StrokeRecord, type StrokeStyle } from '../engine/types'
import { polylineForRecord } from '../engine/strokeBuilder'
import { fitView } from '../engine/viewport'

const SCREEN = { width: 1170, height: 2184 }
const DOC = { width: 2048, height: 2732 }
const FRAMES = 60
const SAMPLES_PER_FRAME = 4
const STYLE: StrokeStyle = { tool: 'pen', color: '#1a1a1f', size: 12, opacity: 1 }

export type RendererResult = {
  name: string
  frame: Distribution
  /** First frame of the stroke, including any cache or shader preparation. */
  firstFrameMs: number
  /** Work at pen up: finishing the stroke and keeping what undo needs. */
  finishMs: number
  artworkMb: number
  /** Off-screen screen-sized buffers. */
  buffersMb: number
  /** Extra pixels kept so this one stroke can be undone. */
  undoStepMb: number
}

type Candidate = {
  name: string
  artworkMb: number
  buffers: number
  frame: (builder: StrokeBuilder, from: number) => void
  /** Returns the undo memory in MB. */
  finish: (builder: StrokeBuilder) => number
  dispose: () => void
}

function screenCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = createDomCanvas(SCREEN.width, SCREEN.height)
  return { canvas, ctx: context2d(canvas) }
}

function applyView(ctx: CanvasRenderingContext2D, view: LabView): void {
  ctx.setTransform(view.scale, 0, 0, view.scale, view.tx, view.ty)
}

/** Redraw all vector strokes every frame (retained SVG / display-list approach). */
function vectorRedraw(records: StrokeRecord[], view: LabView): Candidate {
  const { canvas, ctx } = screenCanvas()
  const polys = records.map(polylineForRecord)
  return {
    name: 'Vector redraw, all strokes',
    artworkMb: 0,
    buffers: 0,
    finish: () => 0,
    frame: (builder) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, SCREEN.width, SCREEN.height)
      applyView(ctx, view)
      records.forEach((record, i) => {
        ctx.globalAlpha = record.opacity
        ctx.fillStyle = record.tool === 'eraser' ? '#fff' : record.color
        fillPolyline(ctx, polys[i]!)
      })
      ctx.globalAlpha = 1
      ctx.fillStyle = STYLE.color
      fillPolyline(ctx, builder.poly)
      ctx.getImageData(0, 0, 1, 1)
    },
    dispose: () => {
      canvas.width = 0
    },
  }
}

function layerBitmaps(records: StrokeRecord[], layers: number): HTMLCanvasElement[] {
  const canvases = Array.from({ length: layers }, () => createDomCanvas(DOC.width, DOC.height))
  records.forEach((record, i) => {
    const ctx = context2d(canvases[Math.floor((i / records.length) * layers)]!)
    ctx.globalCompositeOperation = record.tool === 'eraser' ? 'destination-out' : 'source-over'
    ctx.globalAlpha = record.opacity
    ctx.fillStyle = record.color
    fillPolyline(ctx, polylineForRecord(record))
  })
  for (const canvas of canvases) {
    const ctx = context2d(canvas)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }
  return canvases
}

/** Without tiles, one undo step keeps a copy of the whole layer. */
function snapshot(bitmap: HTMLCanvasElement): number {
  const copy = createDomCanvas(DOC.width, DOC.height)
  const ctx = context2d(copy)
  ctx.drawImage(bitmap, 0, 0)
  ctx.getImageData(0, 0, 1, 1)
  copy.width = 0
  return fullLayersMb(1)
}

const fullLayersMb = (layers: number) => (layers * DOC.width * DOC.height * 4) / 1024 / 1024

/** One document-sized bitmap per layer, all recomposited every frame. */
function fullLayerBitmaps(records: StrokeRecord[], layers: number, view: LabView): Candidate {
  const { canvas, ctx } = screenCanvas()
  const bitmaps = layerBitmaps(records, layers)
  const live = context2d(bitmaps[Math.floor(layers / 2)]!)
  return {
    name: 'Full-size layer bitmaps, 2D',
    artworkMb: fullLayersMb(layers),
    buffers: 0,
    finish: () => snapshot(live.canvas),
    frame: (builder, from) => {
      live.fillStyle = STYLE.color
      fillPolyline(live, builder.poly, from)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, SCREEN.width, SCREEN.height)
      applyView(ctx, view)
      for (const bitmap of bitmaps) ctx.drawImage(bitmap, 0, 0)
      ctx.getImageData(0, 0, 1, 1)
    },
    dispose: () => {
      for (const c of [canvas, ...bitmaps]) c.width = 0
    },
  }
}

/** Same caching and dirty rectangle as the lab renderer, with one bitmap per layer. */
function fullLayersDirtyRect(records: StrokeRecord[], layers: number, view: LabView): Candidate {
  const { canvas, ctx } = screenCanvas()
  const bitmaps = layerBitmaps(records, layers)
  const activeIndex = Math.floor(layers / 2)
  const live = context2d(bitmaps[activeIndex]!)
  const below = screenCanvas()
  const above = screenCanvas()
  let started = false
  let previousTail: Rect | null = null
  const toScreen = (r: Rect | null): Rect | null => {
    if (!r) return null
    const x = Math.max(0, Math.floor(r.x * view.scale + view.tx) - 2)
    const y = Math.max(0, Math.floor(r.y * view.scale + view.ty) - 2)
    return {
      x,
      y,
      w: Math.min(SCREEN.width, Math.ceil((r.x + r.w) * view.scale + view.tx) + 2) - x,
      h: Math.min(SCREEN.height, Math.ceil((r.y + r.h) * view.scale + view.ty) + 2) - y,
    }
  }
  return {
    name: 'Full-size bitmaps + dirty rectangle, 2D',
    artworkMb: fullLayersMb(layers),
    buffers: 2,
    frame: (builder, from) => {
      if (!started) {
        started = true
        below.ctx.fillStyle = '#fff'
        below.ctx.fillRect(0, 0, SCREEN.width, SCREEN.height)
        for (const [target, part] of [
          [below.ctx, bitmaps.slice(0, activeIndex)],
          [above.ctx, bitmaps.slice(activeIndex + 1)],
        ] as const) {
          applyView(target, view)
          for (const bitmap of part) target.drawImage(bitmap, 0, 0)
        }
        ctx.drawImage(below.canvas, 0, 0)
        applyView(ctx, view)
        ctx.drawImage(bitmaps[activeIndex]!, 0, 0)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.drawImage(above.canvas, 0, 0)
      }
      live.fillStyle = STYLE.color
      fillPolyline(live, builder.poly, from)
      const tail = builder.tail()
      const tailRect = toScreen(polylineBounds(tail))
      const area = unionRect(
        unionRect(toScreen(polylineBounds(builder.poly, from)), previousTail),
        tailRect,
      )
      previousTail = tailRect
      if (area && area.w > 0 && area.h > 0) {
        const { x, y, w, h } = area
        ctx.save()
        ctx.beginPath()
        ctx.rect(x, y, w, h)
        ctx.clip()
        ctx.drawImage(below.canvas, x, y, w, h, x, y, w, h)
        applyView(ctx, view)
        ctx.drawImage(bitmaps[activeIndex]!, 0, 0)
        ctx.fillStyle = STYLE.color
        fillPolyline(ctx, tail)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.drawImage(above.canvas, x, y, w, h, x, y, w, h)
        ctx.restore()
      }
      ctx.getImageData(0, 0, 1, 1)
    },
    finish: () => snapshot(bitmaps[activeIndex]!),
    dispose: () => {
      for (const c of [canvas, below.canvas, above.canvas, ...bitmaps]) c.width = 0
    },
  }
}

/** The lab renderer: sparse tiles, cached neighbours, changed rectangle only. */
function tiledDirtyRect(records: StrokeRecord[], layers: number, view: LabView): Candidate {
  const doc = new ArtworkDocument(DOC)
  while (doc.layers.length < layers) doc.loadLayer('Layer')
  doc.layers.forEach((layer, i) => {
    const part = records.filter((_, j) => Math.floor((j / records.length) * layers) === i)
    doc.loadStrokes(layer, part)
  })
  doc.activeLayerId = doc.layers[Math.floor(layers / 2)]!.id
  const canvas = createDomCanvas(SCREEN.width, SCREEN.height)
  const renderer = new StudioRenderer(canvas, doc)
  renderer.resize(SCREEN.width, SCREEN.height)
  renderer.setView(view)
  renderer.renderAll()
  const artworkMb = doc.layerByteSize() / 1024 / 1024
  let started = false
  return {
    name: 'Sparse tiles + dirty rectangle, 2D (Studio Lab)',
    artworkMb,
    buffers: 5,
    frame: (builder) => {
      if (!started) renderer.beginStroke(builder, STYLE)
      started = true
      renderer.renderLive()
      context2d(canvas).getImageData(0, 0, 1, 1)
    },
    finish: (builder) => {
      builder.finish()
      const area = renderer.endStroke()
      const { rect } = doc.commitStroke(STYLE, builder.samples, builder.poly)
      renderer.renderDocumentRect(rect!, area)
      context2d(canvas).getImageData(0, 0, 1, 1)
      return doc.historyByteSize() / 1024 / 1024
    },
    dispose: () => {
      doc.dispose()
      renderer.resize(0, 0)
    },
  }
}

const CAPSULE_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec3 a;
layout(location=2) in vec3 b;
uniform vec2 size;
out vec2 p; flat out vec3 va; flat out vec3 vb;
void main() {
  vec2 lo = min(a.xy - a.z, b.xy - b.z) - 1.0;
  vec2 hi = max(a.xy + a.z, b.xy + b.z) + 1.0;
  p = mix(lo, hi, corner); va = a; vb = b;
  gl_Position = vec4(p / size * 2.0 - 1.0, 0.0, 1.0);
}`
const CAPSULE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 p; flat in vec3 va; flat in vec3 vb;
uniform vec3 color;
out vec4 result;
void main() {
  vec2 pa = p - va.xy, ba = vb.xy - va.xy;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  float coverage = clamp(mix(va.z, vb.z, h) - length(pa - ba * h) + 0.5, 0.0, 1.0);
  result = vec4(color * coverage, coverage);
}`
const QUAD_VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
uniform vec4 rect;
out vec2 uv;
void main() {
  uv = corner;
  vec2 q = mix(rect.xy, rect.zw, corner);
  gl_Position = vec4(q.x, -q.y, 0.0, 1.0);
}`
const QUAD_FRAGMENT = `#version 300 es
precision mediump float;
in vec2 uv; uniform sampler2D image; out vec4 result;
void main() { result = texture(image, uv); }`

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const p = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader failed to compile')
    }
    gl.attachShader(p, shader)
  }
  gl.linkProgram(p)
  return p
}

/** Full-size layer textures; the stroke is rasterized by the GPU into its layer. */
function webglLayers(records: StrokeRecord[], layers: number, view: LabView): Candidate | null {
  const canvas = createDomCanvas(SCREEN.width, SCREEN.height)
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false })
  if (!gl) return null
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const textures = layerBitmaps(records, layers).map((bitmap) => {
    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    bitmap.width = 0
    return texture
  })
  const framebuffer = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    textures[Math.floor(layers / 2)]!,
    0,
  )
  const capsule = program(gl, CAPSULE_VERTEX, CAPSULE_FRAGMENT)
  const quad = program(gl, QUAD_VERTEX, QUAD_FRAGMENT)
  const corners = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, corners)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const instances = gl.createBuffer()
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const pixel = new Uint8Array(4)
  const ndc = (value: number, extent: number) => (value / extent) * 2 - 1
  const rect = [
    ndc(view.tx, SCREEN.width),
    ndc(view.ty, SCREEN.height),
    ndc(view.tx + DOC.width * view.scale, SCREEN.width),
    ndc(view.ty + DOC.height * view.scale, SCREEN.height),
  ] as const

  return {
    name: 'Full-size layer textures, WebGL2',
    artworkMb: fullLayersMb(layers),
    buffers: 0,
    finish: () => {
      const copy = gl.createTexture()
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
      gl.bindTexture(gl.TEXTURE_2D, copy)
      gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, DOC.width, DOC.height, 0)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      gl.deleteTexture(copy)
      return fullLayersMb(1)
    },
    frame: (builder, from) => {
      const start = Math.max(0, from - 1)
      const count = builder.poly.length / 3 - start - 1
      if (count > 0) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
        gl.viewport(0, 0, DOC.width, DOC.height)
        gl.useProgram(capsule)
        gl.uniform2f(gl.getUniformLocation(capsule, 'size'), DOC.width, DOC.height)
        gl.uniform3f(gl.getUniformLocation(capsule, 'color'), 0.1, 0.1, 0.12)
        gl.bindBuffer(gl.ARRAY_BUFFER, instances)
        gl.bufferData(
          gl.ARRAY_BUFFER,
          Float32Array.from(builder.poly.slice(start * 3)),
          gl.STREAM_DRAW,
        )
        for (const [location, offset] of [
          [1, 0],
          [2, 12],
        ] as const) {
          gl.enableVertexAttribArray(location)
          gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 12, offset)
          gl.vertexAttribDivisor(location, 1)
        }
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
        gl.disableVertexAttribArray(1)
        gl.disableVertexAttribArray(2)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, SCREEN.width, SCREEN.height)
      gl.clearColor(1, 1, 1, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(quad)
      gl.uniform4f(gl.getUniformLocation(quad, 'rect'), ...rect)
      for (const texture of textures) {
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    },
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}

export async function compareRenderers(strokes: number, layers: number): Promise<RendererResult[]> {
  const records = createStressStrokes(strokes, DOC)
  const view = fitView(DOC, SCREEN)
  const path = wanderingPath(seededRandom(5), DOC, FRAMES * SAMPLES_PER_FRAME, 14)
  const results: RendererResult[] = []
  for (const create of [
    () => vectorRedraw(records, view),
    () => fullLayerBitmaps(records, layers, view),
    () => fullLayersDirtyRect(records, layers, view),
    () => tiledDirtyRect(records, layers, view),
    () => webglLayers(records, layers, view),
  ]) {
    const candidate = create()
    if (!candidate) continue
    const builder = new StrokeBuilder(STYLE.size)
    const times: number[] = []
    for (let frame = 0; frame < FRAMES; frame += 1) {
      const from = builder.poly.length / 3
      for (let i = 0; i < SAMPLES_PER_FRAME; i += 1) {
        const at = (frame * SAMPLES_PER_FRAME + i) * 3
        builder.push(path[at]!, path[at + 1]!, path[at + 2]!)
      }
      const startedAt = performance.now()
      candidate.frame(builder, from)
      times.push(performance.now() - startedAt)
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    const finishStart = performance.now()
    const undoStepMb = candidate.finish(builder)
    const finishMs = performance.now() - finishStart
    candidate.dispose()
    results.push({
      name: candidate.name,
      frame: distribution(times.slice(1)),
      firstFrameMs: times[0]!,
      finishMs,
      artworkMb: Math.round(candidate.artworkMb),
      buffersMb: Math.round((candidate.buffers * SCREEN.width * SCREEN.height * 4) / 1024 / 1024),
      undoStepMb: Math.round(undoStepMb * 10) / 10,
    })
  }
  return results
}
