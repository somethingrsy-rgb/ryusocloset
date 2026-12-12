import * as THREE from 'three'
import { castleSprite } from './castleSprite3d'
import { assetUrl } from '../lib/items'

/**
 * 3D(산책·농장)이 같이 쓰는 바탕: 하늘·햇빛·잔디·구름, 종이 인형(지금 그림을 세운 판),
 * 아바타 걷기(땅 누르기·키보드), 카메라 따라가기·끌어서 둘레 돌기, 가리는 나무 흐리게.
 * 장면마다 다른 것(길·밭·집)은 쓰는 쪽에서 scene 에 더하고, onFrame 으로 매 프레임 일을 붙인다.
 */
export const AVATAR_H = 2.2 // 아바타 키(장면 단위)
export const FEET = 1504 / 1536 // 아바타 그림에서 발바닥 높이 비율
export const ANIMAL_H = AVATAR_H * (2 / 3) // 동물 친구는 아바타 키의 2/3
const SPEED = 4.2
/** 여행 3D 나무 그림(이름 → 그림·가로세로 비·키). 산책·달리기가 섞어 심는다 */
export const TREE_ART = [
  { img: 'cafe/3d/tree.webp', aspect: 951 / 1024, h: 4.2 },
  { img: 'travel/3d/tree_flower.webp', aspect: 1079 / 1061, h: 4.3 },
  { img: 'travel/3d/tree_cherry.webp', aspect: 1008 / 1072, h: 4.2 },
  { img: 'travel/3d/tree_maple.webp', aspect: 1101 / 1068, h: 4.4 },
  { img: 'travel/3d/tree_cypress.webp', aspect: 339 / 1096, h: 4.8 },
  { img: 'travel/3d/tree_snow.webp', aspect: 764 / 1142, h: 4.4 },
  { img: 'travel/3d/tree_xmas.webp', aspect: 796 / 1183, h: 4.4 },
] as const
/** 농장·카페 나무: 초록 나무가 대부분이고 노랑·주황 나무는 드문드문(r 은 0~1 난수) */
export const meadowTree = (r: number) =>
  WINTER ? winterTree(r)
    : r < 0.2 ? { img: 'cafe/3d/tree_yellow.webp', aspect: 824 / 866, h: 4.0 }
      : r < 0.4 ? { img: 'cafe/3d/tree_orange.webp', aspect: 827 / 865, h: 4.0 }
        : TREE_ART[0]
/** 겨울 배경: 산책·농장·카페의 땅·하늘·나무를 겨울로 (false 로 바꾸면 봄 모습) */
export const WINTER = true
/** 겨울 나무: 눈 쌓인 전나무가 대부분, 크리스마스 트리와 키 큰 나무가 드문드문(r 은 0~1 난수) */
export const winterTree = (r: number) =>
  r < 0.15 ? { img: 'travel/3d/tree_xmas.webp', aspect: 796 / 1183, h: 4.4 }
    : r < 0.35 ? { img: 'travel/3d/tree_cypress.webp', aspect: 339 / 1096, h: 4.8 }
      : { img: 'travel/3d/tree_snow.webp', aspect: 764 / 1142, h: 4.4 }
/** 여행 3D 집 그림 */
export const HOUSE_ART = [
  { img: 'travel/3d/house_potion.webp', aspect: 1021 / 1206 },
  { img: 'travel/3d/house_palace.webp', aspect: 1026 / 1166 },
  { img: 'travel/3d/house_castle.webp', aspect: 1043 / 1249 },
  { img: 'travel/3d/house_ginger.webp', aspect: 1038 / 1146 },
] as const
const TAP_MOVE = 8
/** 카메라 거리 배율 범위(0.5 = 두 배 가까이, 2 = 두 배 멀리) */
const ZOOM_MIN = 0.5
const ZOOM_MAX = 2

/** 같은 값을 늘 같게 내는 난수(새로 열어도 마을 모양이 같게) */
export function seeded(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

export interface Doll { root: THREE.Group; body: THREE.Group; doll: THREE.Mesh }
export interface Mover { x: number; z: number }
export interface World {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  ground: THREE.Mesh
  rnd: () => number
  me: Mover & { dir: 1 | -1; moving: boolean }
  /** 걸을 때 부딪히는 것(나무·집·울타리): 동그라미 */
  obstacles: { x: number; z: number; r: number }[]
  keep: <T extends { dispose: () => void }>(x: T) => T
  lambert: (color: number) => THREE.MeshLambertMaterial
  texOf: (src: HTMLCanvasElement | string) => THREE.Texture
  paperDoll: (tex: THREE.Texture, h: number, aspect: number, feet?: number) => Doll
  /** 나무 한 그루. art 를 주면 그 그림(TREE_ART 중 하나), 없으면 카페 나무 */
  addTree: (x: number, z: number, s: number, art?: { img: string; aspect: number; h: number }) => void
  /** 곧은 흙길(카페 흙길 그림) */
  addPath: (x0: number, z0: number, x1: number, z1: number, width: number) => void
  /** 굽이굽이 흙길: 지나는 점들(x, z)을 부드럽게 이은 길(카페 흙길 그림) */
  addCurvePath: (points: [number, number][], width: number, bushes?: 'none' | 'start' | 'end' | 'both') => void
  /** 그림을 세운 판(집 같은 것): 늘 카메라를 보고, 부딪히는 자리(r)이며 아바타를 가리면 숨긴다 */
  addProp: (img: string, x: number, z: number, h: number, aspect: number, r: number) => Doll
  /** 산책길로 가는 분홍 성: 앞이 (tx, tz) 쪽을 보게 고정(돌지 않는다), 길을 그 앞까지 잇는다. 문 앞 자리를 돌려준다 */
  addCastleGate: (x: number, z: number, tx: number, tz: number) => { x: number; z: number; root: THREE.Object3D }
  setAvatar: (canvas: HTMLCanvasElement) => void
  /** 그곳까지 걸어간다. 닿으면(dist 안쪽) arrive 를 부른다 */
  walkTo: (x: number, z: number, arrive?: () => void, dist?: number) => void
  /** 판이 카메라를 보게 돌리고(세로축) 좌우로 뒤집는다 */
  face: (d: Doll, dir: 1 | -1) => void
  /** 화면 오른쪽 방향(카메라 기준): 걷는 방향이 화면 왼쪽인지 오른쪽인지 잴 때 */
  screenSide: (dx: number, dz: number) => number
  pushOut: (o: Mover, r: number) => void
  /** 위에서 내려다보기(확장 모드 지도): {x, z, h} 위 하늘에서 그곳을 본다. null 이면 다시 아바타 뒤 */
  setOverhead: (o: { x: number; z: number; h: number } | null) => void
  /** 카메라 높이(0 = 아바타 뒤 낮게, 1 = 위에서 내려다보기). 위아래로 끌어도 바뀐다 */
  tilt: { value: number }
  /** 지금 카메라 방향(다시 열 때 이어서 보려고) */
  getYaw: () => number
  /** 카메라 거리 배율(작을수록 크게 보인다): 두 손가락 벌리기·휠로 바뀐다 */
  zoom: { value: number }
  zoomBy: (k: number) => void
  onFrame: (fn: (dt: number, now: number) => void) => void
  /** 누른 곳에 맞은 물체 중 이것들 안에 든 것이 있으면 onPick, 아니면 땅을 누른 것(걷기) */
  pickables: THREE.Object3D[]
  dispose: () => void
}

export function createWorld(el: HTMLElement, opts: { bounds: number; start: Mover; /** 처음 카메라 방향(0 이면 -z 쪽을 본다) */ yaw?: number; /** 땅 무늬 그림 주소(없으면 연두색) */ grass?: string; seed?: number; sky?: number; onPick?: (o: THREE.Object3D) => void; /** 땅을 눌렀을 때(true 면 걷지 않는다) */ onGround?: (x: number, z: number) => boolean; /** 위아래로 끌어 위에서 내려다보기(농장만) */ tiltable?: boolean; onReady?: () => void; /** 하늘·땅·구름 없이 투명 배경(뒤의 그림 위에 얹는 무대) */ bare?: boolean }): World {
  const rnd = seeded(opts.seed ?? 7)
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: !!opts.bare })
  if (opts.bare) renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const dom = renderer.domElement
  el.appendChild(dom)
  Object.assign(dom.style, { display: 'block', touchAction: 'none', width: '100%', height: '100%' })

  const scene = new THREE.Scene()
  if (!opts.bare) { scene.background = new THREE.Color(WINTER ? 0xafaefd : (opts.sky ?? 0xbfe6ff)); scene.fog = new THREE.Fog(WINTER ? 0xe0e5fc : 0xd9f0ff, 35, 95) }
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300)
  scene.add(new THREE.HemisphereLight(WINTER ? 0xf2f7ff : 0xffffff, WINTER ? 0xa9bdd6 : 0x88bb66, 1.6))
  const sun = new THREE.DirectionalLight(0xfff3d6, 1.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 })
  scene.add(sun, sun.target)

  const owned: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => (owned.push(x), x)
  const lambert = (color: number) => keep(new THREE.MeshLambertMaterial({ color }))

  const B = opts.bounds
  // 땅: grass 를 주면 그 무늬 그림(카페 잔디)을 이어 깔고, 아니면 연두색 + 얼룩
  const loaderG = new THREE.TextureLoader()
  const grassTex = opts.grass ? loaderG.load(WINTER ? assetUrl('cafe/3d/snow2.webp') : opts.grass) : null
  if (grassTex) { grassTex.colorSpace = THREE.SRGBColorSpace; grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.repeat.set((B * 3) / 8, (B * 3) / 8); keep(grassTex) }
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(B * 3, B * 3)), grassTex ? keep(new THREE.MeshLambertMaterial({ map: grassTex })) : lambert(WINTER ? 0xf2f6fb : 0x8fd16a))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  ground.visible = !opts.bare
  scene.add(ground)
  if (!grassTex && !opts.bare) {
  const patchGeo = keep(new THREE.CircleGeometry(1, 20))
  for (let i = 0; i < 40; i++) {
    const p = new THREE.Mesh(patchGeo, lambert(WINTER ? (rnd() < 0.5 ? 0xe4edf7 : 0xd3e0ee) : (rnd() < 0.5 ? 0x9edb76 : 0x84c860)))
    p.rotation.x = -Math.PI / 2
    p.position.set((rnd() - 0.5) * B * 2, 0.005, (rnd() - 0.5) * B * 2)
    p.scale.setScalar(2 + rnd() * 5)
    p.receiveShadow = true
    scene.add(p)
  }
  }

  // 겨울 배경 그림: 눈 덮인 산·성·보랏빛 하늘이 사방을 빙 둘러싼다(그림을 좌우로 뒤집어 이어 붙여 끊기지 않게, 카메라를 따라다닌다)
  let backdrop: THREE.Mesh | null = null
  if (WINTER && !opts.bare) {
    const R = 120, tex = new THREE.TextureLoader().load(assetUrl('cafe/3d/winter_bg.webp'))
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.MirroredRepeatWrapping; tex.repeat.set(2, 1); keep(tex)
    const Hh = (2 * Math.PI * R) / 6, below = Hh * 0.4
    backdrop = new THREE.Mesh(keep(new THREE.CylinderGeometry(R, R, Hh, 64, 1, true)), keep(new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false })))
    backdrop.position.y = Hh / 2 - below
    backdrop.renderOrder = -1
    scene.add(backdrop)
  }
  // 눈 내리는 모습: 화면 위에 눈송이 그림 두 겹이 다른 속도·크기로 내려온다(가까운 눈은 크고 빠르게)
  let snowEl: HTMLDivElement | null = null
  if (WINTER && !opts.bare) {
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative'
    const url = assetUrl('fx/snowfall.webp'), layers: [number, number, number, number][] = [[900, 14, -80, 0.9], [560, 8, 50, 1], [340, 5, -30, 0.8]]
    snowEl = document.createElement('div')
    Object.assign(snowEl.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden', zIndex: '1' })
    snowEl.setAttribute('aria-hidden', 'true')
    snowEl.innerHTML = `<style>${layers.map(([sz, , dx], i) => `@keyframes cw-snow${i}{from{background-position:0 0}to{background-position:${dx}px ${sz}px}}`).join('')}@media (prefers-reduced-motion:reduce){.cw-snow{animation:none!important}}</style>` +
      layers.map(([sz, sec, , op], i) => `<div class="cw-snow" style="position:absolute;inset:0;opacity:${op};background:url(${url}) 0 0/${sz}px ${sz}px;animation:cw-snow${i} ${sec}s linear infinite"></div>`).join('')
    el.appendChild(snowEl)
  }
  // 구름
  const cloudGeo = keep(new THREE.SphereGeometry(1, 12, 10))
  const cloudMat = keep(new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35 }))
  const clouds: THREE.Group[] = []
  for (let i = 0; i < (opts.bare || WINTER ? 0 : 12); i++) {
    const c = new THREE.Group()
    for (let k = 0; k < 4; k++) {
      const b = new THREE.Mesh(cloudGeo, cloudMat)
      b.position.set(k * 1.4 - 2, rnd() * 0.6, (rnd() - 0.5) * 1.2)
      b.scale.setScalar(1.2 + rnd() * 0.8)
      c.add(b)
    }
    c.position.set((rnd() - 0.5) * 160, 18 + rnd() * 8, (rnd() - 0.5) * 160)
    scene.add(c)
    clouds.push(c)
  }

  const loader = new THREE.TextureLoader()
  const texOf = (src: HTMLCanvasElement | string) => {
    const t = typeof src === 'string' ? loader.load(src) : new THREE.CanvasTexture(src)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return keep(t)
  }
  // 나무: 카페와 같은 3D 나무 그림을 세운 판. 카메라와 아바타 사이를 가리면 숨긴다
  const obstacles: World['obstacles'] = []
  const fadeable: { x: number; z: number; doll: Doll }[] = []
  const propTex = new Map<string, THREE.Texture>()
  const addProp = (img: string, x: number, z: number, h: number, aspect: number, r: number) => {
    if (!propTex.has(img)) propTex.set(img, texOf(assetUrl(img)))
    const d = paperDoll(propTex.get(img)!, h, aspect)
    d.root.position.set(x, 0, z)
    obstacles.push({ x, z, r })
    fadeable.push({ x, z, doll: d })
    return d
  }
  let dirtTex: THREE.Texture | null = null
  const addPath = (x0: number, z0: number, x1: number, z1: number, width: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0)
    if (!dirtTex) { dirtTex = texOf(assetUrl(WINTER ? 'cafe/3d/snow_path2.webp' : 'cafe/3d/dirt.webp')); dirtTex.wrapS = dirtTex.wrapT = THREE.RepeatWrapping; dirtTex.repeat.set(1, len / width) }
    const path = new THREE.Mesh(keep(new THREE.PlaneGeometry(width, len)), keep(new THREE.MeshLambertMaterial({ map: dirtTex })))
    path.rotation.order = 'YXZ'
    path.rotation.set(-Math.PI / 2, Math.atan2(x1 - x0, z1 - z0), 0)
    path.position.set((x0 + x1) / 2, 0.012, (z0 + z1) / 2)
    path.receiveShadow = true
    scene.add(path)
  }
  let curveTex: THREE.Texture | null = null
  /** 길 끝 꾸미기: 둥근 끝(흙 원판) + 양옆 꽃 덤불(길이 갑자기 끝나 보이지 않게) */
  const capEnd = (x: number, z: number, ux: number, uz: number, width: number, bushes: boolean) => {
    if (!curveTex) { curveTex = texOf(assetUrl(WINTER ? 'cafe/3d/snow_path2.webp' : 'cafe/3d/dirt.webp')); curveTex.wrapS = curveTex.wrapT = THREE.RepeatWrapping }
    const cap = new THREE.Mesh(keep(new THREE.CircleGeometry(width / 2, 24)), keep(new THREE.MeshLambertMaterial({ map: curveTex })))
    cap.rotation.x = -Math.PI / 2
    cap.position.set(x, 0.011, z)
    cap.receiveShadow = true
    scene.add(cap)
    if (!bushes) return
    const nx = -uz, nz = ux
    for (const sd of [-1, 1]) for (const [f, o, h] of [[0.6, 0.9, 1.2], [1.8, 1.3, 0.95]] as const) {
      const bx = x + ux * f + nx * sd * (width / 2 + o), bz = z + uz * f + nz * sd * (width / 2 + o)
      addProp('cafe/3d/bush.webp', bx, bz, h, 1024 / 616, 0.45)
    }
  }
  /** 길: 지나는 점들을 부드럽게 잇는다. bushes 로 시작·끝에 덤불을 둔다(start 끝은 points[0]) */
  const addCurvePath = (points: [number, number][], width: number, bushes: 'none' | 'start' | 'end' | 'both' = 'none') => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)))
    const n = Math.max(8, Math.round(curve.getLength() * 2)), pts = curve.getSpacedPoints(n)
    const pos: number[] = [], uv: number[] = [], idx: number[] = []
    let along = 0
    pts.forEach((p, i) => {
      const t = curve.getTangentAt(i / n), nx = -t.z, nz = t.x, l = Math.hypot(nx, nz) || 1
      pos.push(p.x + (nx / l) * width / 2, 0.012, p.z + (nz / l) * width / 2, p.x - (nx / l) * width / 2, 0.012, p.z - (nz / l) * width / 2)
      if (i) along += p.distanceTo(pts[i - 1])
      uv.push(0, along / width, 1, along / width)
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    })
    const geo = keep(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    if (!curveTex) { curveTex = texOf(assetUrl(WINTER ? 'cafe/3d/snow_path2.webp' : 'cafe/3d/dirt.webp')); curveTex.wrapS = curveTex.wrapT = THREE.RepeatWrapping }
    const path = new THREE.Mesh(geo, keep(new THREE.MeshLambertMaterial({ map: curveTex, side: THREE.DoubleSide })))
    path.receiveShadow = true
    scene.add(path)
    // 두 끝을 둥글게, 원하면 덤불(끝에서 길 안쪽으로 조금 들어가 양옆에)
    const t0 = curve.getTangentAt(0), t1 = curve.getTangentAt(1)
    capEnd(pts[0].x, pts[0].z, t0.x, t0.z, width, bushes === 'start' || bushes === 'both')
    capEnd(pts[n].x, pts[n].z, -t1.x, -t1.z, width, bushes === 'end' || bushes === 'both')
  }
  const addCastleGate = (x: number, z: number, tx: number, tz: number) => {
    const dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l
    // 꼬불꼬불한 길(시작 끝에 덤불)
    const wig: [number, number][] = []
    for (let k = 0; k <= 6; k++) { const f = k / 6, off = Math.sin(f * Math.PI * 2) * Math.sin(f * Math.PI) * 2.2; wig.push([tx + (x - tx) * f - uz * off, tz + (z - tz) * f + ux * off]) }
    addCurvePath(wig, 2.6, 'start')
    const castle = castleSprite({ keep, texOf })
    const g = castle.root
    frameFns.push(() => castle.update(camera))
    g.position.set(x, 0, z)
    g.rotation.y = Math.atan2(ux, uz)
    scene.add(g)
    obstacles.push({ x, z, r: 2.8 })
    return { x: x + ux * 3.4, z: z + uz * 3.4, root: g }
  }
  const addTree = (x: number, z: number, s: number, art: { img: string; aspect: number; h: number } = TREE_ART[0]) => { addProp(art.img, x, z, art.h * s, art.aspect, 0.6 * s) }
  const paperDoll = (tex: THREE.Texture, h: number, aspect: number, feet = 1): Doll => {
    const g = keep(new THREE.PlaneGeometry(h * aspect, h))
    g.translate(0, h / 2 - h * (1 - feet), 0)
    const doll = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide })))
    const shadow = new THREE.Mesh(keep(new THREE.CircleGeometry(h * 0.2, 24)), keep(new THREE.MeshBasicMaterial({ color: 0x3c5a2a, transparent: true, opacity: 0.28, depthWrite: false })))
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.05 // 길(0.02)보다 위: 같은 높이면 겹쳐서 지지직거렸다
    shadow.renderOrder = 1
    shadow.scale.set(1.3, 0.75, 1)
    const root = new THREE.Group(), body = new THREE.Group()
    body.add(doll)
    root.add(shadow, body)
    scene.add(root)
    return { root, body, doll }
  }

  // 아바타
  const me = { x: opts.start.x, z: opts.start.z, dir: 1 as 1 | -1, moving: false }
  let avatar: Doll | null = null, walkT = 0
  const setAvatar = (cv: HTMLCanvasElement) => {
    const tex = texOf(cv)
    if (avatar) { const m = avatar.doll.material as THREE.MeshBasicMaterial; m.map = tex; m.needsUpdate = true }
    else { avatar = paperDoll(tex, AVATAR_H, 1024 / 1536, FEET); opts.onReady?.() }
  }

  const resize = () => {
    const w = el.clientWidth, h = el.clientHeight
    renderer.setSize(w, h, false)
    camera.aspect = w / Math.max(1, h)
    camera.fov = w < h ? 62 : 50
    camera.updateProjectionMatrix()
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(el)

  // 걷기 목표
  let target: { x: number; z: number; arrive?: () => void; dist: number } | null = null
  const marker = new THREE.Mesh(keep(new THREE.RingGeometry(0.3, 0.45, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xff8fab, transparent: true, opacity: 0.85, depthWrite: false })))
  marker.rotation.x = -Math.PI / 2
  marker.visible = false
  scene.add(marker)
  const walkTo = (x: number, z: number, arrive?: () => void, dist = 0.15) => {
    target = { x, z, arrive, dist }
    marker.position.set(x, 0.03, z)
    marker.visible = !arrive
  }

  // 조작
  let yaw = opts.yaw ?? 0
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  const pickables: THREE.Object3D[] = []
  let press: { x: number; y: number; yaw: number; tilt: number; dragged: boolean } | null = null
  /** 카메라 높이: 0 아바타 뒤 낮게 ~ 1 위에서 내려다보기 */
  const tilt = { value: 0 }
  // 확대·축소: 두 손가락 벌리기/모으기, 마우스 휠(세로·가로 화면 모두)
  const zoom = { value: 1 }
  const zoomBy = (k: number) => { zoom.value = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom.value * k)) }
  const fingers = new Map<number, { x: number; y: number }>()
  let pinch = 0
  const onDown = (e: PointerEvent) => {
    dom.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.size >= 2) { const [a, b] = [...fingers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); if (press) press.dragged = true; return }
    press = { x: e.clientX, y: e.clientY, yaw, tilt: tilt.value, dragged: false }
  }
  const onMove = (e: PointerEvent) => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.size >= 2) {
      // 두 손가락: 벌리면 가까이(크게), 모으면 멀리(작게). 돌리기·높이는 그대로
      const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y)
      if (pinch > 0 && d > 0) zoomBy(pinch / d)
      pinch = d
      return
    }
    if (!press) return
    const dx = e.clientX - press.x
    if (Math.abs(dx) > TAP_MOVE || Math.abs(e.clientY - press.y) > TAP_MOVE) press.dragged = true
    if (press.dragged) { yaw = press.yaw - dx * 0.008; if (opts.tiltable) tilt.value = Math.max(0, Math.min(1, press.tilt + (e.clientY - press.y) * 0.004)) }
  }
  const onUp = (e: PointerEvent) => {
    fingers.delete(e.pointerId)
    if (fingers.size < 2) pinch = 0
    if (fingers.size > 0) { if (press) press.dragged = true; return }
    if (press && !press.dragged) {
      const r = dom.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(ndc, camera)
      const hit = pickables.length ? ray.intersectObjects(pickables, true)[0] : undefined
      if (hit && opts.onPick) {
        let o: THREE.Object3D | null = hit.object
        while (o && !pickables.includes(o)) o = o.parent
        if (o) opts.onPick(o)
      } else {
        const g = ray.intersectObject(ground)[0]
        // onGround 가 true 를 돌려주면(놓기 모드 같은 것) 걷지 않는다
        if (g && !opts.onGround?.(g.point.x, g.point.z)) walkTo(g.point.x, g.point.z)
      }
    }
    press = null
  }
  dom.addEventListener('pointerdown', onDown)
  dom.addEventListener('pointermove', onMove)
  dom.addEventListener('pointerup', onUp)
  dom.addEventListener('pointercancel', onUp)
  const onWheel = (e: WheelEvent) => { e.preventDefault(); zoomBy(1 + Math.max(-0.25, Math.min(0.25, e.deltaY * 0.0015))) }
  dom.addEventListener('wheel', onWheel, { passive: false })
  const keys = new Set<string>()
  const kd = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.tagName === 'INPUT') return; keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault() }
  const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase())
  window.addEventListener('keydown', kd)
  window.addEventListener('keyup', ku)

  const pushOut = (o: Mover, r: number) => {
    for (const t of obstacles) {
      const dx = o.x - t.x, dz = o.z - t.z, d = Math.hypot(dx, dz), min = t.r + r
      if (d < min && d > 1e-4) { o.x = t.x + (dx / d) * min; o.z = t.z + (dz / d) * min }
    }
    o.x = Math.max(-B, Math.min(B, o.x))
    o.z = Math.max(-B, Math.min(B, o.z))
  }
  const right = new THREE.Vector3()
  const screenSide = (dx: number, dz: number) => dx * right.x + dz * right.z
  const face = (d: Doll, dir: 1 | -1) => {
    const dx = camera.position.x - d.root.position.x, dz = camera.position.z - d.root.position.z
    d.body.rotation.order = 'YXZ'
    d.body.rotation.y = Math.atan2(dx, dz)
    // 위에서 내려다볼 때는 그림을 카메라 쪽으로 눕혀서 납작해 보이지 않게(낮은 시점에서는 그대로 세워 둔다)
    d.body.rotation.x = -Math.max(0, Math.atan2(camera.position.y - d.root.position.y, Math.hypot(dx, dz)) - 0.5)
    d.doll.scale.x = dir
  }

  const frameFns: ((dt: number, now: number) => void)[] = []
  let overhead: { x: number; z: number; h: number } | null = null
  const camPos = new THREE.Vector3(), look = new THREE.Vector3()
  let last = performance.now(), frame = 0
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    right.set(Math.cos(yaw), 0, -Math.sin(yaw))
    const fx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0)
    const fz = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0)
    let mx = 0, mz = 0
    if (fx || fz) {
      target = null; marker.visible = false
      const vx = -Math.sin(yaw) * fz + right.x * fx, vz = -Math.cos(yaw) * fz + right.z * fx, l = Math.hypot(vx, vz)
      mx = vx / l; mz = vz / l
    } else if (target) {
      const dx = target.x - me.x, dz = target.z - me.z, d = Math.hypot(dx, dz)
      if (d < target.dist) { const done = target.arrive; target = null; marker.visible = false; done?.() } else { mx = dx / d; mz = dz / d }
      // 가는 길에 나무·테이블이 막고 있으면 옆으로 돌아간다(같은 쪽으로 돌아야 좌우로 흔들리며 막히지 않는다)
      if (mx || mz) for (const o of obstacles) {
        const ox = o.x - me.x, oz = o.z - me.z, ahead = ox * mx + oz * mz, side = ox * mz - oz * mx
        if (ahead > 0 && ahead < Math.min(d, o.r + 1.2) && Math.abs(side) < o.r + 0.5) {
          const od = Math.hypot(ox, oz) || 1, out = Math.max(0, (o.r + 0.75 - od) * 2)
          const nx = oz / od - (ox / od) * out, nz = -ox / od - (oz / od) * out, nl = Math.hypot(nx, nz) || 1
          mx = nx / nl; mz = nz / nl
          break
        }
      }
    }
    me.moving = !!(mx || mz)
    if (me.moving) {
      me.x += mx * SPEED * dt; me.z += mz * SPEED * dt
      pushOut(me, 0.45)
      const side = screenSide(mx, mz)
      if (Math.abs(side) > 0.2) me.dir = side > 0 ? 1 : -1
      walkT += dt
    }
    if (overhead) { camPos.set(overhead.x, overhead.h, overhead.z + overhead.h * 0.3); look.set(overhead.x, 0, overhead.z) }
    else {
      // 높이각: 낮게(0.48) ~ 거의 위에서(1.35), 높아질수록 조금 멀리
      const pa = 0.48 + tilt.value * 0.87, dist = (9 + tilt.value * 9) * zoom.value
      camPos.set(me.x + Math.sin(yaw) * Math.cos(pa) * dist, Math.sin(pa) * dist, me.z + Math.cos(yaw) * Math.cos(pa) * dist); look.set(me.x, 1.3 - tilt.value * 0.8, me.z)
    }
    camera.position.lerp(camPos, 1 - Math.pow(0.002, dt))
    camera.lookAt(look)
    sun.position.set(me.x + 18, 30, me.z + 12)
    sun.target.position.set(me.x, 0, me.z)
    if (avatar) {
      avatar.root.position.set(me.x, 0, me.z)
      avatar.body.position.y = me.moving ? Math.abs(Math.sin(walkT * 9)) * 0.12 : 0
      face(avatar, me.dir)
    }
    // 카메라와 아바타 사이를 가리는 나무는 거의 투명하게
    const cx = camera.position.x, cz = camera.position.z, sx = me.x - cx, sz = me.z - cz, len2 = sx * sx + sz * sz || 1
    for (const t of fadeable) {
      const u = Math.max(0, Math.min(1, ((t.x - cx) * sx + (t.z - cz) * sz) / len2))
      t.doll.root.visible = !(Math.hypot(cx + sx * u - t.x, cz + sz * u - t.z) < 2.4 && u < 0.97)
      face(t.doll, 1)
    }
    for (const c of clouds) { c.position.x += dt * 0.6; if (c.position.x > 90) c.position.x = -90 }
    marker.scale.setScalar(1 + Math.sin(now / 200) * 0.08)
    for (const fn of frameFns) fn(dt, now)
    if (backdrop) backdrop.position.set(camera.position.x, backdrop.position.y, camera.position.z)
    renderer.render(scene, camera)
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)

  return {
    scene, camera, ground, rnd, me, obstacles, keep, lambert, texOf, paperDoll, addTree, addProp, addCastleGate, addPath, addCurvePath, setAvatar, walkTo, face, screenSide, pushOut, pickables, setOverhead: (o) => { overhead = o }, tilt, getYaw: () => yaw, zoom, zoomBy,
    onFrame: (fn) => { frameFns.push(fn) },
    dispose: () => {
      cancelAnimationFrame(frame)
      ro.disconnect()
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      owned.forEach((x) => x.dispose())
      renderer.dispose()
      dom.remove()
      snowEl?.remove()
    },
  }
}

/** ✨ 반짝이·💧 같은 글자 그림 하나를 텍스처로(종이 인형·표시용) */
export function emojiCanvas(text: string, size = 128) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.font = `${size * 0.8}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, size / 2, size * 0.55)
  return c
}

/** 나무 표지판 그림(기둥 + 판에 글자 두 줄) */
export function signCanvas(line1: string, line2: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#9a6b45'
  g.fillRect(116, 120, 24, 136)
  g.fillStyle = '#f3d3a2'
  g.strokeStyle = '#9a6b45'
  g.lineWidth = 10
  g.beginPath()
  g.roundRect(14, 24, 228, 112, 22)
  g.fill(); g.stroke()
  g.fillStyle = '#6b4a2b'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = 'bold 44px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
  g.fillText(line1, 128, 62)
  g.font = 'bold 30px sans-serif'
  g.fillText(line2, 128, 108)
  return c
}

/** 집 이름표: 파스텔 리본 알약(이모지 + 방 이름). color는 집마다 다른 파스텔 */
export function nameTagCanvas(emoji: string, name: string, color: string) {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 128
  const g = c.getContext('2d')!
  g.textBaseline = 'middle'
  g.font = 'bold 44px "Apple SD Gothic Neo","Noto Sans KR",sans-serif'
  const tw = g.measureText(name).width
  const w = Math.min(496, tw + 44 + 78), x = (512 - w) / 2
  g.shadowColor = 'rgba(90,60,70,0.28)'; g.shadowBlur = 10; g.shadowOffsetY = 4
  g.fillStyle = color; g.strokeStyle = '#fff'; g.lineWidth = 8
  g.beginPath(); g.roundRect(x, 18, w, 88, 44); g.fill(); g.shadowColor = 'transparent'; g.stroke()
  g.font = '42px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
  g.textAlign = 'left'; g.fillText(emoji, x + 24, 64)
  g.font = 'bold 44px "Apple SD Gothic Neo","Noto Sans KR",sans-serif'
  g.fillStyle = '#6b4b52'; g.fillText(name, x + 24 + 58, 64)
  return c
}

/** 앞모습·뒷모습 그림이 있는 종이 인형(root.userData.tex = [앞, 뒤])을 뒷모습/앞모습으로 */
export function showBack(d: Doll, back: boolean) {
  const t = d.root.userData.tex as THREE.Texture[] | undefined
  if (!t) return
  const m = d.doll.material as THREE.MeshBasicMaterial, want = t[back ? 1 : 0]
  if (m.map !== want) { m.map = want; m.needsUpdate = true }
}
