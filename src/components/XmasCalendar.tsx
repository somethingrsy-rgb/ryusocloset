/** 🎄 크리스마스 캘린더: 오늘 칸을 누르면 상자가 열리면서 선물이 튀어 나온다 */
import { useEffect, useState, type CSSProperties } from 'react'
import { assetUrl } from '../lib/items'
import { playServe, playTap } from '../lib/sound'
import { WEAPON_BY_ID } from '../lib/weapons'
import { XMAS_FIRST, XMAS_LAST, XMAS_GIFTS, canOpenDay, devOn, isOpened, openDay, openToday, pendingCount, xmasToday, type XmasGift } from '../lib/xmasCalendar'

// 그림(756×1344)에서 24칸의 자리(%)
const IW = 756, IH = 1344
const COLS = [[47, 201], [216, 371], [386, 540], [555, 709]]
const ROWS = [[320, 444], [456, 580], [592, 717], [728, 853], [865, 990], [1000, 1126]]
const tileBox = (day: number) => {
  const r = Math.floor((day - 1) / 4), c = (day - 1) % 4
  return { left: `${(COLS[c][0] / IW) * 100}%`, top: `${(ROWS[r][0] / IH) * 100}%`, width: `${((COLS[c][1] - COLS[c][0]) / IW) * 100}%`, height: `${((ROWS[r][1] - ROWS[r][0]) / IH) * 100}%` }
}
const giftText = (g: XmasGift) => {
  if (g.kind === 'coin') return '코인으로 맛있는 걸 사 봐요!'
  if (g.kind === 'tree') return g.part === 'tree' ? '산책에서 🎄 버튼으로 나만의 트리를 심어요(한 그루)' : g.part === 'lights' ? '트리 꾸미기에서 전구를 켜요' : '구슬 39종을 한꺼번에! 하나를 여러 번 달 수 있어요'
  if (g.kind === 'room') return '내 방 꾸미기에서 놓을 수 있어요 · 상점에서는 못 사요'
  if (g.kind === 'item') return '옷장에서 입어 볼 수 있어요 · 상점에서는 못 사요'
  const w = WEAPON_BY_ID[g.id]
  return w ? `${w.fx} ${w.skill} · 한 번에 💖 ${w.power}칸 (기존 검보다 세요!) · 상점에서는 못 사요` : ''
}

export function XmasCalendar({ onClose }: { onClose: () => void }) {
  const dev = devOn()
  const today = xmasToday()
  const [target, setTarget] = useState(0)
  const [, bump] = useState(0)
  const [stage, setStage] = useState<'idle' | 'shake' | 'pop'>('idle')
  const [got, setGot] = useState<{ day: number; gift: XmasGift } | null>(null)
  useEffect(() => {
    if (stage !== 'shake') return
    const t = setTimeout(() => { const r = dev ? openDay(target) : openToday(new Date(), target); if (r) { setGot(r); setStage('pop'); playServe(); bump((n) => n + 1) } else setStage('idle') }, 900)
    return () => clearTimeout(t)
  }, [stage])
  const canOpen = (day: number) => (dev ? day >= XMAS_FIRST && day <= XMAS_LAST && !isOpened(day) : canOpenDay(day))
  const open = (day: number) => { if (stage === 'idle' && canOpen(day)) { playTap(); setTarget(day); setStage('shake') } }
  /** (개발자 모드) 안 열린 칸을 한꺼번에 연다 */
  const openAll = () => { for (let d = XMAS_FIRST; d <= XMAS_LAST; d++) openDay(d); bump((n) => n + 1) }
  return (
    <div role="dialog" aria-label="크리스마스 캘린더" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 p-2" onClick={(e) => { if (e.target === e.currentTarget && stage !== 'shake') onClose() }}>
      <style>{`
        @keyframes xc-shake{0%,100%{transform:rotate(0)}20%{transform:rotate(-8deg) scale(1.06)}40%{transform:rotate(8deg) scale(1.1)}60%{transform:rotate(-8deg) scale(1.1)}80%{transform:rotate(6deg) scale(1.06)}}
        @keyframes xc-glow{0%,100%{box-shadow:0 0 0 2px #ffe27a,0 0 10px 2px #ffd34a}50%{box-shadow:0 0 0 3px #fff3b0,0 0 22px 8px #ffd34a}}
        @keyframes xc-lid{0%{transform:translateY(0) rotate(0);opacity:1}100%{transform:translateY(-170px) rotate(-38deg);opacity:0}}
        @keyframes xc-pop{0%{transform:translateY(60px) scale(.2);opacity:0}55%{transform:translateY(-95px) scale(1.3);opacity:1}78%{transform:translateY(-40px) scale(.95)}100%{transform:translateY(-62px) scale(1.08);opacity:1}}
        @keyframes xc-spark{0%{transform:translate(0,0) scale(.3);opacity:1}100%{transform:translate(var(--dx),var(--dy)) scale(1.1);opacity:0}}
        @keyframes xc-spin{0%{transform:rotate(0)}100%{transform:rotate(360deg)}}
      `}</style>
      <div className="relative max-h-full" style={{ aspectRatio: `${IW}/${IH}`, height: 'min(100%, calc(100vw * 1344 / 756))' }}>
        <img src={assetUrl('xmas/calendar.webp')} alt="" draggable={false} className="absolute inset-0 h-full w-full rounded-2xl object-cover shadow-2xl" />
        {Array.from({ length: 24 }, (_, k) => k + 1).map((day) => {
          const gift = XMAS_GIFTS[day]
          const live = canOpen(day)
          const done = !!gift && isOpened(day)
          const dim = !live && !done && !dev
          return (
            <button key={day} aria-label={`${day}일 칸${done ? ' (열었어요)' : live ? (day === today ? ' (오늘, 눌러서 열기)' : ' (못 받은 선물, 눌러서 열기)') : ''}`} disabled={!live || done || stage !== 'idle'} onClick={() => open(day)}
              className="absolute grid place-items-center overflow-hidden rounded-lg border-0 bg-transparent p-0" style={{ ...tileBox(day), animation: live && !done ? (stage === 'shake' ? 'xc-shake .35s infinite' : 'xc-glow 1.2s infinite') : undefined }}>
              {dim && <span className="absolute inset-0 grid place-items-center bg-[#2b1a16]/60 text-lg">{day < XMAS_FIRST ? '' : '🔒'}</span>}
              {done && gift && (
                <span className="absolute inset-0 grid place-items-center bg-gradient-to-b from-[#3b3a6b] to-[#6a6fbb]">
                  {gift.kind === 'coin' ? <span className="text-2xl">🪙</span> : gift.kind === 'weapon'
                    ? <span className="grid aspect-square h-[92%] rotate-45 place-items-center"><img src={assetUrl(gift.icon)} alt="" className="h-full w-full object-contain" /></span>
                    : <img src={assetUrl(gift.icon)} alt="" className="h-[80%] w-[80%] object-contain" />}
                </span>
              )}
              {live && !done && <span className="absolute right-1 bottom-1 rounded-full bg-[#ff4d6d] px-1.5 text-[10px] font-black text-white">열기!</span>}
            </button>
          )
        })}
        {!today && !dev && !pendingCount() && <p className="absolute inset-x-6 top-[22%] m-0 rounded-2xl bg-white/90 p-3 text-center text-sm font-black text-[#b3101c]">크리스마스 캘린더는 12월 12일부터 24일까지 열려요 🎄</p>}
        {dev && stage === 'idle' && !got && <button onClick={openAll} className="absolute inset-x-8 -bottom-1 m-0 rounded-full bg-[#2b6cb0] py-2 text-center text-xs font-black text-white shadow">🛠 개발자 모드: 안 열린 칸 모두 열기</button>}
        {!dev && today > 0 && stage === 'idle' && !got && <p className="absolute inset-x-8 -bottom-1 m-0 rounded-full bg-white/95 py-1.5 text-center text-xs font-black text-[#b3101c] shadow">{pendingCount() ? (pendingCount() > 1 ? `못 받은 선물이 ${pendingCount()}개 있어요! 반짝이는 칸을 눌러 보세요 🎁` : '반짝이는 칸을 눌러 보세요 🎁') : '오늘 선물은 다 받았어요! 내일 또 와요 🎁'}</p>}
        {stage !== 'idle' && (
          <div className="absolute inset-0 grid place-items-center rounded-2xl bg-black/55" onClick={() => { if (stage === 'pop') { setStage('idle'); setGot(null) } }}>
            <div className="relative grid w-[78%] place-items-center">
              {/* 상자: 흔들리다 뚜껑이 날아가고 선물이 튀어 나온다 */}
              <div className="relative h-36 w-36" style={{ animation: stage === 'shake' ? 'xc-shake .4s infinite' : undefined }}>
                <div className="absolute right-0 bottom-0 left-0 h-24 rounded-b-2xl bg-[#c4121f] shadow-lg"><div className="mx-auto h-full w-6 bg-[#ffd34a]" /></div>
                <div className="absolute right-[-6px] left-[-6px] h-[52px] rounded-xl bg-[#e0283a] shadow" style={{ top: 'calc(100% - 96px - 44px)', animation: stage === 'pop' ? 'xc-lid .7s ease-out forwards' : undefined }}><div className="mx-auto h-full w-6 bg-[#ffd34a]" /><span className="absolute -top-4 left-1/2 -translate-x-1/2 text-3xl">🎀</span></div>
                {stage === 'pop' && got && (
                  <div className="absolute bottom-16 left-1/2 -ml-16 flex h-32 w-32 items-center justify-center" style={{ animation: 'xc-pop .9s ease-out forwards' }}>
                    {got.gift.kind === 'coin' ? <span className="text-7xl">🪙</span> : <img src={assetUrl(got.gift.icon)} alt="" className="max-h-full max-w-full object-contain drop-shadow-[0_0_14px_#ffe27a]" />}
                  </div>
                )}
                {stage === 'pop' && Array.from({ length: 10 }, (_, i) => {
                  const a = (i / 10) * Math.PI * 2
                  return <span key={i} className="absolute top-8 left-1/2 text-xl" style={{ ['--dx' as string]: `${Math.cos(a) * 120}px`, ['--dy' as string]: `${Math.sin(a) * 100 - 40}px`, animation: 'xc-spark .9s ease-out forwards' } as CSSProperties}>{i % 2 ? '✨' : '⭐'}</span>
                })}
              </div>
              {stage === 'pop' && got && (
                <div className="mt-24 w-full rounded-3xl bg-white p-3 text-center shadow-2xl">
                  <p className="m-0 text-base font-black text-[#b3101c]">🎁 {got.day}일 선물: {got.gift.name}!</p>
                  <p className="m-0 mt-1 text-xs leading-snug font-bold text-[#6b4b52]">{giftText(got.gift)}</p>
                  <button onClick={() => { playTap(); setStage('idle'); setGot(null) }} className="mt-2 min-h-10 rounded-full bg-[#c4121f] px-6 text-sm font-black text-white">고마워요!</button>
                </div>
              )}
            </div>
          </div>
        )}
        <button aria-label="닫기" onClick={() => { if (stage !== 'shake') { playTap(); onClose() } }} className="absolute top-2 right-2 grid h-9 w-9 place-items-center rounded-full border-0 bg-white/90 text-lg font-black text-[#b3101c] shadow">✕</button>
      </div>
    </div>
  )
}
