import { describe, expect, it } from 'vitest'
import { BRUSHES } from '../engine/brushes'
import { sizeAt, sliderAt } from './brushSize'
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
