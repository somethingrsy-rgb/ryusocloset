import { describe, expect, it } from 'vitest'
import { randomOutfit, sanitizeOutfit, toggleItem, wornItems } from './outfit'
import { CATEGORIES, LAYER_Z, type Category } from './layers'
import type { Item } from './types'

const mk = (id: string, category: Category): Item => ({
  id,
  category,
  name: { ko: id, en: id },
  color: null,
  colorName: null,
  colorHex: null,
  box: { x: 0, y: 0, w: 10, h: 10 },
  image: `${id}.webp`,
  thumb: `${id}.webp`,
  zIndex: LAYER_Z[category],
})

const items = [
  mk('top1', 'top'), mk('top2', 'top'), mk('bottom1', 'bottom'), mk('dress1', 'dress'),
  mk('costume1', 'costume'), mk('outer1', 'outer'), mk('shoes1', 'shoes'), mk('acc1', 'accessory'), mk('bag1', 'bag'),
]
const byId = Object.fromEntries(items.map((i) => [i.id, i]))
const byCategory = Object.fromEntries(
  CATEGORIES.map((c) => [c, items.filter((i) => i.category === c)]),
) as Record<Category, Item[]>

describe('toggleItem', () => {
  it('같은 카테고리는 교체한다', () => {
    const o = toggleItem(toggleItem({}, byId.top1), byId.top2)
    expect(o).toEqual({ top: 'top2' })
  })
  it('같은 옷을 다시 누르면 벗는다', () => {
    expect(toggleItem({ top: 'top1' }, byId.top1)).toEqual({})
  })
  it('원피스를 입으면 상의/하의가 해제된다', () => {
    expect(toggleItem({ top: 'top1', bottom: 'bottom1', shoes: 'shoes1' }, byId.dress1)).toEqual({
      dress: 'dress1',
      shoes: 'shoes1',
    })
  })
  it('상의/하의를 입으면 원피스가 해제된다', () => {
    expect(toggleItem({ dress: 'dress1' }, byId.top1)).toEqual({ top: 'top1' })
    expect(toggleItem({ dress: 'dress1' }, byId.bottom1)).toEqual({ bottom: 'bottom1' })
  })
  it('상의 없이 아우터만 입을 수 있다', () => {
    expect(toggleItem({}, byId.outer1)).toEqual({ outer: 'outer1' })
  })
  it('원본 객체를 변경하지 않는다', () => {
    const o = { top: 'top1' }
    toggleItem(o, byId.top2)
    expect(o).toEqual({ top: 'top1' })
  })
})

describe('sanitizeOutfit', () => {
  it('모르는 id와 카테고리 불일치는 버린다', () => {
    expect(sanitizeOutfit({ top: 'nope', bottom: 'top1', shoes: 'shoes1', foo: 'x' }, byId)).toEqual({ shoes: 'shoes1' })
  })
  it('원피스와 상하의가 같이 있으면 원피스를 우선한다', () => {
    expect(sanitizeOutfit({ dress: 'dress1', top: 'top1' }, byId)).toEqual({ dress: 'dress1' })
  })
  it('이름이 바뀐 id 는 별칭으로 이어받는다', () => {
    expect(sanitizeOutfit({ top: 'old_top', shoes: 'shoes1' }, byId, { old_top: 'top1' })).toEqual({ top: 'top1', shoes: 'shoes1' })
    expect(sanitizeOutfit({ top: 'old_top' }, byId, { old_top: 'bottom1' })).toEqual({})
  })
  it('이상한 입력도 빈 코디로', () => {
    expect(sanitizeOutfit(null, byId)).toEqual({})
    expect(sanitizeOutfit('x', byId)).toEqual({})
  })
})

describe('wornItems', () => {
  it('아래→위 순서로 정렬한다', () => {
    const o = { bag: 'bag1', outer: 'outer1', top: 'top1', shoes: 'shoes1' }
    expect(wornItems(o, byId).map((i) => i.category)).toEqual(['shoes', 'top', 'outer', 'bag'])
  })
})

describe('randomOutfit', () => {
  it('항상 유효한 조합을 만든다', () => {
    for (let n = 0; n < 200; n++) {
      const o = randomOutfit(byCategory)
      if (o.dress) expect(o.top || o.bottom).toBeFalsy()
      else expect(o.top && o.bottom).toBeTruthy()
      for (const c of CATEGORIES) if (o[c]) expect(byId[o[c]!].category).toBe(c)
    }
  })
  it('rng 에 따라 결정적이다', () => {
    expect(randomOutfit(byCategory, () => 0)).toEqual({ dress: 'dress1', outer: 'outer1', shoes: 'shoes1', accessory: 'acc1', bag: 'bag1' })
    expect(randomOutfit(byCategory, () => 0.99)).toEqual({ top: 'top2', bottom: 'bottom1' })
  })
})

describe('테마옷', () => {
  it('테마옷을 입으면 상의·하의·원피스가 벗겨지고, 상의나 원피스를 입으면 테마옷이 벗겨진다', () => {
    let o = toggleItem({}, byId.top1)
    o = toggleItem(o, byId.bottom1)
    o = toggleItem(o, byId.costume1)
    expect(o).toEqual({ costume: 'costume1' })
    expect(toggleItem(o, byId.dress1)).toEqual({ dress: 'dress1' })
    expect(toggleItem(o, byId.top1)).toEqual({ top: 'top1' })
    o = toggleItem(o, byId.shoes1)
    expect(toggleItem(o, byId.outer1)).toEqual({ costume: 'costume1', shoes: 'shoes1', outer: 'outer1' })
  })
  it('저장 데이터: 예전에 원피스 칸에 저장한 옷이 지금 테마옷이면 테마옷 칸으로 옮기고, 상의·하의와 겹치면 정리한다', () => {
    expect(sanitizeOutfit({ dress: 'costume1', top: 'top1', shoes: 'shoes1' }, byId)).toEqual({ costume: 'costume1', shoes: 'shoes1' })
    expect(sanitizeOutfit({ dress: 'dress1', costume: 'costume1' }, byId)).toEqual({ costume: 'costume1' })
  })
  it('랜덤 코디에는 테마옷이 나오지 않는다', () => {
    for (let i = 0; i < 30; i++) expect(randomOutfit(byCategory as never).costume).toBeUndefined()
  })
})


import { ITEMS } from './items'
it('헤어핀과 마법봉은 따로 함께 입고, 예전에 액세서리 칸에 저장한 마법봉은 마법봉 칸으로 옮긴다', () => {
  const pin = ITEMS.find((i) => i.category === 'accessory')!
  const wand = ITEMS.find((i) => i.category === 'wand')!
  const worn = toggleItem(toggleItem({}, pin), wand)
  expect(worn).toEqual({ accessory: pin.id, wand: wand.id })
  const byId = { [pin.id]: pin, [wand.id]: wand }
  expect(sanitizeOutfit({ accessory: wand.id }, byId)).toEqual({ wand: wand.id })
})

it('수염은 헤어핀과 따로 칸이 있어서 함께 쓸 수 있다', () => {
  const pin = ITEMS.find((i) => i.category === 'accessory' && !i.gift)!
  const beard = ITEMS.find((i) => i.id === 'accessory_santa_beard')!
  expect(beard.category).toBe('beard')
  const worn = toggleItem(toggleItem({}, pin), beard)
  expect(worn).toEqual({ accessory: pin.id, beard: beard.id })
  expect(sanitizeOutfit(worn, { [pin.id]: pin, [beard.id]: beard })).toEqual(worn)
})

it('산타 모자는 모자 칸이라 헤어핀·수염과 함께 쓸 수 있다', () => {
  const pin = ITEMS.find((i) => i.category === 'accessory' && !i.gift)!
  const hat = ITEMS.find((i) => i.id === 'hat_santa')!
  const beard = ITEMS.find((i) => i.id === 'accessory_santa_beard')!
  expect(hat.category).toBe('hat')
  const worn = toggleItem(toggleItem(toggleItem({}, pin), beard), hat)
  expect(worn).toEqual({ accessory: pin.id, beard: beard.id, hat: hat.id })
})
