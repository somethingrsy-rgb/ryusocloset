import { playTap } from '../lib/sound'
import { useState, useSyncExternalStore } from 'react'
import { subscribeGame, gameVersion, isRoomLocked } from '../lib/game'
import { useI18n } from '../i18n'
import { ROOM_ITEMS, ROOM_THEMES, isCustomRoomItem } from '../lib/room'
import { assetUrl } from '../lib/items'
import { hiddenCount, visible } from '../lib/hidden'
import { useItemsVersion } from '../lib/useItemsVersion'
import type { RoomItemDef, RoomState, RoomTab } from '../lib/roomTypes'

const TABS: { id: RoomTab; icon: string; ko: string; en: string }[] = [
  { id: 'theme', icon: '🎀', ko: '아이템', en: 'Items' },
  { id: 'background', icon: '🏠', ko: '벽·바닥', en: 'Wall & floor' },
]

/** 위쪽 칩의 '기본': 테마가 없는 가구·벽 장식·조명 */
const BASE_CHIP = 'base'

/** 아이템 탭: 위쪽 칩으로 거른다. 기본 = 가구·벽 장식·조명, 전체 = 모두, 그 밖에는 각 테마(캠핑 포함)의 소품 */
const inTab = (d: RoomItemDef, tab: RoomTab, chip?: string) => {
  if (tab === 'background') return false
  if (chip === BASE_CHIP) return !d.theme
  return !chip || d.theme === chip
}

interface Props {
  /** 내 방(기본) 또는 캠핑 */
  scene?: 'room' | 'camp'
  room: RoomState
  onLoadCamp?: () => void
  onAdd: (def: RoomItemDef) => void
  /** '내 소품 추가' 버튼 (지금 보고 있는 탭을 알려준다) */
  onAddCustom: (tab: RoomTab) => void
  onRemoveCustom: (def: RoomItemDef) => void
  /** 이 탭에서 숨긴 물건 되돌리기 */
  onRestore: (defs: RoomItemDef[]) => void
  /** 벽(배경)·바닥 고르기. id 가 undefined 면 기본 */
  onBackground?: (part: 'wall' | 'floor', id: string | undefined) => void
  /** 처음 열 때 보여 줄 테마 소품 묶음(여행 장소에서 "방 꾸미기"로 들어왔을 때) */
  initialTheme?: string
}

export function RoomTray({ scene = 'room', room, onAdd, onAddCustom, onRemoveCustom, onRestore, onBackground, onLoadCamp, initialTheme }: Props) {
  useItemsVersion()
  useSyncExternalStore(subscribeGame, gameVersion)
  const { lang, t } = useI18n()
  const tabs = TABS
  const [tab, setTab] = useState<RoomTab>(tabs[0].id)
  /** 아이템 탭에서 보는 묶음: 처음엔 기본(가구·벽 장식·조명) (벽·바닥과는 상관없이 목록만 거른다) */
  const [themeFilter, setThemeFilter] = useState<string | undefined>(initialTheme ?? BASE_CHIP)
  const inThisTab = ROOM_ITEMS.filter((d) => inTab(d, tab, themeFilter) && !(d.gift && isRoomLocked(d)))
  const items = visible(inThisTab)
  const nHidden = hiddenCount(inThisTab.map((d) => d.id))
  const count = (id: string) => room.items.filter((p) => p.itemId === id).length
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" className="flex shrink-0 gap-1 overflow-x-auto px-2 pt-2 pb-1">
        {tabs.map((tb) => {
          const active = tb.id === tab
          return (
            <button
              key={tb.id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(tb.id)}
              className={`flex min-h-14 min-w-12 shrink-0 flex-1 flex-col items-center justify-center rounded-2xl px-1 text-2xl transition ${
                active ? 'bg-blush text-white shadow' : 'bg-petal/70 hover:bg-petal'
              }`}
            >
              <span aria-hidden>{tb.icon}</span>
              <span className={`text-[10px] leading-tight font-semibold ${active ? 'text-white' : 'text-cocoa-soft'}`}>{tb[lang]}</span>
            </button>
          )
        })}
      </div>
      {tab === 'theme' && scene === 'room' && (
        <div className="scroll-thin flex shrink-0 gap-1.5 overflow-x-auto px-2 pt-1 pb-1.5">
          {[{ id: BASE_CHIP as string | undefined, icon: '🛋️', ko: '기본', en: 'Basic' }, { id: undefined as string | undefined, icon: '✨', ko: '전체', en: 'All' }, ...ROOM_THEMES].map((th) => {
            const on = themeFilter === th.id
            return (
              <button
                key={th.id ?? 'default'}
                aria-pressed={on}
                onClick={() => setThemeFilter(th.id)}
                className={`flex min-h-10 shrink-0 items-center gap-1 rounded-full px-3 text-[13px] font-bold whitespace-nowrap ring-2 transition ${
                  on ? 'bg-blush text-white ring-blush' : 'bg-white text-cocoa-soft ring-petal'
                }`}
              >
                <span aria-hidden>{th.icon}</span>
                {th[lang]}
              </button>
            )
          })}
        </div>
      )}
      {tab === 'background' && scene === 'room' ? (
        <div role="tabpanel" className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {(['wall', 'floor'] as const).map((part) => {
            const current = part === 'wall' ? room.wallId : room.floorId
            const options = [{ id: undefined as string | undefined, ko: '기본', en: 'Default', icon: '🏠' }, ...ROOM_THEMES]
            return (
              <section key={part} className="mb-3">
                <h3 className="mb-1.5 text-xs font-bold text-cocoa-soft">{part === 'wall' ? t('wallTitle') : t('floorTitle')}</h3>
                <ul className="grid grid-cols-4 gap-2">
                  {options.map((o) => {
                    const on = current === o.id
                    const dir = o.id ? `assets/themes/${o.id}` : 'assets/room'
                    return (
                      <li key={o.id ?? 'default'}>
                        <button
                          aria-pressed={on}
                          aria-label={`${part === 'wall' ? t('wallTitle') : t('floorTitle')}: ${o[lang]}`}
                          onClick={() => onBackground?.(part, o.id)}
                          className={`flex w-full flex-col items-center gap-1 rounded-2xl bg-white p-1 ring-2 transition active:scale-95 ${
                            on ? 'ring-blush shadow-md' : 'ring-petal hover:ring-blush/50'
                          }`}
                        >
                          <span
                            className={`block w-full overflow-hidden rounded-xl bg-petal ${part === 'wall' ? 'aspect-[3/4]' : 'aspect-[2/1]'}`}
                          >
                            <img
                              src={assetUrl(o.id === 'camp' ? (part === 'wall' ? 'assets/camp/wall_day.webp' : 'assets/camp/floor.webp') : `${dir}/${part}_thumb.webp`)}
                              alt=""
                              loading="lazy"
                              draggable={false}
                              className="h-full w-full object-cover"
                            />
                          </span>
                          <span className="max-w-full truncate text-[10px] leading-tight font-semibold text-cocoa-soft">{o[lang]}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      ) : (
      <div role="tabpanel" className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {tab === 'theme' && themeFilter === 'camp' && onLoadCamp && <button className="mb-2 min-h-11 w-full rounded-full bg-petal px-3 text-xs font-bold" onClick={onLoadCamp}>{lang === 'ko' ? '이전에 꾸민 캠핑 불러오기' : 'Load your previous campsite'}</button>}
        <ul className="grid grid-cols-4 gap-2">
          <li>
            <button
              onClick={() => onAddCustom(tab)}
              aria-label={t('addProp')}
              title={t('addProp')}
              className="flex aspect-square w-full flex-col items-center justify-center rounded-2xl bg-petal/60 text-blush-deep ring-2 ring-dashed ring-blush/60 transition active:scale-95"
            >
              <span aria-hidden className="text-3xl leading-none font-bold">+</span>
              <span className="mt-0.5 text-[10px] leading-tight font-semibold">{t('addProp')}</span>
            </button>
          </li>
          {items.map((d) => {
            const n = count(d.id)
            const locked = isRoomLocked(d)
            return (
              <li key={d.id} className="relative">
                <button
                  disabled={locked}
                  onClick={() => { playTap(); onAdd(d) }}
                  aria-label={locked ? (lang === 'ko' ? '여행에서 찾을 아이템' : 'Find this item on your travels') : d.name[lang]}
                  title={d.name[lang]}
                  className="relative flex aspect-square w-full items-center justify-center rounded-2xl bg-white p-1 ring-2 ring-petal transition hover:ring-blush/50 active:scale-95"
                >
                  <img src={assetUrl(d.thumb)} alt="" loading="lazy" draggable={false} className="h-full w-full object-contain" style={locked ? { filter: 'brightness(0) opacity(.25)' } : undefined} />
                  {locked && <span className="absolute top-1 right-1 text-sm">🔒</span>}
                  {n > 0 && (
                    <span className="absolute top-1 right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-blush px-1 text-[11px] font-bold text-white">
                      {n}
                    </span>
                  )}
                </button>
                {(
                  <button
                    aria-label={`${t('removeItem')}: ${d.name[lang]}`}
                    title={t('removeItem')}
                    onClick={() => window.confirm(t(isCustomRoomItem(d) ? 'removeItemConfirm' : 'hideItemConfirm')) && onRemoveCustom(d)}
                    className="absolute -top-1 -left-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs text-cocoa-soft shadow ring-1 ring-black/10"
                  >
                    ✕
                  </button>
                )}
                <p className="mt-0.5 truncate text-center text-[10px] font-semibold text-cocoa-soft">{locked ? (lang === 'ko' ? '여행에서 찾아요' : 'Find while traveling') : d.name[lang]}</p>
              </li>
            )
          })}
        </ul>
        {nHidden > 0 && (
          <button
            onClick={() => onRestore(inThisTab)}
            className="mt-3 min-h-11 w-full rounded-full bg-petal/70 px-4 text-sm font-semibold text-cocoa-soft"
          >
            ↩ {t('restoreHidden', { n: nHidden })}
          </button>
        )}
      </div>
      )}
    </div>
  )
}
