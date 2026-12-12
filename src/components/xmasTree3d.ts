import * as THREE from 'three'
import type { World, Doll } from './world3d'
import { assetUrl } from '../lib/items'
import { TREE_ASPECT, ornWidth, type TreeState } from '../lib/xmasTree'

const imgs = new Map<string, Promise<HTMLImageElement>>()
const load = (src: string) => {
  let p = imgs.get(src)
  if (!p) { p = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = assetUrl(src) }); imgs.set(src, p) }
  return p
}

const CW = 720, CH = Math.round(CW / TREE_ASPECT)
/** 나무 + (전구 켠 그림) + 달린 구슬을 한 장으로 그린다 */
export async function drawTree(t: TreeState, canvas = document.createElement('canvas')): Promise<HTMLCanvasElement> {
  canvas.width = CW; canvas.height = CH
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const [base, ...orns] = await Promise.all([load(t.lights ? 'xmas/tree_lit.webp' : 'xmas/tree.webp'), ...t.items.map((o) => load(`xmas/orn/${o.k}.webp`))])
  ctx.clearRect(0, 0, CW, CH)
  ctx.drawImage(base, 0, 0, CW, CH)
  t.items.forEach((o, i) => { const im = orns[i], w = ornWidth(o.k, o.s) * CW, h = w * (im.height / im.width); ctx.drawImage(im, o.x * CW - w / 2, o.y * CH - h / 2, w, h) })
  return canvas
}

export interface XmasTree3d { set: (t: TreeState) => void; /** 옮기는 중: 이미 서 있는 트리를 (x, z)로 옮긴다 */ moveTo: (x: number, z: number) => void; /** 눌린 물체가 이 트리인가 */ owns: (o: unknown) => boolean; dispose: () => void }
const TREE_H = 3.6

/** 산책 숲에 서 있는 나만의 트리(한 그루). 상태가 바뀔 때마다 set 으로 다시 그린다 */
export function attachXmasTree(w: World): XmasTree3d {
  let doll: Doll | null = null, ob: { x: number; z: number; r: number } | null = null, label: THREE.Sprite | null = null
  let tex: THREE.CanvasTexture | null = null, version = 0
  const clear = () => {
    if (doll) { w.scene.remove(doll.root); const i = w.pickables.indexOf(doll.root); if (i >= 0) w.pickables.splice(i, 1); doll = null }
    if (ob) { const i = w.obstacles.indexOf(ob); if (i >= 0) w.obstacles.splice(i, 1); ob = null }
    label = null
  }
  const nameSprite = (name: string) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64
    const x = c.getContext('2d')
    if (x) { x.fillStyle = 'rgba(255,255,255,0.92)'; x.beginPath(); x.roundRect(4, 4, 248, 56, 28); x.fill(); x.fillStyle = '#b3101c'; x.font = '900 32px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(name, 128, 34, 224) }
    const t = w.keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace
    const sp = new THREE.Sprite(w.keep(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })))
    sp.scale.set(2.4, 0.6, 1); sp.position.y = TREE_H + 0.45
    return sp
  }
  const set = (t: TreeState) => {
    const v = ++version
    if (!t.planted) { clear(); return }
    void drawTree(t).then((cv) => {
      if (v !== version) return
      clear()
      tex?.dispose()
      tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace
      doll = w.paperDoll(tex, TREE_H, TREE_ASPECT)
      doll.root.position.set(t.x, 0, t.z)
      w.pickables.push(doll.root)
      ob = { x: t.x, z: t.z, r: 0.8 }; w.obstacles.push(ob)
      if (t.name) { label = nameSprite(t.name); doll.body.add(label) }
    }).catch(() => { /* 그림을 못 불러오면 이번엔 못 세운다 */ })
  }
  w.onFrame(() => { if (doll) w.face(doll, 1) })
  const moveTo = (x: number, z: number) => { if (doll) doll.root.position.set(x, 0, z); if (ob) { ob.x = x; ob.z = z } }
  return { set, moveTo, owns: (o) => !!doll && o === doll.root, dispose: () => { version++; clear(); } }
}
