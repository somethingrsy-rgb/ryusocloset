import { useRef, useState } from 'react'
import { useI18n } from '../i18n'
import { backupName, makeBackup, parseBackup, restoreBackup } from '../lib/backup'
import { AVATARS, MAX_NAME, avatarName, customName, setAvatar, setAvatarName, type Avatar } from '../lib/avatars'
import { AvatarHead } from './AvatarHead'
import { useAvatar } from '../lib/useAvatar'
import { RefreshButton } from './RefreshButton'
import { Modal } from './Modal'
import { devOn, devUndo, setDevOn } from '../lib/xmasCalendar'

interface Props {
  onSaveOutfit: () => Promise<void>
  onOpenOutfits: () => void
  onBackground: () => void
  onCamera: () => void
  savedCount: number
  sound: boolean
  onSound: () => void
  onLang: () => void
  onXmasDev: () => void
  onClose: () => void
  onToast: (message: string) => void
}

/** 지금 고른 아바타의 이름 바꾸기: 비우면 기본 이름으로 돌아간다 */
function NameField({ avatar, lang }: { avatar: Avatar; lang: 'ko' | 'en' }) {
  const [draft, setDraft] = useState(() => customName(avatar))
  const ko = lang === 'ko'
  return (
    <label className="mb-3 flex items-center gap-2 rounded-2xl bg-petal/50 px-4 py-2 font-semibold">
      <span className="shrink-0 text-sm">✏️ {ko ? '이름' : 'Name'}</span>
      <input
        value={draft}
        maxLength={MAX_NAME}
        placeholder={avatar.name[lang]}
        aria-label={ko ? `${avatar.name.ko}의 이름 바꾸기` : `Rename ${avatar.name.en}`}
        onChange={(e) => { setDraft(e.target.value); setAvatarName(avatar.id, e.target.value) }}
        onBlur={() => setDraft(customName(avatar))}
        className="min-h-10 min-w-0 flex-1 rounded-xl bg-white px-3 text-base font-bold outline-none focus:ring-2 focus:ring-blush"
      />
      {draft && (
        <button type="button" onClick={() => { setDraft(''); setAvatarName(avatar.id, '') }} className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-cocoa-soft">
          {ko ? '기본 이름' : 'Default'}
        </button>
      )}
    </label>
  )
}

const row = 'flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl bg-petal/50 px-4 text-left font-semibold'

export function SettingsSheet({ sound, onSound, onLang, onClose, onToast, onSaveOutfit, onOpenOutfits, savedCount, onBackground, onCamera, onXmasDev }: Props) {
  const { lang, t } = useI18n()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [dev, setDev] = useState(devOn)
  const avatar = useAvatar()

  const save = async () => {
    setBusy(true)
    try {
      const text = JSON.stringify(await makeBackup())
      const file = new File([text], backupName(), { type: 'application/json' })
      // 폰에서는 공유 창(카카오톡·드라이브 등)으로 바로 보낼 수 있으면 그걸 쓰고, 아니면 파일로 내려받는다
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: t('backupShareTitle') })
          onToast(t('backupDone'))
          return
        } catch (e) {
          if ((e as DOMException)?.name === 'AbortError') return
        }
      }
      const url = URL.createObjectURL(file)
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      onToast(t('backupDone'))
    } catch {
      onToast(t('backupFail'))
    } finally {
      setBusy(false)
    }
  }

  const load = async (file: File | undefined) => {
    if (!file) return
    const b = parseBackup(await file.text())
    if (!b) return onToast(t('restoreInvalid'))
    if (!window.confirm(t('restoreConfirm'))) return
    setBusy(true)
    if (await restoreBackup(b)) {
      onToast(t('restoreDone'))
      setTimeout(() => window.location.reload(), 600)
    } else {
      setBusy(false)
      onToast(t('restoreFail'))
    }
  }

  return (
    <Modal title={t('settings')} onClose={onClose}>
      <h3 className="mb-2 text-sm font-bold">🧑 {lang === 'ko' ? '아바타' : 'Avatar'}</h3>
      <div className="mb-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={lang === 'ko' ? '아바타 선택' : 'Choose avatar'}>
        {AVATARS.map((a) => (
          <button
            key={a.id}
            role="radio"
            aria-checked={a.id === avatar.id}
            onClick={() => setAvatar(a.id)}
            className={`flex flex-col items-center gap-1 rounded-2xl bg-petal/50 p-2 font-bold ${a.id === avatar.id ? 'ring-2 ring-blush' : ''}`}
          >
            <AvatarHead avatar={a} />
            <span className="text-sm">{avatarName(a, lang)}{a.id === avatar.id ? ' ✓' : ''}</span>
          </button>
        ))}
      </div>
      <NameField key={avatar.id} avatar={avatar} lang={lang} />
      <div className="space-y-2 pb-2">
        <RefreshButton />
        <button className={row} onClick={onBackground}><span>🖼️ {t('background')}</span></button>
        <button className={row} onClick={onCamera}><span>📷 {t('exportImage')}</span></button>
        <button className={row} onClick={onSound} aria-pressed={sound}>
          <span>{sound ? '🔊' : '🔇'} {t('soundSetting')}</span>
          <span className="text-sm text-cocoa-soft">{sound ? t('on') : t('off')}</span>
        </button>
        <button className={row} onClick={onLang}>
          <span>🌐 {t('languageSetting')}</span>
          <span className="text-sm text-cocoa-soft">{lang === 'ko' ? '한국어' : 'English'}</span>
        </button>
      </div>

      <h3 className="mt-3 mb-2 text-sm font-bold">👗 {lang === 'ko' ? '코디 보관' : 'Saved outfits'}</h3>
      <div className="space-y-2">
        <button className={row} disabled={busy} onClick={async () => { setBusy(true); try { await onSaveOutfit() } finally { setBusy(false) } }}><span>💾 {t('saveOutfit')}</span></button>
        <button className={row} disabled={busy} onClick={onOpenOutfits}><span>📒 {t('myOutfits')}</span><span className="text-sm text-cocoa-soft">{savedCount}</span></button>
      </div>
      <h3 className="mt-3 mb-1 text-sm font-bold">☁️ {t('backupTitle')}</h3>
      <p className="mb-3 text-sm leading-relaxed text-cocoa-soft">{t('backupHint')}</p>
      <div className="space-y-2">
        <button disabled={busy} onClick={save} className="min-h-12 w-full rounded-full bg-blush px-4 font-bold text-white shadow disabled:opacity-50">
          📤 {t('backupMake')}
        </button>
        <button disabled={busy} onClick={() => fileRef.current?.click()} className="min-h-12 w-full rounded-full bg-petal px-4 font-bold shadow-sm disabled:opacity-50">
          📥 {t('restoreFile')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label={t('restoreFile')}
          onChange={(e) => {
            void load(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      <h3 className="mt-4 mb-2 text-sm font-bold">🛠 개발자 모드</h3>
      <div className="space-y-2 pb-2">
        <button className={row} aria-pressed={dev} onClick={() => {
          if (dev) { const n = devUndo(); setDev(false); onToast(`개발자 모드를 껐어요 · 받은 선물 ${n}칸을 되돌렸어요`) } else { setDevOn(true); setDev(true); onToast('개발자 모드: 12~24일 칸을 전부 열 수 있어요') }
        }}>
          <span>🎄 크리스마스 선물 12~24일 전부 열기</span>
          <span className="text-sm text-cocoa-soft">{dev ? '켜짐' : '꺼짐'}</span>
        </button>
        {dev && <button className={row} onClick={() => { onXmasDev(); onClose() }}><span>🎁 캘린더 열기</span></button>}
        {dev && <p className="m-0 text-xs leading-relaxed text-cocoa-soft">확인이 끝나면 위 버튼을 눌러 끄세요. 이 모드로 받은 선물(옷·칼·트리·코인)이 모두 원래대로 돌아가요.</p>}
      </div>
    </Modal>
  )
}
