/**
 * 같이 사냥하는 대왕 몬스터(같이 놀기): 3D 산책·농장·카페가 같이 쓴다. 장소마다 서버에 하나씩 있고(lobby/bosses/{장소}),
 * 같은 장소에 있는 친구들이 같은 몬스터를 보며 💖 를 같이 채운다. 다 채우면 친 사람은 30 코인 + 도감.
 * 장면은 attachBoss 한 번만 부르고, 몬스터를 누르면 pick, 마법 단추는 zap, 화면 글은 onUi 로 받는다.
 */
import * as THREE from 'three'
import { BOSS_MAX, bossCanRespawn, type Room } from '../lib/mp/core'
import { getMp, hitBoss, serverNow, spawnBoss } from '../lib/mp/session'
import { MONSTERS, addDex } from '../lib/monsters'
import { actFarm } from '../lib/farm'
import { assetUrl } from '../lib/items'
import { playOrder, playServe, playTap } from '../lib/sound'
import { SPARKLE_IMG } from './Sparkle'
import { WANDS, WEAPON_BY_ID, WEAPON_SCALE, getWeapon } from '../lib/weapons'
import { ANIMAL_H, AVATAR_H, emojiCanvas, type World } from './world3d'

export interface BossUi { type: number; hp: number; max: number; far: number; fight: boolean; friends: string[] }
export interface BossDone { type: number; friends: string[]; isNew: boolean }
export interface BossHunt {
  /** 눌린 것이 대왕 몬스터면 처리하고 true(싸우는 중이면 마법, 아니면 걸어간다) */
  pick: (o: THREE.Object3D) => boolean
  /** 마법 한 번(power 만큼 💖), tex 는 날아가는 그림 */
  zap: (power: number, tex?: THREE.Texture) => void
  /** 고른 마법봉·검으로 마법 한 번(그 힘·그 그림, 손에 든 것을 휘두른다) */
  zapWeapon: () => void
  /** 몬스터 앞까지 걸어가서 싸우기 시작 / 잠깐 쉬기 */
  go: () => void
  rest: () => void
  fighting: () => boolean
  /** 이 물체가 대왕 몬스터인지 */
  owns: (o: THREE.Object3D) => boolean
}

/** 대왕 몬스터 키: 산책의 작은 몬스터(동물 키 × 1.35)의 1.7배 */
export const BOSS_H = ANIMAL_H * 1.35 * 1.7

export function attachBoss(w: World, room: Room, opts: {
  /** 새 몬스터를 낼 자리(빈 땅) */
  spot: () => { x: number; z: number }
  /** 지금 싸우기 시작해도 되는지(다른 놀이 중이면 false) */
  canFight?: () => boolean
  onUi: (u: BossUi | null) => void
  onDone: (d: BossDone) => void
  /** 마법 한 번의 힘(산책은 고른 마법봉 힘, 농장·카페는 2) */
  power?: number
  /** 싸우는 동안 고른 마법봉·검을 아바타 손에 들려 준다(산책은 자기가 따로 그린다) */
  holdWeapon?: boolean
  /** true 인 동안은 싸움도 공격도 쉰다(눈사람·트리를 만드는 중) */
  paused?: () => boolean
}): BossHunt {
  const texCache = new Map<string, THREE.Texture>()
  const monTex = (id: string, mood: 'angry' | 'happy') => { const k = `${id}_${mood}`; if (!texCache.has(k)) texCache.set(k, w.texOf(assetUrl(`travel/monster/${k}.webp`))); return texCache.get(k)! }
  const doll = w.paperDoll(monTex(MONSTERS[0].id, 'angry'), BOSS_H, 1)
  doll.root.visible = false
  w.pickables.push(doll.root)
  const mat = doll.doll.material as THREE.MeshBasicMaterial
  const bs = { id: '', type: 0, hp: 0, max: BOSS_MAX, x: 0, z: 0, shake: 0, spin: -1, happy: false, t: 0, cool: false, mine: 0, fight: false }
  const myHits = new Set<string>()
  let spawnTry = -1e9, uiKey = ''
  // 반짝이(마법이 날아가고, 맞으면 튀고, 풀리면 사방으로)
  const fxTex = [w.texOf(assetUrl(SPARKLE_IMG)), w.texOf(emojiCanvas('⭐')), w.texOf(emojiCanvas('💖'))]
  const fx: { sp: THREE.Sprite; v: THREE.Vector3; life: number; max: number; to?: THREE.Vector3; from?: THREE.Vector3; onHit?: () => void }[] = []
  const spark = (tex: THREE.Texture, at: THREE.Vector3, size: number) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); sp.position.copy(at); sp.scale.setScalar(size); w.scene.add(sp); return sp }
  const on = () => doll.root.visible && bs.hp > 0
  const to = () => new THREE.Vector3(bs.x, BOSS_H * 0.5, bs.z)
  const nearFriends = (r: number) => { const mp = getMp(); return Object.entries(mp.players).filter(([uid, p]) => uid !== mp.uid && p.room === room && Math.hypot(p.x - bs.x, p.z - bs.z) < r).map(([, p]) => p) }
  const start = () => {
    if (!on() || (opts.canFight && !opts.canFight())) return
    bs.fight = true; bs.cool = false
    playOrder()
    w.walkTo(w.me.x, w.me.z)
  }
  const api: BossHunt = {
    pick: (o) => { if (o !== doll.root) return false; if (bs.fight) { if (opts.holdWeapon) api.zapWeapon(); else api.zap(opts.power ?? 1) } else api.go(); return true },
    go: () => { if (on()) w.walkTo(bs.x, bs.z, start, 5) },
    rest: () => { bs.fight = false; bs.cool = true },
    fighting: () => bs.fight,
    owns: (o) => o === doll.root,
    zapWeapon: () => {
      const wp = WEAPON_BY_ID[getWeapon()] ?? WANDS[0]
      if (!wpTex.has(wp.fx)) wpTex.set(wp.fx, w.texOf(wp.fx === '✨' ? assetUrl(SPARKLE_IMG) : emojiCanvas(wp.fx)))
      swing = 1
      api.zap(wp.power, wpTex.get(wp.fx))
    },
    zap: (power, tex) => {
      if (!bs.fight || !on() || performance.now() < stunUntil) return
      const id = bs.id, from = new THREE.Vector3(w.me.x, 1.4, w.me.z), t = to(), ft = tex ?? fxTex[0]
      playTap()
      fx.push({ sp: spark(ft, from, 0.6 + power * 0.2), v: new THREE.Vector3(), life: 0, max: 0.35, from, to: t, onHit: () => {
        for (let i = 0; i < 3 + power * 2; i++) fx.push({ sp: spark(i % 2 ? ft : fxTex[1], t, 0.5), v: new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3), life: 0, max: 0.6 })
        if (id !== bs.id || bs.hp <= 0) return
        myHits.add(id); bs.mine += power; bs.shake = 0.3
        hitBoss(room, id, power)
      } })
    },
  }
  // 💥 대왕 몬스터의 공격: 싸우는 동안 가끔 내 발밑을 노린다. 빨간 동그라미가 뜨고 1초 뒤에 떨어지니 걸어서 피하면 된다.
  // 맞으면 뒤로 밀려나고 2초 동안 마법을 못 쓴다(💫). 하트(점수)는 줄지 않는다 — 몬스터는 다치지 않게 장난만 친다.
  let stunUntil = 0, nextAtk = 0, atk: { x: number; z: number; t: number; orb: THREE.Sprite } | null = null
  const warn = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.4, 40), new THREE.MeshBasicMaterial({ color: 0xff3b6b, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }))
  warn.rotation.x = -Math.PI / 2; warn.position.y = 0.06; warn.visible = false; w.scene.add(warn)
  const dizzy = new THREE.Sprite(new THREE.SpriteMaterial({ map: w.texOf(emojiCanvas('💫')), transparent: true, depthWrite: false, depthTest: false }))
  dizzy.scale.setScalar(1.1); dizzy.renderOrder = 10; dizzy.visible = false; w.scene.add(dizzy)
  const orbTex = w.texOf(emojiCanvas('🔮'))
  const ATK_WARN = 1.1
  const attackFrame = (dt: number, now: number) => {
    const t = performance.now()
    if (opts.paused?.()) { if (atk) { w.scene.remove(atk.orb); atk.orb.material.dispose(); atk = null } warn.visible = false; dizzy.visible = false; bs.fight = false; bs.cool = true; nextAtk = 0; return }
    dizzy.visible = t < stunUntil
    if (dizzy.visible) { dizzy.position.set(w.me.x, AVATAR_H + 0.35, w.me.z); dizzy.material.rotation += dt * 5 }
    if (atk) {
      atk.t += dt
      const u = Math.min(1, atk.t / ATK_WARN)
      warn.visible = true; warn.position.x = atk.x; warn.position.z = atk.z; warn.scale.setScalar(1.25 - u * 0.25); (warn.material as THREE.MeshBasicMaterial).opacity = 0.35 + u * 0.5
      atk.orb.position.set(bs.x + (atk.x - bs.x) * u, BOSS_H * 0.6 * (1 - u) + 0.4 + Math.sin(u * Math.PI) * 1.6, bs.z + (atk.z - bs.z) * u)
      atk.orb.material.rotation += dt * 8
      if (u >= 1) {
        w.scene.remove(atk.orb); atk.orb.material.dispose()
        warn.visible = false
        if (Math.hypot(w.me.x - atk.x, w.me.z - atk.z) < 1.5 && bs.fight) {
          stunUntil = t + 2000; bs.shake = 0.4; playServe()
          // 몬스터 반대쪽으로 밀려난다
          const dx = w.me.x - bs.x, dz = w.me.z - bs.z, l = Math.hypot(dx, dz) || 1
          w.walkTo(w.me.x + (dx / l) * 2.5, w.me.z + (dz / l) * 2.5)
          for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; fx.push({ sp: spark(fxTex[1], new THREE.Vector3(w.me.x, 1, w.me.z), 0.4), v: new THREE.Vector3(Math.cos(a) * 2, 1.5, Math.sin(a) * 2), life: 0, max: 0.7 }) }
        }
        atk = null
      }
      return
    }
    warn.visible = false
    if (!bs.fight || bs.hp <= 0) { nextAtk = 0; return }
    if (nextAtk === 0) nextAtk = now + 3500
    if (now >= nextAtk && t >= stunUntil) {
      nextAtk = now + 5000 + Math.random() * 3000
      const orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: orbTex, transparent: true, depthWrite: false }))
      orb.scale.setScalar(0.9); orb.renderOrder = 9; w.scene.add(orb)
      atk = { x: w.me.x, z: w.me.z, t: 0, orb }
      playOrder()
    }
  }
  // 손에 든 마법봉·검(산책과 같은 자리·같은 크기)
  const wpTex = new Map<string, THREE.Texture>(), handTex = new Map<string, THREE.Texture>()
  let swing = 0
  const hand = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, depthTest: false }))
  hand.renderOrder = 10
  hand.visible = false
  w.scene.add(hand)
  const holdFrame = (dt: number, now: number) => {
    hand.visible = !!opts.holdWeapon && bs.fight
    if (!hand.visible) return
    const id = getWeapon(), wp = WEAPON_BY_ID[id]
    if (!wp) { hand.visible = false; return }
    if (!handTex.has(id)) handTex.set(id, w.texOf(assetUrl(wp.img)))
    if (hand.material.map !== handTex.get(id)) { hand.material.map = handTex.get(id)!; hand.material.needsUpdate = true }
    const r = new THREE.Vector3().subVectors(w.camera.position, new THREE.Vector3(w.me.x, 0, w.me.z)).cross(new THREE.Vector3(0, 1, 0)).normalize()
    const fx = w.camera.position.x - w.me.x, fz = w.camera.position.z - w.me.z, fl = Math.hypot(fx, fz) || 1
    if (wp.sword) { hand.center.set(0.85, 0.87); hand.scale.set(WEAPON_SCALE * 1.25 * wp.aspect, WEAPON_SCALE * 1.25, 1); hand.material.rotation = -2.2 + Math.sin(now / 260) * 0.06 - swing * 0.9 }
    else { hand.center.set(0.4, 0.18); hand.scale.set(WEAPON_SCALE * 1.75, WEAPON_SCALE * 1.75, 1); hand.material.rotation = 0.3 + Math.sin(now / 260) * 0.06 + swing * 1.1 }
    hand.position.set(w.me.x + r.x * 0.47 + (fx / fl) * 0.45, 0.9, w.me.z + r.z * 0.47 + (fz / fl) * 0.45)
    swing = Math.max(0, swing - dt * 4)
  }
  w.onFrame((dt, now) => {
    holdFrame(dt, now)
    attackFrame(dt, now)
    const mp = getMp(), b = mp.status === 'on' ? mp.bosses[room] ?? null : null
    // 장소(산책·농장·카페)마다 한 마리: 없거나 풀리고 조금 지났으면 누군가(먼저 한 사람) 새로 낸다(트랜잭션이라 동시에 해도 하나)
    if (mp.status === 'on' && bossCanRespawn(b, serverNow()) && now - spawnTry > 3000) {
      spawnTry = now
      spawnBoss(room, { id: Math.random().toString(36).slice(2, 10), type: Math.floor(Math.random() * MONSTERS.length), ...opts.spot(), hp: BOSS_MAX, max: BOSS_MAX })
    }
    // 반짝이
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]
      f.life += dt
      const u = Math.min(1, f.life / f.max)
      if (f.to && f.from) f.sp.position.lerpVectors(f.from, f.to, u).setY(f.from.y + (f.to.y - f.from.y) * u + Math.sin(u * Math.PI) * 0.8)
      else { f.sp.position.addScaledVector(f.v, dt); f.v.y -= dt * 3; f.sp.material.opacity = 1 - u }
      f.sp.material.rotation += dt * 4
      if (u >= 1) { w.scene.remove(f.sp); f.sp.material.dispose(); fx.splice(i, 1); f.onHit?.() }
    }
    // 마법이 풀리고 6초 지나면 사라졌다가 새로 나온다
    const show = !!b && (b.hp > 0 || serverNow() - b.t < 6000)
    doll.root.visible = show
    if (!b || !show) { bs.fight = false; bs.hp = 0; if (uiKey) { uiKey = ''; opts.onUi(null) } return }
    if (b.id !== bs.id) {
      const info = MONSTERS[b.type % MONSTERS.length]
      Object.assign(bs, { id: b.id, type: b.type % MONSTERS.length, hp: b.hp, max: b.max, x: b.x, z: b.z, spin: -1, happy: b.hp <= 0, cool: false, mine: 0, fight: false })
      mat.map = monTex(info.id, b.hp > 0 ? 'angry' : 'happy'); mat.needsUpdate = true
      doll.body.scale.set(info.size[0] / info.size[1], 1, 1)
      doll.root.position.set(b.x, 0, b.z)
    } else if (b.hp < bs.hp) {
      // 깎인 만큼: 내가 친 것 말고는 친구가 친 것 → 친구 쪽에서 하트가 날아온다
      const dec = bs.hp - b.hp, mine = Math.min(dec, bs.mine)
      bs.mine -= mine; bs.shake = 0.3
      if (dec > mine) {
        const fr = nearFriends(14).sort((p, q) => Math.hypot(p.x - bs.x, p.z - bs.z) - Math.hypot(q.x - bs.x, q.z - bs.z))[0]
        const a = Math.random() * Math.PI * 2, from = fr ? new THREE.Vector3(fr.x, 1.4, fr.z) : new THREE.Vector3(bs.x + Math.cos(a) * 3, 1.4, bs.z + Math.sin(a) * 3)
        fx.push({ sp: spark(fxTex[2], from, 0.7), v: new THREE.Vector3(), life: 0, max: 0.35, from, to: to() })
      }
      bs.hp = b.hp
      if (b.hp <= 0 && !bs.happy) {
        bs.spin = 0
        playServe()
        const t = to()
        for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; fx.push({ sp: spark(fxTex[i % 3], t.clone(), 0.8), v: new THREE.Vector3(Math.cos(a) * 4.5, 2 + Math.random() * 3, Math.sin(a) * 4.5), life: 0, max: 1.8 }) }
        if (myHits.has(b.id)) {
          actFarm({ type: 'earn', amount: 30 })
          const friends = nearFriends(16).map((p) => p.name), type = bs.type, isNew = addDex(MONSTERS[type].id)
          window.setTimeout(() => opts.onDone({ type, friends, isNew }), 1000)
        }
        bs.fight = false
      }
    }
    bs.t += dt
    const dMe = Math.hypot(w.me.x - bs.x, w.me.z - bs.z)
    if (bs.cool && dMe > 10) bs.cool = false
    if (bs.fight && dMe > 10) bs.fight = false
    if (!bs.fight && !bs.cool && bs.hp > 0 && dMe < 5.5) start()
    // 움직임: 제자리에서 통통, 맞으면 흔들, 풀리면 빙글
    w.face(doll, w.me.x < bs.x ? -1 : 1)
    let sx = 0
    if (bs.shake > 0) { bs.shake -= dt; sx = Math.sin(bs.shake * 60) * 0.25 }
    doll.body.position.set(sx, Math.abs(Math.sin(bs.t * (bs.happy ? 3 : 2))) * (bs.happy ? 0.25 : 0.1), 0)
    if (bs.spin >= 0) {
      bs.spin += dt / 0.9
      const u = Math.min(1, bs.spin), ease = 1 - Math.pow(1 - u, 3)
      if (u >= 0.3 && !bs.happy) { bs.happy = true; mat.map = monTex(MONSTERS[bs.type].id, 'happy'); mat.needsUpdate = true }
      if (bs.spin >= 1) { bs.spin = -1; doll.root.scale.setScalar(1) }
      else { doll.body.rotation.y += ease * Math.PI * 6; doll.body.position.y += Math.sin(u * Math.PI) * 0.9; doll.root.scale.setScalar(1 + Math.sin(u * Math.PI) * 0.15) }
    }
    // 화면 글(바뀔 때만)
    const friends = nearFriends(12).map((p) => p.name)
    const far = bs.fight ? 0 : Math.max(1, Math.round(dMe / 5) * 5)
    const key = `${bs.id}|${b.hp}|${far}|${bs.fight}|${friends.join(',')}`
    if (key !== uiKey) { uiKey = key; opts.onUi(b.hp > 0 ? { type: bs.type, hp: b.hp, max: b.max, far, fight: bs.fight, friends } : null) }
  })
  return api
}

/** 빈 땅 고르기: 범위 안에서 장애물(r + 2.5)과 피할 자리(avoid)에서 떨어진 곳 */
export function freeSpot(w: World, half: number, avoid: { x: number; z: number; r: number }[] = []) {
  for (let i = 0; i < 60; i++) {
    const x = (Math.random() - 0.5) * 2 * half, z = (Math.random() - 0.5) * 2 * half
    if (w.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 2.5) || avoid.some((o) => Math.hypot(o.x - x, o.z - z) < o.r)) continue
    return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }
  }
  return { x: 0, z: half * 0.5 }
}
