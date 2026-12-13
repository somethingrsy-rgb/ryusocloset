import roomData from '../data/room-items.json'
import campData from '../data/camp-items.json'
import themeData from '../data/themes.json'
import { decorForPlace } from './travelDecor'
import themeItemData from '../data/theme-items.json'
import giftRoomData from '../data/giftRoomItems.json'
import { notifyItemsChanged } from './items'
import { CANVAS_H, CANVAS_W } from './layers'
import {
  AVATAR_BASE_W,
  AVATAR_FEET_RATIO,
  MAX_PLACED,
  MAX_SCALE,
  MIN_SCALE,
  ROOM_EXTRA,
  ROOM_H,
  ROOM_W,
  type AvatarPlacement,
  type Placed,
  type RoomGroup,
  type RoomItemDef,
  type RoomState,
  type Selection,
} from './roomTypes'

/** 내 방 물건과 캠핑 용품(group: 'camp')은 같은 목록에 들어 있고, 화면(트레이)에서 group 으로 나눠 보여 준다 */
export const ROOM_ITEMS: RoomItemDef[] = [
  ...(roomData as RoomItemDef[]),
  ...(campData as RoomItemDef[]),
  ...(themeItemData as RoomItemDef[]),
  ...(giftRoomData as RoomItemDef[]),
]

/** 내 방의 테마(벽지·바닥 묶음). floorH 는 바닥 이미지 높이(논리 px) */
export interface RoomTheme {
  id: string
  ko: string
  en: string
  icon: string
  floorH: number
}
export const ROOM_THEMES: RoomTheme[] = [...themeData as RoomTheme[], { id: 'camp', ko: '캠핑', en: 'Camping', icon: '⛺', floorH: 500 }]
export const ROOM_THEME_BY_ID: Record<string, RoomTheme> = Object.fromEntries(ROOM_THEMES.map((t) => [t.id, t]))
export const ROOM_ITEM_BY_ID: Record<string, RoomItemDef> = Object.fromEntries(ROOM_ITEMS.map((d) => [d.id, d]))

/** 내가 추가한 방 물건 (customItems.ts 가 불러오고 저장한다) */
export const CUSTOM_ROOM_PREFIX = 'customroom_'
export const isCustomRoomItem = (d: Pick<RoomItemDef, 'id'>) => d.id.startsWith(CUSTOM_ROOM_PREFIX)

export function unregisterCustomRoomItem(id: string, silent = false) {
  const d = ROOM_ITEM_BY_ID[id]
  if (!d) return
  ROOM_ITEMS.splice(ROOM_ITEMS.indexOf(d), 1)
  delete ROOM_ITEM_BY_ID[id]
  if (!silent) notifyItemsChanged()
}
export function registerCustomRoomItem(d: RoomItemDef, silent = false) {
  unregisterCustomRoomItem(d.id, true)
  ROOM_ITEMS.unshift(d)
  ROOM_ITEM_BY_ID[d.id] = d
  if (!silent) notifyItemsChanged()
}

/** 처음 보는 캠핑장: 텐트 + 모닥불 + 의자 + 랜턴 + 아바타 */
export function defaultCamp(): RoomState {
  const mk = (itemId: string, uid: string): Placed => {
    const d = ROOM_ITEM_BY_ID[itemId]
    return { uid, itemId, x: d?.x ?? ROOM_W / 2, y: d?.y ?? 1300, scale: 1, flip: false }
  }
  const items = [mk('camp_tent', 'c1'), mk('camp_campfire', 'c2'), mk('camp_chair', 'c3'), mk('camp_lantern', 'c4')].filter((p) => ROOM_ITEM_BY_ID[p.itemId])
  return { avatar: { x: 720, y: 1420, scale: 1, flip: false }, items }
}

export const DEFAULT_AVATAR: AvatarPlacement = { x: 760, y: 1395, scale: 1, flip: false }

/** 처음 보는 방: 창문 + 러그 + 곰돌이 소파 + 아바타 */
export function defaultRoom(): RoomState {
  const mk = (itemId: string, uid: string, over: Partial<Placed> = {}): Placed => {
    const d = ROOM_ITEM_BY_ID[itemId]
    return { uid, itemId, x: d?.x ?? ROOM_W / 2, y: d?.y ?? 1240, scale: 1, flip: false, ...over }
  }
  const items = [
    mk('wall_window_day', 'd1', { x: 543, y: 640 }),
    mk('rug_stripe', 'd2', { x: 543, y: 1350 }),
    mk('furniture_sofa_bear', 'd3', { x: 360, y: 1255 }),
  ].filter((p) => ROOM_ITEM_BY_ID[p.itemId])
  return { avatar: { ...DEFAULT_AVATAR }, items }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const clampX = (x: number) => clamp(x, -ROOM_EXTRA, ROOM_W + ROOM_EXTRA)
const clampY = (y: number) => clamp(y, 0, ROOM_H + 30)
export const clampScale = (s: number) => clamp(s, MIN_SCALE, MAX_SCALE)

export function itemSize(def: RoomItemDef, scale: number) {
  const w = def.baseWidth * scale
  return { w, h: (w * def.h) / def.w }
}
export function avatarSize(scale: number) {
  const w = AVATAR_BASE_W * scale
  return { w, h: (w * CANVAS_H) / CANVAS_W }
}

/** 새 물건을 놓는다. 가득 찼으면 null. 같은 물건이 이미 있으면 살짝 비껴 놓는다. */
export function addItem(state: RoomState, def: RoomItemDef, uid: string): RoomState | null {
  if (state.items.length >= MAX_PLACED) return null
  const same = state.items.filter((p) => p.itemId === def.id).length
  const off = same * 46 * (same % 2 ? 1 : -1)
  const placed: Placed = { uid, itemId: def.id, x: clampX(def.x + off), y: clampY(def.y + Math.abs(off) / 3), scale: 1, flip: false }
  return { ...state, items: [...state.items, placed] }
}

export function removeItem(state: RoomState, uid: string): RoomState {
  return { ...state, items: state.items.filter((p) => p.uid !== uid) }
}

function mapSel(
  state: RoomState,
  sel: NonNullable<Selection>,
  f: (p: { x: number; y: number; scale: number; flip: boolean; zb?: number; rot?: number }) => { x: number; y: number; scale: number; flip: boolean; zb?: number; rot?: number },
): RoomState {
  if (sel.kind === 'avatar') return { ...state, avatar: { ...state.avatar, ...f(state.avatar) } }
  return { ...state, items: state.items.map((p) => (p.uid === sel.uid ? { ...p, ...f(p) } : p)) }
}

export const moveTo = (s: RoomState, sel: NonNullable<Selection>, x: number, y: number) =>
  mapSel(s, sel, (p) => ({ ...p, x: clampX(x), y: clampY(y) }))
export const moveBy = (s: RoomState, sel: NonNullable<Selection>, dx: number, dy: number) =>
  mapSel(s, sel, (p) => ({ ...p, x: clampX(p.x + dx), y: clampY(p.y + dy) }))
export const setScale = (s: RoomState, sel: NonNullable<Selection>, scale: number) =>
  mapSel(s, sel, (p) => ({ ...p, scale: clampScale(scale) }))
export const scaleBy = (s: RoomState, sel: NonNullable<Selection>, factor: number) =>
  mapSel(s, sel, (p) => ({ ...p, scale: clampScale(p.scale * factor) }))
/** 기울기는 -180~180 도, 0 에 가까우면 없앤다 */
const normRot = (d: number) => {
  const r = ((((d + 180) % 360) + 360) % 360) - 180
  return Math.abs(r) < 0.5 ? undefined : Math.round(r * 10) / 10
}
export const setRot = (s: RoomState, sel: NonNullable<Selection>, deg: number) => mapSel(s, sel, (p) => ({ ...p, rot: normRot(deg) }))
export const rotateBy = (s: RoomState, sel: NonNullable<Selection>, deg: number) => mapSel(s, sel, (p) => ({ ...p, rot: normRot((p.rot ?? 0) + deg) }))
export const toggleFlip = (s: RoomState, sel: NonNullable<Selection>) => mapSel(s, sel, (p) => ({ ...p, flip: !p.flip }))

/** 겹치는 순서 한 칸 바꾸기: 앞(dir=1)/뒤(dir=-1)로 이웃한 물건과 쌓이는 값을 맞바꾼다. 갈 데가 없으면 그대로. */
export function shiftLayer(state: RoomState, sel: NonNullable<Selection>, dir: 1 | -1): RoomState {
  const order = drawables(state)
  const i = order.findIndex((d) => sameSelection(d.sel, sel))
  const j = i + dir
  if (i < 0 || j < 0 || j >= order.length) return state
  const [a, b] = [order[i], order[j]]
  const round = (v: number) => Math.round(v * 100) / 100
  // 기본 순서 = 지금 쌓이는 값 - 지금 순서 조절값
  const zb = (d: Drawable) => (d.sel.kind === 'avatar' ? state.avatar.zb : state.items.find((p) => d.sel.kind === 'item' && p.uid === d.sel.uid)?.zb) ?? 0
  let next = mapSel(state, a.sel, (p) => ({ ...p, zb: round(b.z - (a.z - zb(a))) }))
  next = mapSel(next, b.sel, (p) => ({ ...p, zb: round(a.z - (b.z - zb(b))) }))
  return next
}
export function canShiftLayer(state: RoomState, sel: NonNullable<Selection>, dir: 1 | -1): boolean {
  const order = drawables(state)
  const i = order.findIndex((d) => sameSelection(d.sel, sel))
  return i >= 0 && i + dir >= 0 && i + dir < order.length
}

export function getPlacement(state: RoomState, sel: NonNullable<Selection>) {
  if (sel.kind === 'avatar') return state.avatar
  return state.items.find((p) => p.uid === sel.uid)
}

/** 저장된 겹침 순서 조절값 검증 (없거나 0 이면 넣지 않는다) */
const rotOf = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? (normRot(v) === undefined ? {} : { rot: normRot(v) }) : {})
const zbOf = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v !== 0 ? { zb: clamp(v, -6000, 6000) } : {})

/** 저장된 데이터를 검증해 안전한 상태로 만든다 */
export function sanitizeRoom(raw: unknown, base: RoomState = defaultRoom()): RoomState {
  if (!raw || typeof raw !== 'object') return base
  const r = raw as { avatar?: unknown; items?: unknown; night?: unknown; themeId?: unknown; wallId?: unknown; floorId?: unknown }
  const night = r.night === true ? { night: true } : {}
  const known = (v: unknown) => (typeof v === 'string' && ROOM_THEME_BY_ID[v] ? v : undefined)
  // 예전에 테마 하나로 벽·바닥을 함께 저장했던 방(themeId)은 벽과 바닥에 같은 걸 고른 것으로 옮긴다
  const wall = known(r.wallId) ?? known(r.themeId)
  const floor = known(r.floorId) ?? known(r.themeId)
  const extra = { ...night, ...(wall ? { wallId: wall } : {}), ...(floor ? { floorId: floor } : {}) }
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  const a = (r.avatar ?? {}) as Record<string, unknown>
  const avatar: AvatarPlacement = {
    x: clampX(num(a.x, DEFAULT_AVATAR.x)),
    y: clampY(num(a.y, DEFAULT_AVATAR.y)),
    scale: clampScale(num(a.scale, 1)),
    flip: a.flip === true,
    ...zbOf(a.zb),
    ...rotOf(a.rot),
  }
  if (!Array.isArray(r.items)) return { ...extra, avatar, items: base.items }
  const seen = new Set<string>()
  const items: Placed[] = []
  for (const it of r.items as Record<string, unknown>[]) {
    if (!it || typeof it.itemId !== 'string' || !ROOM_ITEM_BY_ID[it.itemId]) continue
    let uid = typeof it.uid === 'string' && it.uid ? it.uid : `r${items.length}`
    while (seen.has(uid)) uid += '_'
    seen.add(uid)
    items.push({
      uid,
      itemId: it.itemId,
      x: clampX(num(it.x, ROOM_W / 2)),
      y: clampY(num(it.y, 1240)),
      scale: clampScale(num(it.scale, 1)),
      flip: it.flip === true,
      ...zbOf(it.zb),
      ...rotOf(it.rot),
    })
    if (items.length >= MAX_PLACED) break
  }
  return { ...extra, avatar, items }
}

/* ───── 그리기 순서와 영역 (화면, 터치 판정, PNG 내보내기가 같이 쓴다) ─────
 * 러그 < 벽 장식 < (가구·아바타: 기준점 y 가 클수록 앞) < 조명 효과 */
export interface Drawable {
  sel: NonNullable<Selection>
  key: string
  group: RoomGroup | 'avatar'
  z: number
  /** 이미지가 그려지는 영역 (논리 px) */
  left: number
  top: number
  w: number
  h: number
  /** 기준점(아래 가운데) */
  x: number
  y: number
  flip: boolean
  /** 기울기(도) */
  rot: number
  src?: string
}

const zOf = (group: RoomGroup | 'avatar', y: number, index: number) => {
  switch (group) {
    case 'rug':
      return 100 + index
    case 'wall':
      return 1000 + index
    case 'light':
      return 5000 + index
    default:
      return 2000 + y // furniture, avatar
  }
}

export function drawables(state: RoomState): Drawable[] {
  const out: Drawable[] = []
  state.items.forEach((p, i) => {
    const def = ROOM_ITEM_BY_ID[p.itemId]
    if (!def) return
    const { w, h } = itemSize(def, p.scale)
    out.push({
      sel: { kind: 'item', uid: p.uid },
      key: def.id,
      group: def.group,
      z: zOf(def.group, p.y, i) + (p.zb ?? 0),
      left: p.x - w / 2,
      top: p.y - h,
      w,
      h,
      x: p.x,
      y: p.y,
      flip: p.flip,
      rot: p.rot ?? 0,
      src: def.image,
    })
  })
  const av = state.avatar
  const { w, h } = avatarSize(av.scale)
  // 같은 y 의 가구보다 아바타가 살짝 앞에 오도록 +0.5
  out.push({
    sel: { kind: 'avatar' },
    key: 'avatar',
    group: 'avatar',
    z: zOf('avatar', av.y, 0) + 0.5 + (av.zb ?? 0),
    left: av.x - w / 2,
    top: av.y - h * AVATAR_FEET_RATIO,
    w,
    h,
    x: av.x,
    y: av.y,
    flip: av.flip,
    rot: av.rot ?? 0,
  })
  return out.sort((a, b) => a.z - b.z)
}

/** 바닥에 닿는 물건(그림자를 그린다) */
export const hasContactShadow = (g: Drawable['group']) => g === 'furniture' || g === 'camp' || g === 'avatar'
/** 접지 그림자 크기 비율(폭 기준) */
export const shadowWidthRatio = (g: Drawable['group']) => (g === 'avatar' ? 0.5 : 0.82)

export function sameSelection(a: Selection, b: Selection): boolean {
  if (!a || !b) return a === b
  if (a.kind !== b.kind) return false
  return a.kind === 'avatar' || (b.kind === 'item' && a.uid === b.uid)
}

/** 여행 장소의 기본 모습(그 장소 벽·바닥과 미리 놓아 둔 가구)을 방 꾸미기에서 이어서 꾸밀 수 있는 방으로 만든다 */
export function roomFromDecor(placeId: string, base: RoomState, newUid: () => string): RoomState {
  const items: Placed[] = []
  for (const { item, x, y, width } of decorForPlace(placeId)) {
    const def = ROOM_ITEM_BY_ID[item.id]
    if (!def) continue
    const scale = clampScale(((width / 100) * ROOM_W) / itemSize(def, 1).w)
    items.push({ uid: newUid(), itemId: def.id, x: clampX((x / 100) * ROOM_W), y: clampY((y / 100) * ROOM_H), scale, flip: false })
  }
  return { ...base, wallId: placeId, floorId: placeId, items }
}
