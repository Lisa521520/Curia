import { beforeEach, describe, expect, it, vi } from 'vitest'
import { uploadImageFiles } from './attachment-images'

const { call, setState } = vi.hoisted(() => ({ call: vi.fn(), setState: vi.fn() }))
vi.mock('./core-store', () => ({
  useCore: { setState },
  perform: (action: (rpc: { call: typeof call }) => unknown) => action({ call })
}))
vi.mock('./i18n', () => ({ t: (key: string) => key }))

describe('image attachment reads', () => {
  beforeEach(() => {
    call.mockReset()
    setState.mockReset()
    let count = 0
    call.mockImplementation(async (method: string) => {
      if (method === 'attachments.begin') return { uploadId: String(++count) }
      if (method === 'attachments.commit') return { id: String(count).repeat(64) + '.png', width: 1, height: 1 }
      return {}
    })
  })

  it('keeps the readable images before and after an unreadable file', async () => {
    const file = (name: string) => new File(['fixture'], name, { type: 'image/png' })
    const missing = file('missing.png')
    vi.spyOn(missing, 'arrayBuffer').mockRejectedValue(new DOMException('Missing file', 'NotReadableError'))
    const uploaded = await uploadImageFiles([file('one.png'), missing, file('two.png')])
    expect(uploaded.map((image) => image.name)).toEqual(['one', 'two'])
    expect(call.mock.calls.filter(([method]) => method === 'attachments.commit')).toHaveLength(2)
    expect(setState).toHaveBeenCalledWith({ error: 'DiscussionAttachments.cannotAttachFile' })
  })
})
