/**
 * ⛄ 눈사람 만들기(3D 산책): 눈덩이를 밀면서 걸으면 점점 커진다.
 * 몸 → 가운데 → 머리 순서로 세 덩이를 굴려서 "놓기"를 누르면, 몸 위에 쌓이고 마지막에 얼굴·목도리·팔이 생긴다.
 * 다 만든 눈사람은 이 기기에 저장해서(최대 12개) 다음에 와도 그 자리에 서 있다.
 */
import * as THREE from 'three'
import { actFarm } from '../lib/farm'
import { playOrder, playServe, playTap } from '../lib/sound'
import type { World } from './world3d'

/** 덩이마다: 처음 크기, 놓을 수 있는 크기, 더 커질 수 있는 크기(반지름) */
export const PARTS = [
  { r0: 0.15, ready: 0.4, cap: 0.6, name: '몸' },
  { r0: 0.13, ready: 0.32, cap: 0.44, name: '가운데' },
  { r0: 0.12, ready: 0.24, cap: 0.32, name: '머리' },
] as const
/** 굴린 거리 1칸마다 커지는 크기 */
export const GROW = 0.06
/** 쌓을 때 몸에서 이만큼 안에 있어야 한다 */
const STACK_NEAR = 3.2
const SAVE_KEY = 'ryuso.walk.snowmen'
const MAX_SAVED = 12

export interface SnowSaved { x: number; z: number; r: [number, number, number]; yaw: number }
export interface SnowUi { part: 0 | 1 | 2; pct: number; ready: boolean; msg: string | null }
export interface Snowman {
  start: () => void
  /** 지금 굴리는 덩이를 놓는다 */
  place: () => void
  cancel: () => void
  active: () => boolean
  /** 굴리는 눈덩이의 자리와 크기(시험·표시용) */
  ballAt: () => { x: number; z: number; r: number } | null
  dispose: () => void
}

export const loadSnowmen = (): SnowSaved[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((s) => s && [s.x, s.z, s.yaw].every(Number.isFinite) && Array.isArray(s.r) && s.r.length === 3 && s.r.every(Number.isFinite)).slice(-MAX_SAVED) : []
  } catch { return [] }
}
const saveSnowmen = (list: SnowSaved[]) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(list.slice(-MAX_SAVED))) } catch { /* 이번만 */ } }
/** 굴린 거리 → 크기 */
export const radiusFor = (part: 0 | 1 | 2, rolled: number) => Math.min(PARTS[part].cap, PARTS[part].r0 + rolled * GROW)
/** 쌓는 높이: [몸, 가운데, 머리] 가운데의 높이(눈덩이끼리 조금 겹친다) */
export const stackY = (r: readonly [number, number, number]): [number, number, number] => {
  const y0 = r[0], y1 = 2 * r[0] + 0.85 * r[1], y2 = 2 * r[0] + 1.85 * r[1] + 0.85 * r[2]
  return [y0, y1, y2]
}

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

  /** 얼굴·목도리·팔을 붙인 완성 눈사람(앞은 +z) */
  const build = (s: SnowSaved) => {
    const g = new THREE.Group()
    const y = stackY(s.r)
    for (let i = 0; i < 3; i++) { const b = mk(s.r[i]); b.position.y = y[i]; g.add(b) }
    const [rb, rm, rh] = s.r
    const hy = y[2]
    const eye = (sx: number) => { const e = new THREE.Mesh(sphere, dark); e.scale.setScalar(rh * 0.1); e.position.set(sx * rh * 0.3, hy + rh * 0.22, rh * 0.9); g.add(e) }
    eye(-1); eye(1)
    const nose = new THREE.Mesh(cone, orange); nose.scale.set(rh * 0.12, rh * 0.55, rh * 0.12); nose.rotation.x = Math.PI / 2; nose.position.set(0, hy + rh * 0.02, rh * 1.15); g.add(nose)
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(sphere, dark); b.scale.setScalar(rm * 0.09); b.position.set(0, y[1] + rm * (0.45 - i * 0.4), rm * 0.93); g.add(b) }
    const scarf = new THREE.Mesh(torus, red); scarf.scale.set(rh * 0.85, rh * 0.85, rh * 0.85); scarf.rotation.x = Math.PI / 2; scarf.position.y = hy - rh * 0.78; g.add(scarf)
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(cyl, brown); arm.scale.set(0.045, rm * 1.5, 0.045)
      arm.rotation.z = sx * 1.1; arm.position.set(sx * (rm + rm * 0.55), y[1] + rm * 0.35, 0); g.add(arm)
    }
    const hatBrim = new THREE.Mesh(cyl, dark); hatBrim.scale.set(rh * 0.85, 0.03, rh * 0.85); hatBrim.position.y = hy + rh * 0.88; g.add(hatBrim)
    const hatTop = new THREE.Mesh(cyl, dark); hatTop.scale.set(rh * 0.5, rh * 0.7, rh * 0.5); hatTop.position.y = hy + rh * 0.88 + rh * 0.35; g.add(hatTop)
    g.position.set(s.x, 0, s.z)
    g.rotation.y = s.yaw
    void rb
    scene.add(g)
    const ob = { x: s.x, z: s.z, r: s.r[0] * 0.95 }
    w.obstacles.push(ob)
    return { g, ob }
  }
  const built: { g: THREE.Group; ob: { x: number; z: number; r: number } }[] = []
  const saved = loadSnowmen()
  for (const s of saved) built.push(build(s))

  // 지금 만드는 중
  let on = false, part: 0 | 1 | 2 = 0, rolled = 0, ball: THREE.Mesh | null = null, prevX = 0, prevZ = 0
  const placedR: number[] = []
  const placedMeshes: THREE.Mesh[] = []
  let body = { x: 0, z: 0 }
  let rolling: { x: number; z: number; r: number } = { x: 0, z: 0, r: PARTS[0].r0 }
  let anim: { m: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; done: () => void } | null = null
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
    const a = Math.atan2(w.me.x - body.x, w.me.z - body.z)
    // 처음 덩이는 내 앞에, 그 다음 덩이는 몸에서 조금 떨어진 곳에
    const fx = part === 0 ? w.me.x + w.me.dir * 1.6 : body.x + Math.sin(a + 1.2) * 4.5
    const fz = part === 0 ? w.me.z + 0.4 : body.z + Math.cos(a + 1.2) * 4.5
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
    const [r0, r1, r2] = placedR
    const s: SnowSaved = { x: body.x, z: body.z, r: [r0, r1, r2], yaw: Math.atan2(w.me.x - body.x, w.me.z - body.z) }
    // 만드는 중 쌓아 둔 것을 지우고 얼굴까지 있는 완성본으로 바꾼다
    clearWip()
    built.push(build(s))
    const next = [...saved, s].slice(-MAX_SAVED)
    saved.length = 0; saved.push(...next)
    while (built.length > MAX_SAVED) { const o = built.shift()!; scene.remove(o.g); const i = w.obstacles.indexOf(o.ob); if (i >= 0) w.obstacles.splice(i, 1) }
    saveSnowmen(saved)
    actFarm({ type: 'earn', amount: 5 })
    playServe()
    on = false; opts.onUi(null)
    toast = null
    opts.onUi({ part: 2, pct: 100, ready: true, msg: '⛄ 눈사람 완성! +5 코인' })
    setTimeout(() => { if (!on) opts.onUi(null) }, 2600)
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
      playServe(); part = 1; spawnBall(); say('좋아요! 이제 가운데 덩이를 굴려요')
      return
    }
    if (Math.hypot(rolling.x - body.x, rolling.z - body.z) > STACK_NEAR + placedR[0]) { say('눈사람 몸 가까이로 밀고 와서 놓아요'); return }
    // 몸 위로 폴짝 올라가서 쌓인다
    placedR.push(r)
    const ys = stackY([placedR[0], placedR[1] ?? r, placedR[2] ?? r] as [number, number, number])
    const to = new THREE.Vector3(body.x, ys[part], body.z)
    const m = ball; ball = null
    anim = { m, from: m.position.clone(), to, t: 0, done: () => { placedMeshes.push(m); playOrder(); if (part === 1) { part = 2; spawnBall(); say('마지막! 머리 덩이를 굴려요') } else finish() } }
  }
  const cancel = () => { if (!on) return; clearWip(); on = false; opts.onUi(null) }

  w.onFrame((dt) => {
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) { toast = null; pushUi() } }
    if (anim) {
      anim.t = Math.min(1, anim.t + dt / 0.5)
      const k = anim.t, e = k * k * (3 - 2 * k)
      anim.m.position.lerpVectors(anim.from, anim.to, e); anim.m.position.y += Math.sin(Math.PI * k) * 1.2
      if (anim.t >= 1) { const d = anim.done; anim = null; d() }
      return
    }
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
    start, place, cancel, active: () => on, ballAt: () => (on && ball ? { ...rolling } : null),
    dispose: () => { cancel(); for (const o of built) scene.remove(o.g) },
  }
}
