import type { Point } from './viewport'

export const MAGNIFICATION = 5
export const HOLD_MS = 450

export function finePoint(origin: Point, finger: Point): Point {
  return {
    x: origin.x + (finger.x - origin.x) / MAGNIFICATION,
    y: origin.y + (finger.y - origin.y) / MAGNIFICATION,
  }
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const turn = ({ x, y }: Point, a: number) => ({
  x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a),
})

// Only run on a deliberate hold. Work in document coordinates so a turned
// canvas and a zoomed-in button use exactly the same recognizer.
export function recognize(points: Point[], minSpan: number, minCircle = minSpan): Point[] | null {
  if (points.length < 2 || points.length > 4096) return null
  const a = points[0], b = points[points.length - 1]
  const chord = distance(a, b)
  let length = 0
  for (let i = 1; i < points.length; i++) length += distance(points[i - 1], points[i])
  if (chord >= minSpan && length <= chord * 1.22 && points.every(p =>
    Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) <= 0.068 * chord ** 2
  )) return [a, b]

  if (points.length < 6 || chord > length * 0.17) return null
  const box = (ps: Point[]) => {
    const xs = ps.map(p => p.x), ys = ps.map(p => p.y)
    const x = Math.min(...xs), y = Math.min(...ys)
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
  }
  const { x, y, w, h } = box(points)
  if (Math.max(w, h) < Math.min(minSpan, minCircle)) return null
  const r = (w + h) / 4
  const center = { x: x + w / 2, y: y + h / 2 }
  const errors = points.map(p => Math.abs(distance(p, center) / r - 1))
  // Finger loops often end just short of the start or overshoot it slightly.
  // Keep a looser candidate in reserve so that a square pocket wins first.
  const maxError = Math.max(...errors)
  const meanError = errors.reduce((sum, e) => sum + e, 0) / errors.length
  let circle: Point[] | null = null
  if (2 * r >= minCircle && length > 4.95 * r && length < 7.95 * r &&
      maxError < 0.4 && meanError < 0.175 && Math.min(w, h) >= 0.62 * Math.max(w, h)) {
    const start = Math.atan2(a.y - center.y, a.x - center.x)
    const direction = points.reduce((area, p, i) => {
      const q = points[(i + 1) % points.length]
      return area + (p.x - center.x) * (q.y - center.y) - (p.y - center.y) * (q.x - center.x)
    }, 0)
    if (Math.abs(direction) >= 4.7 * r * r) {
      circle = Array.from({ length: 65 }, (_, i) => {
        const angle = start + Math.sign(direction) * Math.PI * i / 32
        return { x: center.x + Math.cos(angle) * r, y: center.y + Math.sin(angle) * r }
      })
      if (maxError < 0.24 && meanError < 0.11) return circle
    }
  }
  if (Math.max(w, h) < minSpan || points.length < 7 || chord > length * 0.095) return circle

  // An oriented bounding box with all four corners visited, in perimeter order.
  let best = Infinity
  let rect: Point[] | null = null
  for (let i = 0; i < 45; i++) {
    const angle = i * Math.PI / 90
    const ps = points.map(p => turn(p, angle))
    const { x, y, w, h } = box(ps)
    const small = Math.min(w, h)
    if (small < minSpan * 0.4 || w * h >= best || Math.abs(length / (w + h) - 2) > 0.35) continue
    const corners = [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]
    if (ps.some(p => Math.min(p.x - x, p.y - y, x + w - p.x, y + h - p.y) > 0.13 * small)) continue
    const visits = corners.map(c => ps.findIndex(p => distance(p, c) <= 0.19 * small))
    if (visits.includes(-1)) continue
    const order = [0, 1, 2, 3].sort((l, r) => visits[l] - visits[r])
    if (order.some((v, k) => Math.abs(v - order[(k + 1) % 4]) === 2)) continue
    best = w * h
    rect = [...order, order[0]].map(k => turn(corners[k], -angle))
  }
  return rect ?? circle
}
