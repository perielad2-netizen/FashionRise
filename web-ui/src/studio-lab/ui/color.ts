export type Hsv = { h: number; s: number; v: number }

function channels(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export function toHsv(hex: string): Hsv {
  const [r, g, b] = channels(hex)
  const v = Math.max(r, g, b)
  const d = v - Math.min(r, g, b)
  if (d === 0) return { h: 0, s: 0, v }
  const h = v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d
  return { h: (h * 60 + 360) % 360, s: d / v, v }
}

export function toHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6
    const value = v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(5)}${channel(3)}${channel(1)}`
}

/** Whether a colour would be hard to see on white paper. */
export function isLight(hex: string): boolean {
  const [r, g, b] = channels(hex)
  return 0.299 * r + 0.587 * g + 0.114 * b > 0.86
}
