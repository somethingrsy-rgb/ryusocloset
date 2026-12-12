import { useEffect, useRef, useState } from 'react'
import { assetUrl } from '../lib/items'
import { NAME_MAX, ORN_IDS, ORN_MAX, ORN_NAMES, S_MAX, S_MIN, inTree, ornWidth, treeGot, type TreeState } from '../lib/xmasTree'
import { playTap } from '../lib/sound'

/** 🎄 나만의 트리 꾸미기: 구슬을 고르고 나무를 눌러 걸어요. 같은 구슬을 몇 번이든 달 수 있어요 */
export function XmasTreeEditor({ tree, onChange, onMove, onClose }: { tree: TreeState; onChange: (t: TreeState) => void; onMove: () => void; onClose: () => void }) {
  const got = treeGot()
  const [hand, setHand] = useState<string | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<number | null>(null)
  const cur = useRef(tree); cur.current = tree
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])
  const rel = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } }
  const patch = (p: Partial<TreeState>) => onChange({ ...cur.current, ...p })
  const setItems = (items: TreeState['items']) => patch({ items })

  // 손가락(포인터) 위치: 두 개면 구슬 크기를 늘리고 줄인다
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ d0: number; s0: number } | null>(null)
  const dist = () => { const p = [...fingers.current.values()]; return p.length >= 2 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }
  const down = (e: React.PointerEvent) => {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.current.size >= 2) { // 두 번째 손가락: 고른 구슬 크기 조절 시작
      drag.current = null
      if (sel != null && tree.items[sel]) pinch.current = { d0: dist() || 1, s0: tree.items[sel].s }
      return
    }
    const o = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null
    if (o) { setSel(+o.dataset.i!); setHand(null); drag.current = +o.dataset.i!; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); return }
    const p = rel(e)
    if (hand && inTree(p.x, p.y)) {
      if (tree.items.length >= ORN_MAX) return
      playTap(); setItems([...tree.items, { k: hand, x: p.x, y: p.y, s: 1 }]); setSel(tree.items.length)
    } else setSel(null)
  }
  const move = (e: React.PointerEvent) => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pc = pinch.current
    if (pc && fingers.current.size >= 2 && sel != null) {
      const s = Math.max(S_MIN, Math.min(S_MAX, pc.s0 * (dist() / pc.d0)))
      setItems(cur.current.items.map((o, j) => (j === sel ? { ...o, s } : o)))
      return
    }
    const i = drag.current
    if (i == null) return
    const p = rel(e), items = cur.current.items.map((o, j) => (j === i ? { ...o, x: Math.max(0.02, Math.min(0.98, p.x)), y: Math.max(0.02, Math.min(0.98, p.y)) } : o))
    setItems(items)
  }
  const up = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); if (fingers.current.size < 2) pinch.current = null; if (fingers.current.size === 0) drag.current = null }
  const resize = (f: number) => { if (sel != null) setItems(tree.items.map((o, j) => (j === sel ? { ...o, s: Math.max(S_MIN, Math.min(S_MAX, o.s * f)) } : o))) }
  const btn = 'min-h-10 rounded-xl border border-[#e4d9ef] bg-[#f0e6f8] px-3 text-sm font-bold text-[#3a2c4d] disabled:opacity-40'

  return (
    <div role="dialog" aria-label="트리 꾸미기" className="absolute inset-0 z-40 flex flex-col gap-2 overflow-hidden bg-[#1b1530]/95 p-3">
      <div className="flex items-center justify-between">
        <p className="m-0 text-base font-black text-white">🎄 내 트리 꾸미기</p>
        <button aria-label="닫기" onClick={onClose} className="h-10 w-10 rounded-full bg-white/95 text-lg font-bold">✕</button>
      </div>
      {/* 세로: 위에 큰 트리, 아래에 서랍 · 가로: 왼쪽 절반 트리, 오른쪽 절반 서랍 */}
      <div className="flex min-h-0 flex-1 flex-col gap-2 landscape:flex-row">
      <div className="grid h-[52dvh] shrink-0 place-items-center [container-type:size] landscape:h-full landscape:min-w-0 landscape:flex-1">
      <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="relative shrink-0 touch-none overflow-hidden rounded-3xl select-none" style={{ width: 'min(100cqw, 80cqh)', aspectRatio: '4 / 5', background: 'linear-gradient(#2b2f6b 0%,#6a6fbb 55%,#c6c9f0 100%)' }}>
        <div className="absolute -right-[10%] -bottom-[6%] -left-[10%] h-[26%] rounded-t-[50%] bg-[#e8ecff]" />
        <div ref={box} className="absolute bottom-[7%] left-1/2 h-[84%] w-[90%] -translate-x-1/2" style={{ aspectRatio: undefined }}>
          <img src={assetUrl(tree.lights ? 'xmas/tree_lit.webp' : 'xmas/tree.webp')} alt="크리스마스 나무" draggable={false} className="pointer-events-none h-full w-full object-fill drop-shadow-[0_6px_10px_rgba(10,10,40,.45)]" />
          {tree.items.map((o, i) => (
            <div key={i} data-i={i} className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none ${sel === i ? 'rounded-full outline-dashed outline-2 outline-offset-2 outline-white' : ''}`} style={{ width: `${ornWidth(o.k, o.s) * 100}%`, left: `${o.x * 100}%`, top: `${o.y * 100}%` }}>
              <img src={assetUrl(`xmas/orn/${o.k}.webp`)} alt={ORN_NAMES[o.k]} draggable={false} className="pointer-events-none block w-full drop-shadow-[0_2px_3px_rgba(0,0,0,.4)]" />
            </div>
          ))}
          {tree.name && <div className="pointer-events-none absolute -top-[4%] left-1/2 -translate-x-1/2 rounded-full bg-white/95 px-3.5 py-1 text-sm font-black whitespace-nowrap text-[#b3101c]">{tree.name}</div>}
        </div>
        <p className="pointer-events-none absolute inset-x-3 top-2 m-0 text-center text-xs font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,.5)]">{hand ? `나무를 눌러 걸어요 · ${ORN_NAMES[hand]}` : tree.items.length ? '구슬을 끌어서 옮기고, 손가락 두 개로 크기를 바꿔요' : got.orn ? '아래에서 구슬을 골라 보세요' : ''}</p>
      </div>
      </div>
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col gap-2 overflow-y-auto rounded-2xl bg-white p-3 landscape:mx-0 landscape:max-w-none">
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} disabled={!got.lights} onClick={() => { playTap(); patch({ lights: !tree.lights }) }}>{tree.lights ? '💡 전구 끄기' : got.lights ? '💡 전구 켜기' : '💡 전구(13일 선물)'}</button>
          <button className={btn} onClick={() => { playTap(); onMove() }}>📍 여기로 옮기기</button>
        </div>
        <label className="flex items-center gap-2 text-xs font-bold text-[#7d6f93]">트리 이름
          <input aria-label="트리 이름" value={tree.name} maxLength={NAME_MAX} placeholder="이름을 지어 주세요" onChange={(e) => patch({ name: e.target.value.slice(0, NAME_MAX) })} className="min-w-0 flex-1 rounded-xl border border-[#e4d9ef] px-3 py-2 text-sm font-bold text-[#3a2c4d]" />
        </label>
        <p className="m-0 text-xs font-bold text-[#7d6f93]">구슬 (골라서 나무를 눌러요 · 같은 구슬을 계속 달 수 있어요)</p>
        {got.orn ? (
          <div className="grid grid-cols-5 gap-1.5">
            {ORN_IDS.map((k) => (
              <button key={k} aria-label={ORN_NAMES[k]} onClick={() => { playTap(); setHand(hand === k ? null : k); setSel(null) }} className={`grid aspect-[1/1.1] min-h-0 w-full place-items-center overflow-hidden rounded-xl border-2 p-0.5 ${hand === k ? 'border-[#e0457b] bg-white' : 'border-[#e4d9ef] bg-[#f0e6f8]'}`}>
                <img src={assetUrl(`xmas/orn/${k}.webp`)} alt="" className="h-[84%] w-[84%] object-contain" />
              </button>
            ))}
          </div>
        ) : <p className="m-0 text-xs font-bold text-[#7d6f93]">구슬 선물(14일)을 받으면 여기에 모여요</p>}
        {sel != null && (
          <div className="flex flex-wrap gap-2">
            <button className={btn} onClick={() => resize(1.2)}>＋ 크게</button>
            <button className={btn} onClick={() => resize(1 / 1.2)}>－ 작게</button>
            <button className={btn} onClick={() => { setItems(tree.items.filter((_, j) => j !== sel)); setSel(null) }}>지우기</button>
          </div>
        )}
        <div className="flex gap-2">
          <button className={btn} onClick={() => { setItems([]); setSel(null) }}>구슬 모두 떼기</button>
          <button className={`${btn} ml-auto bg-[#e0457b] text-white`} onClick={onClose}>다 꾸몄어요</button>
        </div>
      </div>
      </div>
    </div>
  )
}
