/** 마법에 걸린 몬스터들과 대왕 몬스터 도감(산책·농장·카페 3D 가 같이 쓴다) */
/** 마법에 걸린 몬스터(무서운 얼굴 → 마법이 풀리면 귀여운 얼굴). 그림 크기(가로·세로), stage = 몇 단계부터 나오는지 */
export const MONSTERS: { id: string; name: string; size: readonly [number, number]; stage: number }[] = [
  { id: 'gn_green', name: '초록 나무 난쟁이', size: [273, 480], stage: 0 },
  { id: 'gn_pink', name: '쿠키 난쟁이', size: [280, 480], stage: 0 },
  { id: 'gn_orange', name: '코코아 난쟁이', size: [322, 480], stage: 0 },
  { id: 'gn_yellow', name: '선물 난쟁이', size: [291, 480], stage: 1 },
  { id: 'gn_blue', name: '눈꽃 난쟁이', size: [290, 480], stage: 1 },
  { id: 'gn_red', name: '종 난쟁이', size: [322, 480], stage: 2 },
  { id: 'gn_purple', name: '별빛 난쟁이', size: [366, 480], stage: 2 },
]
/** 단계: 몬스터를 이만큼 구하면 다음 친구들이 나오기 시작한다 */
export const STAGE_AT = [0, 10, 25]
export const stageOf = (rescued: number) => STAGE_AT.filter((n) => rescued >= n).length - 1
export const nextStageIn = (rescued: number) => { const n = STAGE_AT.find((x) => x > rescued); return n === undefined ? null : n - rescued }
/** 같이 사냥으로 마법을 풀어 준 대왕 몬스터 도감(이 기기에 저장) */
export const DEX_KEY = 'ryuso.walk.bossDex'
export const loadDex = (): string[] => { try { const v = JSON.parse(localStorage.getItem(DEX_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && MONSTERS.some((m) => m.id === x)) : [] } catch { return [] } }
/** 도감에 넣는다. 처음 들어왔으면 true */
export function addDex(id: string): boolean {
  const cur = loadDex()
  if (cur.includes(id)) return false
  try { localStorage.setItem(DEX_KEY, JSON.stringify([...cur, id])) } catch { /* 이번만 */ }
  dexListeners.forEach((f) => f())
  return true
}
const dexListeners = new Set<() => void>()
export const subscribeDex = (f: () => void) => { dexListeners.add(f); return () => { dexListeners.delete(f) } }
