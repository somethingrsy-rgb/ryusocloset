/**
 * 🎄 나만의 크리스마스 트리: 캘린더 선물(나무·전구·구슬 15종)을 모아 산책 숲에 한 그루만 심고 꾸민다.
 * 구슬은 한꺼번에 받고, 하나를 여러 번 달 수 있다. 이 기기에 저장한다.
 */
export type TreePart = 'tree' | 'lights' | 'orn'
const N = Array.from({ length: 24 }, (_, i) => `n${String(i + 1).padStart(2, '0')}`)
export const ORN_IDS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', ...N] as const
export const ORN_NAMES: Record<string, string> = {
  r1: '빨간 구슬', r2: '매트 금구슬', r3: '반짝 금구슬', r4: '금별', r5: '빨강 무늬 구슬', r6: '금빛 무늬 구슬', r7: '빨간 열매',
  g1: '초록 구슬', g2: '진초록 구슬', g3: '연두 구슬', g4: '별빛 초록 구슬', g5: '장식 초록 구슬', g6: '줄무늬 초록 구슬', g7: '다이아 초록 구슬', g8: '소용돌이 구슬',
  n01: '금빛 소용돌이 구슬', n02: '금 별꽃', n03: '빨강 마름모 구슬', n04: '줄무늬 방울', n05: '금 그물 구슬', n06: '빨강 세로줄 구슬', n07: '빨강 원무늬 구슬', n08: '크림 가로줄 구슬',
  n09: '금 햇살 구슬', n10: '금빛 별 눈꽃', n11: '빨간 별', n12: '금 눈송이', n13: '크림 무늬 구슬', n14: '크림 줄무늬 구슬', n15: '빨강 점무늬 구슬', n16: '크림 다이아 구슬',
  n17: '원무늬 띠 구슬', n18: '빨강 점무늬 방울', n19: '금 별 탑', n20: '빨강 별무늬 구슬', n21: '크림 꽃 구슬', n22: '빨강 그물 방울', n23: '크림 줄무늬 큰 구슬', n24: '빨강 그물 작은 방울',
}
export const ORN_COUNT = ORN_IDS.length
/** 구슬 기본 크기(나무 폭 대비). 손가락 두 개로 늘리고 줄일 수 있다 */
export const ORN_DEFAULT = 0.075
export const ORN_BASE: Record<string, number> = { r4: 0.1, r7: 0.1, n02: 0.09, n10: 0.09, n11: 0.09, n04: 0.06, n18: 0.06, n19: 0.06, n22: 0.06, n24: 0.06 }
export const S_MIN = 0.3, S_MAX = 3.5
export const ornWidth = (k: string, s: number) => (ORN_BASE[k] ?? ORN_DEFAULT) * s
export const NAME_MAX = 10
export const ORN_MAX = 60
export interface TreeOrn { k: string; x: number; y: number; s: number }
export interface TreeState { planted: boolean; x: number; z: number; lights: boolean; items: TreeOrn[]; name: string }

const GOT_KEY = 'ryuso.xmas.tree.got', STATE_KEY = 'ryuso.xmas.tree.state'
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') as T } catch { return null } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* 이번만 */ } }

export const treeGot = (): Record<TreePart, boolean> => {
  const v = read<string[]>(GOT_KEY)
  const a = Array.isArray(v) ? v : []
  return { tree: a.includes('tree'), lights: a.includes('lights'), orn: a.includes('orn') }
}
export const addTreePart = (p: TreePart) => { const a = (read<string[]>(GOT_KEY) ?? []).filter((x) => typeof x === 'string'); if (!a.includes(p)) write(GOT_KEY, [...a, p]) }

export const removeTreePart = (p: TreePart) => { write(GOT_KEY, (read<string[]>(GOT_KEY) ?? []).filter((x) => x !== p)) }

export const emptyTree = (): TreeState => ({ planted: false, x: 0, z: 0, lights: false, items: [], name: '' })
const num = (n: unknown, d: number) => (typeof n === 'number' && Number.isFinite(n) ? n : d)
export const loadTree = (): TreeState => {
  const v = read<Partial<TreeState>>(STATE_KEY)
  if (!v || typeof v !== 'object') return emptyTree()
  const items = Array.isArray(v.items) ? v.items.filter((o) => o && (ORN_IDS as readonly string[]).includes(o.k)).slice(0, ORN_MAX).map((o) => ({ k: o.k, x: num(o.x, 0.5), y: num(o.y, 0.5), s: Math.max(S_MIN, Math.min(S_MAX, num(o.s, 1))) })) : []
  return { planted: !!v.planted, x: num(v.x, 0), z: num(v.z, 0), lights: !!v.lights, items, name: typeof v.name === 'string' ? v.name.slice(0, NAME_MAX) : '' }
}
export const saveTree = (t: TreeState) => write(STATE_KEY, t)

/** 나무 그림(폭:높이)을 이 비율로 늘려 쓴다: 더 풍성해 보이게 */
export const TREE_ASPECT = 0.857
/** (x, y)는 나무 상자 안의 0~1 자리. 나무 모양 안쪽일 때만 걸 수 있다 */
export const inTree = (x: number, y: number) => y > 0.03 && y < 0.98 && Math.abs(x - 0.5) <= 0.5 * Math.min(1, y * 1.08 + 0.06)

/** 친구들에게 보여 주려고 트리를 짧은 글 한 줄로 바꾼다: 심어 있을 때만. v1|x|z|전구|이름|k:x:y:s,… (x·y 는 0~1000, s 는 ×100) */
export const TREE_WIRE_MAX = 1400
export function encodeTree(t: TreeState): string | null {
  if (!t.planted) return null
  const r = (n: number, m: number) => Math.round(n * m)
  const name = t.name.replace(/[|,:]/g, ' ').trim().slice(0, NAME_MAX)
  return `v1|${r(t.x, 10)}|${r(t.z, 10)}|${t.lights ? 1 : 0}|${name}|${t.items.slice(0, ORN_MAX).map((o) => `${o.k}:${r(o.x, 1000)}:${r(o.y, 1000)}:${r(o.s, 100)}`).join(',')}`
}
/** 받은 글을 트리로(이상하면 null) */
export function decodeTree(v: unknown): TreeState | null {
  if (typeof v !== 'string' || v.length > TREE_WIRE_MAX) return null
  const a = v.split('|')
  if (a.length !== 6 || a[0] !== 'v1') return null
  const x = Number(a[1]) / 10, z = Number(a[2]) / 10
  if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 200 || Math.abs(z) > 200) return null
  const items: TreeOrn[] = []
  for (const e of a[5] ? a[5].split(',').slice(0, ORN_MAX) : []) {
    const [k, ox, oy, os] = e.split(':')
    if (!(ORN_IDS as readonly string[]).includes(k)) continue
    const nx = Number(ox) / 1000, ny = Number(oy) / 1000, ns = Number(os) / 100
    if (![nx, ny, ns].every(Number.isFinite)) continue
    items.push({ k, x: Math.max(0, Math.min(1, nx)), y: Math.max(0, Math.min(1, ny)), s: Math.max(S_MIN, Math.min(S_MAX, ns)) })
  }
  return { planted: true, x, z, lights: a[3] === '1', items, name: a[4].slice(0, NAME_MAX) }
}
