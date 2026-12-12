/**
 * ⛄ 눈사람 만들기(3D 산책): 눈덩이를 밀면서 걸으면 점점 커진다.
 * 몸 → 머리 두 덩이를 굴려서 "놓기"를 누르면, 머리는 어디서 놓아도 몸 위로 날아가 쌓이고 얼굴·목도리·팔이 생긴다.
 * 다 만든 눈사람은 이 기기에 저장해서(최대 12개) 다음에 와도 그 자리에 서 있다.
 */
import * as THREE from 'three'
import { getMp, setMySnow } from '../lib/mp/session'
import { actFarm } from '../lib/farm'
import { playOrder, playServe, playTap } from '../lib/sound'
import type { World } from './world3d'

/** 덩이마다: 처음 크기, 놓을 수 있는 크기, 더 커질 수 있는 크기(반지름) */
export const PARTS = [
  { r0: 0.15, ready: 0.4, cap: 0.65, name: '몸' },
  { r0: 0.13, ready: 0.28, cap: 0.42, name: '머리' },
] as const
/** 굴린 거리 1칸마다 커지는 크기 */
export const GROW = 0.06
const SAVE_KEY = 'ryuso.walk.snowmen'
const MAX_SAVED = 12

export interface SnowSaved { x: number; z: number; r: [number, number]; yaw: number; name?: string }
export interface SnowUi { part: 0 | 1; pct: number; ready: boolean; msg: string | null; /** 다 만들었고 이름을 짓는 중 */ naming?: boolean }
export const NAME_MAX = 10
export const SNOW_WIRE_MAX = 1400
/** 친구들에게 보여 주려고 눈사람들을 짧은 글로: v1|x,z,yaw,r0,r1,이름;… (소수 둘째 자리까지) */
export function encodeSnow(list: SnowSaved[]): string | null {
  if (!list.length) return null
  const f = (n: number) => String(Math.round(n * 100) / 100)
  return 'v1|' + list.slice(-12).map((s) => [f(s.x), f(s.z), f(s.yaw), f(s.r[0]), f(s.r[1]), (s.name ?? '').replace(/[|,;]/g, ' ').slice(0, NAME_MAX)].join(',')).join(';')
}
export function decodeSnow(v: unknown): SnowSaved[] {
  if (typeof v !== 'string' || v.length > SNOW_WIRE_MAX || !v.startsWith('v1|')) return []
  const out: SnowSaved[] = []
  for (const e of v.slice(3).split(';').slice(0, 12)) {
    const a = e.split(',')
    if (a.length !== 6) continue
    const [x, z, yaw, r0, r1] = a.slice(0, 5).map(Number)
    if (![x, z, yaw, r0, r1].every(Number.isFinite) || Math.abs(x) > 200 || Math.abs(z) > 200) continue
    const cl = (r: number, part: 0 | 1) => Math.max(PARTS[part].r0, Math.min(PARTS[part].cap, r))
    out.push({ x, z, yaw, r: [cl(r0, 0), cl(r1, 1)], ...(a[5].trim() ? { name: a[5].trim().slice(0, NAME_MAX) } : {}) })
  }
  return out
}
export interface Snowman {
  start: () => void
  /** 지금 굴리는 덩이를 놓는다 */
  place: () => void
  cancel: () => void
  /** 방금 만든 눈사람에 이름을 붙이고(빈 이름은 건너뜀) 이름짓기를 닫는다 */
  nameLast: (name: string) => void
  active: () => boolean
  /** 굴리는 눈덩이의 자리와 크기(시험·표시용) */
  ballAt: () => { x: number; z: number; r: number } | null
  dispose: () => void
}

export const loadSnowmen = (): SnowSaved[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '[]')
    if (!Array.isArray(v)) return []
    const out: SnowSaved[] = []
    for (const s of v) {
      if (!s || ![s.x, s.z, s.yaw].every(Number.isFinite) || !Array.isArray(s.r) || !s.r.every(Number.isFinite)) continue
      // 예전 3단 눈사람은 몸과 머리만 남긴다
      const name = typeof s.name === 'string' ? s.name.slice(0, NAME_MAX) : undefined
      if (s.r.length === 3) out.push({ x: s.x, z: s.z, yaw: s.yaw, name, r: [s.r[0], s.r[2]] })
      else if (s.r.length === 2) out.push({ x: s.x, z: s.z, yaw: s.yaw, name, r: [s.r[0], s.r[1]] })
    }
    return out.slice(-MAX_SAVED)
  } catch { return [] }
}
const saveSnowmen = (list: SnowSaved[]) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(list.slice(-MAX_SAVED))) } catch { /* 이번만 */ } }
/** 굴린 거리 → 크기 */
export const radiusFor = (part: 0 | 1, rolled: number) => Math.min(PARTS[part].cap, PARTS[part].r0 + rolled * GROW)
/** 쌓는 높이: [몸, 머리] 중심의 높이(눈덩이끼리 조금 겹친다) */
export const stackY = (r: readonly [number, number]): [number, number] => [r[0], 2 * r[0] + 0.85 * r[1]]

export function attachSnowman(w: World, opts: { bounds: number; onUi: (ui: SnowUi | null) => void }): Snowman {
  const { scene, keep } = w
  const snowMat = keep(new THREE.MeshLambertMaterial({ color: 0xf2f7ff, emissive: 0x7f94b8, emissiveIntensity: 0.12 }))
  const sphere = keep(new THREE.SphereGeometry(1, 28, 20))
  const mk = (r: number) => { const m = new THREE.Mesh(sphere, snowMat); m.scale.setScalar(r); m.castShadow = true; return m }
  const dark = keep(new THREE.MeshLambertMaterial({ color: 0x222233 }))
  const orange = keep(new THREE.MeshLambertMaterial({ color: 0xff8a2a }))
  const red = keep(new THREE.MeshLambertMaterial({ color: 0xd8223a }))
  const brown = keep(new THREE.MeshLambertMaterial({ color: 0x7a4a26 }))
  const cone = keep(new THREE.ConeGeometry(1, 1, 12))
  const cyl = keep(new THREE.CylinderGeometry(1, 1, 1, 10))
  const torus = keep(new THREE.TorusGeometry(1, 0.28, 8, 20))

  // 굴리는 덩이 밑에 깔리는 분홍 동그라미(작을 때도 잘 보이게)
  const pinkMat = keep(new THREE.MeshBasicMaterial({ color: 0xff5fa8, transparent: true, opacity: 0.85, depthWrite: false }))
  const ringGeo = keep(new THREE.RingGeometry(0.8, 1, 40))
  const ringGeo2 = keep(new THREE.CircleGeometry(1, 40))
  const pinkDisc = keep(new THREE.MeshBasicMaterial({ color: 0xff9ccb, transparent: true, opacity: 0.35, depthWrite: false }))
  const marker = new THREE.Group()
  const ringM = new THREE.Mesh(ringGeo, pinkMat); ringM.rotation.x = -Math.PI / 2; marker.add(ringM)
  const discM = new THREE.Mesh(ringGeo2, pinkDisc); discM.rotation.x = -Math.PI / 2; marker.add(discM)
  marker.position.y = 0.03; marker.visible = false; scene.add(marker)
  const syncMarker = (tm = 0) => {
    if (!on || !ball) { marker.visible = false; return }
    marker.visible = true
    marker.position.x = rolling.x; marker.position.z = rolling.z
    marker.scale.setScalar(Math.max(0.55, rolling.r * 1.5) * (1 + 0.06 * Math.sin(tm * 5)))
  }

  /** 이름표(항상 카메라를 보는 글자판) */
  const label = (name: string, y: number) => {
    if (typeof document === 'undefined') return new THREE.Object3D()
    const c = document.createElement('canvas'); c.width = 256; c.height = 64
    const x = c.getContext('2d')
    if (x) {
      x.fillStyle = 'rgba(255,255,255,0.92)'; x.beginPath(); x.roundRect(4, 4, 248, 56, 28); x.fill()
      x.fillStyle = '#2b5f8f'; x.font = '900 32px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 128, 34, 224)
    }
    const tex = keep(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace
    const sp = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })))
    sp.scale.set(2.2, 0.55, 1); sp.position.y = y
    return sp
  }

  /** 얼굴·목도리·팔을 붙인 완성 눈사람(앞은 +z) */
  const build = (s: SnowSaved) => {
    const g = new THREE.Group()
    const y = stackY(s.r)
    for (let i = 0; i < 2; i++) { const b = mk(s.r[i]); b.position.y = y[i]; g.add(b) }
    const [rb, rh] = s.r
    const hy = y[1]
    const eye = (sx: number) => { const e = new THREE.Mesh(sphere, dark); e.scale.setScalar(rh * 0.1); e.position.set(sx * rh * 0.3, hy + rh * 0.22, rh * 0.9); g.add(e) }
    eye(-1); eye(1)
    const nose = new THREE.Mesh(cone, orange); nose.scale.set(rh * 0.12, rh * 0.55, rh * 0.12); nose.rotation.x = Math.PI / 2; nose.position.set(0, hy + rh * 0.02, rh * 1.15); g.add(nose)
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(sphere, dark); b.scale.setScalar(rb * 0.08); b.position.set(0, y[0] + rb * (0.4 - i * 0.35), rb * 0.94); g.add(b) }
    const scarf = new THREE.Mesh(torus, red); scarf.scale.set(rh * 0.85, rh * 0.85, rh * 0.85); scarf.rotation.x = Math.PI / 2; scarf.position.y = hy - rh * 0.78; g.add(scarf)
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(cyl, brown); arm.scale.set(0.045, rb * 1.3, 0.045)
      arm.rotation.z = sx * 1.1; arm.position.set(sx * (rb + rb * 0.5), y[0] + rb * 0.45, 0); g.add(arm)
    }
    const hatBrim = new THREE.Mesh(cyl, dark); hatBrim.scale.set(rh * 0.85, 0.03, rh * 0.85); hatBrim.position.y = hy + rh * 0.88; g.add(hatBrim)
    const hatTop = new THREE.Mesh(cyl, dark); hatTop.scale.set(rh * 0.5, rh * 0.7, rh * 0.5); hatTop.position.y = hy + rh * 0.88 + rh * 0.35; g.add(hatTop)
    if (s.name) g.add(label(s.name, hy + rh * 2.1 + 0.3))
    g.position.set(s.x, 0, s.z)
    g.rotation.y = s.yaw
    scene.add(g)
    const ob = { x: s.x, z: s.z, r: s.r[0] * 0.95 }
    w.obstacles.push(ob)
    return { g, ob }
  }
  const built: { g: THREE.Group; ob: { x: number; z: number; r: number } }[] = []
  const saved = loadSnowmen()
  for (const s of saved) built.push(build(s))
  setMySnow(encodeSnow(saved))
  // 같이 놀기 중인 친구들이 만든 눈사람도 보인다
  const friendsBuilt = new Map<string, { key: string; list: { g: THREE.Group; ob: { x: number; z: number; r: number } }[] }>()
  const dropFriend = (uid: string) => { const f = friendsBuilt.get(uid); if (!f) return; for (const o of f.list) { scene.remove(o.g); const i = w.obstacles.indexOf(o.ob); if (i >= 0) w.obstacles.splice(i, 1) } friendsBuilt.delete(uid) }
  let pollT = 0
  w.onFrame((dt) => {
    pollT += dt; if (pollT < 0.5) return
    pollT = 0
    const mp = getMp(), seen = new Set<string>()
    if (mp.status === 'on') for (const [uid, str] of Object.entries(mp.snow)) {
      if (uid === mp.uid) continue
      seen.add(uid)
      if (friendsBuilt.get(uid)?.key === str) continue
      dropFriend(uid)
      friendsBuilt.set(uid, { key: str, list: decodeSnow(str).map(build) })
    }
    for (const uid of [...friendsBuilt.keys()]) if (!seen.has(uid)) dropFriend(uid)
  })

  // 지금 만드는 중
  let on = false, part: 0 | 1 = 0, rolled = 0, ball: THREE.Mesh | null = null, prevX = 0, prevZ = 0
  const placedR: number[] = []
  const placedMeshes: THREE.Mesh[] = []
  let body = { x: 0, z: 0 }
  let rolling: { x: number; z: number; r: number } = { x: 0, z: 0, r: PARTS[0].r0 }
  let anim: { m: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; arc: number; done: () => void } | null = null
  let lastPct = -1, lastReady = false, toast: string | null = null, toastT = 0
  const radius = () => radiusFor(part, rolled)
  const pushUi = () => {
    if (!on) { opts.onUi(null); return }
    const r = rolling.r, p = PARTS[part]
    const pct = Math.min(100, Math.round(((r - p.r0) / (p.ready - p.r0)) * 100))
    opts.onUi({ part, pct, ready: r >= p.ready - 1e-6, msg: toast })
    lastPct = pct; lastReady = r >= p.ready - 1e-6
  }
  const spawnBall = () => {
    rolled = 0
    // 덩이는 늘 내 앞에서 시작한다(몸을 찾으러 가지 않아도 된다)
    const fx = w.me.x + w.me.dir * 1.6, fz = w.me.z + 0.4
    rolling = { x: Math.max(-opts.bounds + 2, Math.min(opts.bounds - 2, fx)), z: Math.max(-opts.bounds + 2, Math.min(opts.bounds - 2, fz)), r: PARTS[part].r0 }
    if (!ball) { ball = mk(1); scene.add(ball) }
    ball.scale.setScalar(rolling.r); ball.position.set(rolling.x, rolling.r, rolling.z)
    pushUi()
  }
  const say = (m: string) => { toast = m; toastT = 2.2; pushUi() }
  const clearWip = () => {
    if (ball) { scene.remove(ball); ball = null }
    for (const m of placedMeshes) scene.remove(m)
    placedMeshes.length = 0; placedR.length = 0; anim = null
    const i = w.obstacles.findIndex((o) => o === wipOb); if (i >= 0) w.obstacles.splice(i, 1)
    wipOb = null
  }
  let wipOb: { x: number; z: number; r: number } | null = null

  const start = () => {
    if (on) return
    on = true; part = 0; body = { x: w.me.x, z: w.me.z }; placedR.length = 0; spawnBall(); playTap()
    say('눈덩이를 밀면서 걸어 보세요 ⛄')
  }
  const finish = () => {
    const [r0, r1] = placedR
    const s: SnowSaved = { x: body.x, z: body.z, r: [r0, r1], yaw: Math.atan2(w.me.x - body.x, w.me.z - body.z) }
    // 만드는 중 쌓아 둔 것을 지우고 얼굴까지 있는 완성본으로 바꾼다
    clearWip()
    built.push(build(s))
    const next = [...saved, s].slice(-MAX_SAVED)
    saved.length = 0; saved.push(...next)
    while (built.length > MAX_SAVED) { const o = built.shift()!; scene.remove(o.g); const i = w.obstacles.indexOf(o.ob); if (i >= 0) w.obstacles.splice(i, 1) }
    saveSnowmen(saved); setMySnow(encodeSnow(saved))
    actFarm({ type: 'earn', amount: 5 })
    playServe()
    on = false; opts.onUi(null)
    toast = null
    opts.onUi({ part: 1, pct: 100, ready: true, msg: '⛄ 눈사람 완성! +5 코인', naming: true })
  }
  const nameLast = (name: string) => {
    const n = name.trim().slice(0, NAME_MAX)
    const i = saved.length - 1
    if (n && i >= 0 && built.length) {
      saved[i].name = n; saveSnowmen(saved); setMySnow(encodeSnow(saved))
      built[built.length - 1].g.add(label(n, stackY(saved[i].r)[1] + saved[i].r[1] * 2.1 + 0.3))
    }
    if (!on) opts.onUi(null)
  }
  const place = () => {
    if (!on || !ball || anim) return
    const p = PARTS[part]
    if (rolling.r < p.ready - 1e-6) { say('조금 더 굴려서 키워요!'); return }
    const r = rolling.r
    if (part === 0) {
      body = { x: rolling.x, z: rolling.z }
      placedR.push(r); placedMeshes.push(ball); ball = null
      wipOb = { x: body.x, z: body.z, r: r * 0.95 }; w.obstacles.push(wipOb)
      playServe(); part = 1; spawnBall(); say('좋아요! 이제 머리 덩이를 굴려요 · 다 되면 어디서든 놓아요')
      return
    }
    // 몸이 멀리 있어도 그 자리에서 놓으면 눈덩이가 몸 위로 날아가 쌓인다
    placedR.push(r)
    const ys = stackY([placedR[0], r])
    const to = new THREE.Vector3(body.x, ys[1], body.z)
    const m = ball; ball = null
    const dist = Math.hypot(body.x - rolling.x, body.z - rolling.z)
    anim = { m, from: m.position.clone(), to, t: 0, dur: Math.min(1.4, 0.5 + dist * 0.03), arc: 1.2 + dist * 0.08, done: () => { placedMeshes.push(m); playOrder(); finish() } }
  }
  const cancel = () => { if (!on) return; clearWip(); on = false; opts.onUi(null) }

  w.onFrame((dt) => {
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) { toast = null; pushUi() } }
    if (anim) {
      anim.t = Math.min(1, anim.t + dt / anim.dur)
      const k = anim.t, e = k * k * (3 - 2 * k)
      anim.m.position.lerpVectors(anim.from, anim.to, e); anim.m.position.y += Math.sin(Math.PI * k) * anim.arc
      if (anim.t >= 1) { const d = anim.done; anim = null; d() }
      return
    }
    syncMarker(performance.now() / 1000)
    if (!on || !ball) { prevX = w.me.x; prevZ = w.me.z; return }
    // 눈덩이에 닿으면 밀린다(걸은 방향으로), 굴린 만큼 커지고 굴러가는 모양으로 돈다
    const dx = rolling.x - w.me.x, dz = rolling.z - w.me.z, d = Math.hypot(dx, dz) || 1e-6
    const touch = rolling.r + 0.5
    if (d < touch) {
      const ox = rolling.x, oz = rolling.z
      // 걷는 쪽으로 밀어서(옆으로 미끄러지지 않게) 눈덩이가 내 앞에 붙어 간다
      const sx = w.me.x - prevX, sz = w.me.z - prevZ, sl = Math.hypot(sx, sz)
      let ux = dx / d, uz = dz / d
      if (sl > 1e-4 && sl < 1.5) { ux = (sx / sl) * 0.75 + ux * 0.25; uz = (sz / sl) * 0.75 + uz * 0.25; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul }
      rolling.x = w.me.x + ux * touch; rolling.z = w.me.z + uz * touch
      for (const o of w.obstacles) { // 나무·집에 막힌다
        const ex = rolling.x - o.x, ez = rolling.z - o.z, ed = Math.hypot(ex, ez) || 1e-6, min = rolling.r + o.r
        if (o === wipOb) continue
        if (ed < min) { rolling.x = o.x + (ex / ed) * min; rolling.z = o.z + (ez / ed) * min }
      }
      rolling.x = Math.max(-opts.bounds + 1.5, Math.min(opts.bounds - 1.5, rolling.x)); rolling.z = Math.max(-opts.bounds + 1.5, Math.min(opts.bounds - 1.5, rolling.z))
      const mx = rolling.x - ox, mz = rolling.z - oz, moved = Math.hypot(mx, mz)
      if (moved > 1e-4) {
        rolled += moved
        rolling.r = radius()
        const axis = new THREE.Vector3(mz, 0, -mx).normalize()
        ball.rotateOnWorldAxis(axis, moved / Math.max(0.2, rolling.r))
        // 몸 덩이를 이미 놓았다면 몸 속으로 들어가지 않게
        if (part > 0) { const bx = rolling.x - body.x, bz = rolling.z - body.z, bd = Math.hypot(bx, bz) || 1e-6, mn = rolling.r + placedR[0] * 0.95; if (bd < mn) { rolling.x = body.x + (bx / bd) * mn; rolling.z = body.z + (bz / bd) * mn } }
        ball.scale.setScalar(rolling.r); ball.position.set(rolling.x, rolling.r, rolling.z)
        const pct = Math.min(100, Math.round(((rolling.r - PARTS[part].r0) / (PARTS[part].ready - PARTS[part].r0)) * 100)), ready = rolling.r >= PARTS[part].ready - 1e-6
        if (pct !== lastPct || ready !== lastReady) pushUi()
      }
    }
    prevX = w.me.x; prevZ = w.me.z
  })

  return {
    start, place, cancel, nameLast, active: () => on, ballAt: () => (on && ball ? { ...rolling } : null),
    dispose: () => { cancel(); scene.remove(marker); for (const o of built) scene.remove(o.g); for (const uid of [...friendsBuilt.keys()]) dropFriend(uid) },
  }
}
