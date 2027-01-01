import { describe, expect, it } from 'vitest'
import { insertQuickComment, QUICK_COMMENTS } from './quickComments'

describe('insertQuickComment', () => {
  it('lists the suggested reactions', () => {
    expect(QUICK_COMMENTS).toContain('Love it!')
    expect(QUICK_COMMENTS).toContain('🔥')
  })

  it('inserts into an empty draft and appends to custom text', () => {
    expect(insertQuickComment('', '✨')).toBe('✨')
    expect(insertQuickComment('Soft tailoring', 'So creative!')).toBe('Soft tailoring So creative!')
  })

  it('respects the comment length limit', () => {
    expect(insertQuickComment('abcd', 'ef', 5)).toBe('abcd ')
  })
})
