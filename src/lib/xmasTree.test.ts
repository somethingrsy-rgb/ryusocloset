import { describe, expect, it } from 'vitest'
import { decodeTree, emptyTree, encodeTree, TREE_WIRE_MAX, ORN_MAX } from './xmasTree'

describe('트리를 친구에게 보내는 글', () => {
  it('심지 않았으면 보내지 않는다', () => expect(encodeTree(emptyTree())).toBeNull())
  it('보냈다 받으면 같은 트리', () => {
    const t = { planted: true, x: 12.3, z: -4.5, lights: true, name: '내|트리', items: [{ k: 'r1', x: 0.5, y: 0.25, s: 1.5 }, { k: 'n24', x: 0.1, y: 0.9, s: 0.3 }] }
    const d = decodeTree(encodeTree(t))
    expect(d).toMatchObject({ planted: true, x: 12.3, z: -4.5, lights: true, name: '내 트리' })
    expect(d?.items).toEqual(t.items)
  })
  it('구슬이 가득 차도 길이 제한 안', () => {
    const items = Array.from({ length: ORN_MAX }, () => ({ k: 'n24', x: 0.123, y: 0.456, s: 3.5 }))
    expect(encodeTree({ planted: true, x: -199.9, z: -199.9, lights: true, name: '가나다라마바사아자차', items })!.length).toBeLessThan(TREE_WIRE_MAX)
  })
  it('이상한 글은 버린다', () => {
    for (const v of [null, 5, 'x', 'v1|a|b|0||', 'v1|9999|0|0||', 'v2|0|0|0||']) expect(decodeTree(v)).toBeNull()
    expect(decodeTree('v1|0|0|0||zz:1:1:1,r1:5000:-5:1')?.items).toEqual([{ k: 'r1', x: 1, y: 0, s: 0.3 }])
  })
})
