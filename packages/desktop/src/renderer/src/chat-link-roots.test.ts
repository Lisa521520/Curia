import { describe, expect, it } from 'vitest'
import { knownNamedFolders, rememberNamedFolders } from './chat-link-roots'

describe('folders a conversation named', () => {
  it('remembers them newest first, without duplicates, only for that conversation', () => {
    const id = 'aaaaaaaa-0000-4000-8000-0000000000aa'
    expect(knownNamedFolders(id)).toEqual([])
    rememberNamedFolders(id, ['C:\\Users\\Administrator\\Desktop\\采购', 'C:\\Users\\Administrator\\Desktop'])
    rememberNamedFolders(id, ['C:\\Users\\Administrator\\Desktop\\采购', 'D:\\docs'])
    expect(knownNamedFolders(id)).toEqual(['C:\\Users\\Administrator\\Desktop\\采购', 'D:\\docs', 'C:\\Users\\Administrator\\Desktop'])
    expect(knownNamedFolders('bbbbbbbb-0000-4000-8000-0000000000bb')).toEqual([])
    expect(knownNamedFolders(null)).toEqual([])
  })

  it('keeps the most recently named folders and forgets the tail', () => {
    const id = 'cccccccc-0000-4000-8000-0000000000cc'
    for (let index = 0; index < 20; index++) rememberNamedFolders(id, [`C:\\work\\folder-${index}`])
    const known = knownNamedFolders(id)
    expect(known).toHaveLength(16)
    expect(known[0]).toBe('C:\\work\\folder-19')
    expect(known).not.toContain('C:\\work\\folder-0')
  })
})
