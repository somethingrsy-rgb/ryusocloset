/**
 * 🎄 나만의 크리스마스 트리: 캘린더 선물(나무·전구·구슬 15종)을 모아 산책 숲에 한 그루만 심고 꾸민다.
 * 구슬은 한꺼번에 받고, 하나를 여러 번 달 수 있다. 이 기기에 저장한다.
 */
export type TreePart = 'tree' | 'lights' | 'orn'
export const ORN_IDS = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8'] as const
export const ORN_NAMES: Record<string, string> = {
  r1: '빨간 구슬', r2: '매트 금구슬', r3: '반짝 금구슬', r4: '금별', r5: '빨강 무늬 구슬', r6: '금빛 무늬 구슬', r7: '빨간 열매',
  g1: '초록 구슬', g2: '진초록 구슬', g3: '연두 구슬', g4: '별빛 초록 구슬', g5: '장식 초록 구슬', g6: '줄무늬 초록 구슬', g7: '다이아 초록 구슬', g8: '소용돌이 구슬',
}
/** 구슬 기본 크기(나무 폭 대비) */
export const ORN_BASE: Record<string, number> = { r4: 0.17, r7: 0.16 }
export const ornWidth = (k: string, s: number) => (ORN_BASE[k] ?? 0.12) * s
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

export const emptyTree = (): TreeState => ({ planted: false, x: 0, z: 0, lights: false, items: [], name: '' })
const num = (n: unknown, d: number) => (typeof n === 'number' && Number.isFinite(n) ? n : d)
export const loadTree = (): TreeState => {
  const v = read<Partial<TreeState>>(STATE_KEY)
  if (!v || typeof v !== 'object') return emptyTree()
  const items = Array.isArray(v.items) ? v.items.filter((o) => o && (ORN_IDS as readonly string[]).includes(o.k)).slice(0, ORN_MAX).map((o) => ({ k: o.k, x: num(o.x, 0.5), y: num(o.y, 0.5), s: Math.max(0.5, Math.min(2.2, num(o.s, 1))) })) : []
  return { planted: !!v.planted, x: num(v.x, 0), z: num(v.z, 0), lights: !!v.lights, items, name: typeof v.name === 'string' ? v.name.slice(0, NAME_MAX) : '' }
}
export const saveTree = (t: TreeState) => write(STATE_KEY, t)

/** 나무 그림(폭:높이)을 이 비율로 늘려 쓴다: 더 풍성해 보이게 */
export const TREE_ASPECT = 0.857
/** (x, y)는 나무 상자 안의 0~1 자리. 나무 모양 안쪽일 때만 걸 수 있다 */
export const inTree = (x: number, y: number) => y > 0.03 && y < 0.98 && Math.abs(x - 0.5) <= 0.5 * Math.min(1, y * 1.08 + 0.06)
