import { describe, expect, it } from 'vitest'
import { BRUSHES } from '../engine/brushes'
import { nudgeSize, sizeAt, sliderAt } from './brushSize'
import { isLight, toHex, toHsv } from './color'

describe('colors', () => {
  it.each(['#000000', '#ffffff', '#d93a7f', '#1a1a1f', '#00ff80', '#3050f0'])('%s survives the picker', (hex) => {
    expect(toHex(toHsv(hex))).toBe(hex)
  })

  it('tells light from dark', () => {
    expect([isLight('#ffffff'), isLight('#1a1a1f')]).toEqual([true, false])
  })
})

it.each(Object.values(BRUSHES))('$name: the size slider covers its whole range', (brush) => {
  const [min, max] = brush.sizeRange
  expect([sizeAt(brush, 0), sizeAt(brush, 1)]).toEqual([min, max])
  expect(sizeAt(brush, sliderAt(brush, max / 2))).toBe(Math.round(max / 2))
})

it.each(Object.values(BRUSHES))('$name: keys reach both ends of the size range', (brush) => {
  const [min, max] = brush.sizeRange
  let size = min
  for (let i = 0; i < 200; i += 1) size = nudgeSize(brush, size, 0.04)
  expect(size).toBe(max)
  for (let i = 0; i < 200; i += 1) size = nudgeSize(brush, size, -0.04)
  expect(size).toBe(min)
})
