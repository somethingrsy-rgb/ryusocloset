/**
 * 🎄 크리스마스 캘린더: 12월 12일부터 24일까지 하루에 한 칸씩만 열 수 있고, 칸마다 선물이 들어 있다.
 * 선물로 받는 칼·산타 옷은 상점에서 못 산다. 어느 칸을 열었는지는 이 기기에 저장한다.
 */
import { actFarm } from './farm'
import { findItem, unfindItem } from './game'
import { getFarm } from './farm'
import { addOwned, getOwned, removeOwned, setWeapon } from './weapons'
import { addTreePart, emptyTree, removeTreePart, saveTree, treeGot, type TreePart } from './xmasTree'

export const XMAS_FIRST = 12
export const XMAS_LAST = 24
export type XmasGift =
  | { kind: 'coin'; amount: number; name: string }
  | { kind: 'item'; id: string; name: string; icon: string }
  | { kind: 'room'; id: string; name: string; icon: string }
  | { kind: 'weapon'; id: string; name: string; icon: string }
  | { kind: 'tree'; part: TreePart; name: string; icon: string }

/** 날짜별 선물(12일 ~ 24일) */
export const XMAS_GIFTS: Record<number, XmasGift> = {
  12: { kind: 'tree', part: 'tree', name: '크리스마스 나무', icon: 'xmas/icon_tree.webp' },
  13: { kind: 'tree', part: 'lights', name: '트리 전구', icon: 'xmas/icon_lights.webp' },
  14: { kind: 'tree', part: 'orn', name: '트리 구슬 39종', icon: 'xmas/icon_orn.webp' },
  15: { kind: 'item', id: 'shoes_santa_boots', name: '산타 부츠', icon: 'assets/thumbs/shoes_santa_boots.webp' },
  16: { kind: 'item', id: 'costume_santa_suit', name: '산타 옷(테마옷)', icon: 'assets/thumbs/costume_santa_suit.webp' },
  17: { kind: 'item', id: 'accessory_santa_beard', name: '산타 수염', icon: 'assets/thumbs/accessory_santa_beard.webp' },
  18: { kind: 'coin', amount: 30, name: '코인 30개' },
  19: { kind: 'weapon', id: 'sword_xmas_candy', name: '사탕 지팡이 칼', icon: 'travel/sword/xmas_candy_up.webp' },
  20: { kind: 'room', id: 'furniture_snow_globe', name: '크리스마스 스노우볼', icon: 'assets/room/thumbs/gift_snow_globe.webp' },
  21: { kind: 'weapon', id: 'sword_xmas_ice', name: '얼음 별 칼', icon: 'travel/sword/xmas_ice_up.webp' },
  22: { kind: 'item', id: 'hat_santa', name: '산타 모자', icon: 'assets/thumbs/hat_santa.webp' },
  23: { kind: 'coin', amount: 100, name: '코인 100개' },
  24: { kind: 'weapon', id: 'sword_xmas_ginger', name: '진저브레드 대검', icon: 'travel/sword/xmas_ginger_up.webp' },
}

const KEY = 'ryuso.xmas.opened'
const stamp = (day: number, now: Date) => `${now.getFullYear()}-${day}`
const load = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] } }

/** 선물 순서를 바꾸기 전에 12~14일 칸을 이미 열었던 사람에게, 새로 12~14일에 들어간 트리 선물을 채워 준다(한 번만) */
const MIGRATE_KEY = 'ryuso.xmas.v2'
function migrate(now: Date) {
  try {
    if (localStorage.getItem(MIGRATE_KEY)) return
    localStorage.setItem(MIGRATE_KEY, '1')
    for (let d = 12; d <= 14; d++) { const g = XMAS_GIFTS[d]; if (g.kind === 'tree' && load().includes(stamp(d, now))) addTreePart(g.part) }
  } catch { /* 이번만 */ }
}

/** 오늘이 캘린더의 몇 일째 칸인지(12월 12~24일이 아니면 0) */
export const xmasToday = (now = new Date()) => (now.getMonth() === 11 && now.getDate() >= XMAS_FIRST && now.getDate() <= XMAS_LAST ? now.getDate() : 0)
export const isOpened = (day: number, now = new Date()) => { migrate(now); return load().includes(stamp(day, now)) }
/** 지금 열 수 있는 마지막 칸(12월 12일부터는 오늘까지, 24일이 지나도 24일까지). 아직이면 0 */
export const openLimit = (now = new Date()) => (now.getMonth() === 11 && now.getDate() >= XMAS_FIRST ? Math.min(now.getDate(), XMAS_LAST) : 0)
/** 못 받고 지나간 칸도 열 수 있다: 이 칸이 지금 열 수 있고 아직 안 열렸는지 */
export const canOpenDay = (day: number, now = new Date()) => day >= XMAS_FIRST && day <= openLimit(now) && !!XMAS_GIFTS[day] && !isOpened(day, now)
/** 아직 안 받은 칸 중 가장 이른 날(열 수 있는 것이 없으면 0) */
export const pendingDay = (now = new Date()) => { for (let d = XMAS_FIRST; d <= openLimit(now); d++) if (canOpenDay(d, now)) return d; return 0 }
/** 아직 안 받은 칸 수 */
export const pendingCount = (now = new Date()) => { let n = 0; for (let d = XMAS_FIRST; d <= openLimit(now); d++) if (canOpenDay(d, now)) n++; return n }

/** 선물을 준다. 되돌릴 수 있게 "새로 받은 것"을 돌려준다(코인은 준 만큼) */
function grant(gift: XmasGift): DevLog | null {
  const log: DevLog = {}
  if (gift.kind === 'coin') { if (actFarm({ type: 'earn', amount: gift.amount }) !== 'saved') return null; log.coin = gift.amount }
  else if (gift.kind === 'tree') { if (!treeGot()[gift.part]) log.part = gift.part; addTreePart(gift.part) }
  else if (gift.kind === 'item' || gift.kind === 'room') { if (findItem(gift.id)) log.found = gift.id }
  else { if (!getOwned().has(gift.id)) log.weapon = gift.id; addOwned(gift.id); setWeapon(gift.id) }
  return log
}

/** 칸을 연다: 선물을 주고 돌려준다(오늘까지의 칸만, 이미 열었으면 null). 날을 안 주면 가장 이른 안 받은 칸 */
export function openToday(now = new Date(), which?: number): { day: number; gift: XmasGift } | null {
  const day = which ?? pendingDay(now)
  const gift = XMAS_GIFTS[day]
  if (!day || !gift || !canOpenDay(day, now)) return null
  if (!grant(gift)) return null
  try { localStorage.setItem(KEY, JSON.stringify([...load(), stamp(day, now)])) } catch { /* 이번만 */ }
  return { day, gift }
}

// ───── 개발자 모드: 12~24일 칸을 날짜와 상관없이 열어 보고, 끄면 그때 받은 선물을 되돌린다 ─────
export interface DevLog { coin?: number; found?: string; weapon?: string; part?: TreePart }
const DEV_KEY = 'ryuso.xmas.dev', DEV_LOG_KEY = 'ryuso.xmas.dev.log'
const devLog = (): Record<string, DevLog> => { try { const v = JSON.parse(localStorage.getItem(DEV_LOG_KEY) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
export const devOn = () => { try { return localStorage.getItem(DEV_KEY) === '1' } catch { return false } }
export const setDevOn = (on: boolean) => { try { if (on) localStorage.setItem(DEV_KEY, '1'); else localStorage.removeItem(DEV_KEY) } catch { /* 이번만 */ } }
/** 개발자 모드에서 칸을 연다(이미 연 칸은 null) */
export function openDay(day: number, now = new Date()): { day: number; gift: XmasGift } | null {
  const gift = XMAS_GIFTS[day]
  if (!devOn() || !gift || isOpened(day, now)) return null
  const log = grant(gift)
  if (!log) return null
  try {
    localStorage.setItem(KEY, JSON.stringify([...load(), stamp(day, now)]))
    localStorage.setItem(DEV_LOG_KEY, JSON.stringify({ ...devLog(), [stamp(day, now)]: log }))
  } catch { /* 이번만 */ }
  return { day, gift }
}
/** 개발자 모드로 받은 선물을 모두 되돌리고 모드를 끈다. 되돌린 칸 수를 돌려준다 */
export function devUndo(): number {
  const logs = devLog(); const keys = Object.keys(logs)
  for (const k of keys) {
    const l = logs[k]
    if (l.coin) actFarm({ type: 'spend', amount: Math.min(l.coin, getFarm().coins) })
    if (l.found) unfindItem(l.found)
    if (l.weapon) removeOwned(l.weapon)
    if (l.part) { removeTreePart(l.part); if (l.part === 'tree') saveTree(emptyTree()) }
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(load().filter((x) => !keys.includes(x))))
    localStorage.removeItem(DEV_LOG_KEY)
  } catch { /* 이번만 */ }
  setDevOn(false)
  return keys.length
}
