import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

function stubStorage() {
  const data = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), key: (i: number) => [...data.keys()][i] ?? null, get length() { return data.size } })
}
const load = async () => ({ x: await import('./xmasCalendar'), items: await import('./items'), game: await import('./game'), w: await import('./weapons'), farm: await import('./farm') })
const at = (d: number, y = 2026) => new Date(y, 11, d, 10)

beforeEach(() => { vi.resetModules(); stubStorage() })
afterEach(() => vi.unstubAllGlobals())

describe('크리스마스 캘린더', () => {
  it('12월 12~24일에만 열리고 그 밖에는 0', async () => {
    const { x } = await load()
    expect(x.xmasToday(at(11))).toBe(0)
    expect(x.xmasToday(at(12))).toBe(12)
    expect(x.xmasToday(at(14))).toBe(14)
    expect(x.xmasToday(at(24))).toBe(24)
    expect(x.xmasToday(at(25))).toBe(0)
    expect(x.xmasToday(new Date(2026, 10, 20))).toBe(0)
  })
  it('12일부터 24일까지 모든 칸에 선물이 있다', async () => {
    const { x } = await load()
    for (let d = x.XMAS_FIRST; d <= x.XMAS_LAST; d++) expect(x.XMAS_GIFTS[d]).toBeTruthy()
  })
  it('하루에 한 번만 열린다', async () => {
    const { x } = await load()
    for (const d of [12, 13]) x.openToday(at(14), d)
    expect(x.pendingDay(at(14))).toBe(14)
    expect(x.openToday(at(14), 14)?.day).toBe(14)
    expect(x.isOpened(14, at(14))).toBe(true)
    expect(x.pendingDay(at(14))).toBe(0)
    expect(x.openToday(at(14), 14)).toBeNull()
    expect(x.pendingDay(at(15))).toBe(15)
  })
  it('못 받고 지나간 칸도 열 수 있다(15일에 12·13·14일 선물도)', async () => {
    const { x } = await load()
    expect(x.openToday(at(11))).toBeNull()
    expect(x.pendingCount(at(15))).toBe(4)
    expect(x.openToday(at(15))?.day).toBe(12)
    expect(x.openToday(at(15), 14)?.day).toBe(14)
    expect(x.openToday(at(15), 16)).toBeNull() // 아직 안 온 날은 못 연다
    expect(x.pendingCount(at(15))).toBe(2)
    expect(x.pendingCount(at(30))).toBe(11) // 24일이 지나도 못 받은 것은 24일까지 열 수 있다
    expect(x.openToday(at(15), 13)?.day).toBe(13)
    expect(x.openToday(at(15), 15)?.day).toBe(15)
    expect(x.pendingCount(at(15))).toBe(0)
  })
  it('선물 옷은 받기 전엔 잠겨 있고 받으면 풀린다(상점·길에서는 못 구한다)', async () => {
    const { x, items, game } = await load()
    let n = 0
    for (const g of Object.values(x.XMAS_GIFTS)) if (g.kind === 'item') {
      const it = items.ITEM_BY_ID[g.id]
      expect(it?.gift).toBe(true)
      expect(game.inPool(it)).toBe(false)
      expect(game.isLocked(it)).toBe(true)
      game.findItem(g.id)
      expect(game.isLocked(it)).toBe(false)
      n++
    }
    expect(n).toBe(4)
  })
  it('선물 칼은 기존 검보다 세고 처음엔 없다', async () => {
    const { x, w } = await load()
    const old = Math.max(...w.WANDS.filter((s) => s.sword && !s.gift).map((s) => s.power))
    const gifts = w.WANDS.filter((s) => s.gift)
    expect(gifts).toHaveLength(3)
    for (const s of gifts) { expect(s.power).toBeGreaterThan(old); expect(w.getOwned().has(s.id)).toBe(false) }
    expect(x.openToday(at(19), 19)?.gift).toMatchObject({ kind: 'weapon', id: 'sword_xmas_candy' })
    expect(w.getOwned().has('sword_xmas_candy')).toBe(true)
  })
  it('스노우볼은 받기 전엔 방 꾸미기에 안 보이고 받으면 보인다', async () => {
    const { x, game } = await load()
    const room = await import('./room')
    const d = room.ROOM_ITEM_BY_ID['furniture_snow_globe']
    expect(d?.gift).toBe(true)
    expect(game.isRoomLocked(d)).toBe(true)
    expect(x.openToday(at(20), 20)?.gift).toMatchObject({ kind: 'room', id: 'furniture_snow_globe' })
    expect(game.isRoomLocked(d)).toBe(false)
  })
  it('올려 준 아이템 8개가 모두 캘린더 선물에 들어 있고 12일 첫 칸부터 아이템이다', async () => {
    const { x } = await load()
    const ids = Object.values(x.XMAS_GIFTS).flatMap((g) => ('id' in g ? [g.id] : []))
    expect(new Set(ids).size).toBe(8)
    expect(x.XMAS_GIFTS[12].kind).not.toBe('coin')
  })
  it('코인 선물은 코인을 준다', async () => {
    const { x, farm } = await load()
    const before = farm.getFarm().coins
    x.openToday(at(23), 23)
    expect(farm.getFarm().coins).toBe(before + 100)
  })
  it('예전 순서로 12일 칸을 이미 열었던 사람은 새 12일 선물(나무)을 한 번 채워 받는다', async () => {
    const { x } = await load()
    const t = await import('./xmasTree')
    localStorage.setItem('ryuso.xmas.opened', JSON.stringify([`${at(12).getFullYear()}-12`]))
    expect(x.isOpened(12, at(12))).toBe(true)
    expect(t.treeGot().tree).toBe(true)
  })
  it('나무·전구·구슬 선물은 트리 재료로 모인다', async () => {
    const { x } = await load()
    const t = await import('./xmasTree')
    expect(t.treeGot()).toEqual({ tree: false, lights: false, orn: false })
    x.openToday(at(14), 12); x.openToday(at(14), 13); x.openToday(at(14), 14)
    expect(t.treeGot()).toEqual({ tree: true, lights: true, orn: true })
  })
  it('개발자 모드: 날짜와 상관없이 전부 열 수 있고, 끄면 받은 선물이 원래대로 돌아간다', async () => {
    const { x, game, w, farm } = await load()
    const t = await import('./xmasTree')
    expect(x.openDay(24, at(1))).toBeNull() // 꺼져 있으면 못 연다
    x.setDevOn(true)
    const coins0 = farm.getFarm().coins
    for (let d = x.XMAS_FIRST; d <= x.XMAS_LAST; d++) expect(x.openDay(d, at(1))?.day).toBe(d)
    expect(x.openDay(12, at(1))).toBeNull() // 한 번 연 칸은 또 못 연다
    expect(t.treeGot()).toEqual({ tree: true, lights: true, orn: true })
    expect(game.isFound('shoes_santa_boots')).toBe(true)
    expect(w.getOwned().has('sword_xmas_ginger')).toBe(true)
    expect(farm.getFarm().coins).toBe(coins0 + 130)
    expect(x.devUndo()).toBe(13)
    expect(x.devOn()).toBe(false)
    expect(t.treeGot()).toEqual({ tree: false, lights: false, orn: false })
    expect(game.isFound('shoes_santa_boots')).toBe(false)
    expect(w.getOwned().has('sword_xmas_ginger')).toBe(false)
    expect(farm.getFarm().coins).toBe(coins0)
    expect(x.isOpened(12, at(1))).toBe(false)
  })
})
