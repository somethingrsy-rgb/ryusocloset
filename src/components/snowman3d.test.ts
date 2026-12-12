import { describe, expect, it } from 'vitest'
import { GROW, PARTS, decodeSnow, encodeSnow, radiusFor, stackY } from './snowman3d'

describe('눈사람', () => {
  it('굴린 만큼 커지고 덩이마다 정한 크기를 넘지 않는다', () => {
    for (const [i, p] of PARTS.entries()) {
      const part = i as 0 | 1
      expect(radiusFor(part, 0)).toBeCloseTo(p.r0)
      expect(radiusFor(part, 1)).toBeGreaterThan(radiusFor(part, 0))
      expect(radiusFor(part, 1000)).toBe(p.cap)
    }
  })
  it('놓을 수 있는 크기까지 굴리는 거리가 너무 길지 않다(몸 10칸 이내)', () => {
    for (const p of PARTS) expect((p.ready - p.r0) / GROW).toBeLessThan(10)
  })
  it('눈사람은 두 단(몸·머리)이고 머리는 몸보다 작게 만들어진다', () => {
    expect(PARTS).toHaveLength(2)
    expect(PARTS[1].cap).toBeLessThan(PARTS[0].cap)
    expect(PARTS[1].ready).toBeLessThan(PARTS[0].ready)
  })
  it('머리는 몸 위에 쌓인다(몸 높이보다 높다)', () => {
    const y = stackY([0.6, 0.4])
    expect(y[1]).toBeGreaterThan(y[0] + 0.6)
  })
})

import * as THREE from 'three'
import { vi, beforeEach } from 'vitest'

vi.mock('../lib/sound', () => ({ playOrder: () => {}, playServe: () => {}, playTap: () => {} }))
const earned: number[] = []
vi.mock('../lib/farm', () => ({ actFarm: (a: { type: string; amount: number }) => { if (a.type === 'earn') earned.push(a.amount); return 'saved' } }))

describe('눈사람 만들기(가짜 세상에서 한 바퀴)', () => {
  beforeEach(() => { earned.length = 0; const data = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }) })
  it('눈덩이를 밀어 몸·가운데·머리를 놓으면 눈사람이 완성되고 코인을 받는다', async () => {
    const { attachSnowman } = await import('./snowman3d')
    const frames: ((dt: number, now: number) => void)[] = []
    const w = { scene: new THREE.Scene(), keep: <T,>(x: T) => x, obstacles: [] as { x: number; z: number; r: number }[], me: { x: 0, z: 0, dir: 1 as 1 | -1, moving: false }, onFrame: (f: (dt: number, now: number) => void) => { frames.push(f) } }
    let ui: { part: number; pct: number; ready: boolean; msg: string | null } | null = null
    const sn = attachSnowman(w as never, { bounds: 70, onUi: (u) => { ui = u } })
    const tick = (n = 1) => { for (let i = 0; i < n; i++) frames.forEach((f) => f(0.05, 0)) }
    const pushTo = (tx: number, tz: number) => { // 아바타가 목표로 걷는다(눈덩이가 앞에 있으면 밀린다)
      for (let i = 0; i < 400; i++) { const dx = tx - w.me.x, dz = tz - w.me.z, d = Math.hypot(dx, dz); if (d < 0.1) break; w.me.x += (dx / d) * 0.1; w.me.z += (dz / d) * 0.1; tick() }
    }
    sn.start()
    expect(sn.active()).toBe(true)
    expect(ui!.part).toBe(0)
    sn.place() // 아직 작아서 안 놓인다
    expect(ui!.part).toBe(0)
    pushTo(14, 0.4) // 몸 덩이를 굴린다
    expect(ui!.ready).toBe(true)
    sn.place()
    expect(ui!.part).toBe(1)
    expect(w.obstacles.length).toBe(1)
    // 머리 덩이: 몸에서 멀리 떨어진 곳에서 굴려도 그 자리에서 놓으면 몸 위로 날아가 쌓인다
    const body = w.obstacles[0]
    w.me.x = body.x - 25; w.me.z = body.z + 20 // 몸을 찾으러 가지 않고 멀리 떨어져 있다
    tick()
    const b0 = sn.ballAt()!
    w.me.x = b0.x - 1.2; w.me.z = b0.z
    pushTo(b0.x + 16, b0.z)
    expect(ui!.ready).toBe(true)
    expect(Math.hypot(sn.ballAt()!.x - body.x, sn.ballAt()!.z - body.z)).toBeGreaterThan(10)
    sn.place(); tick(40)
    expect(earned).toEqual([5])
    expect(sn.active()).toBe(false)
    expect(JSON.parse(localStorage.getItem('ryuso.walk.snowmen')!)).toHaveLength(1)
    // 이름 짓기: 이름이 저장되고 이름표가 붙는다(너무 긴 이름은 잘린다)
    expect((ui as { naming?: boolean } | null)?.naming).toBe(true)
    sn.nameLast('  눈이눈이눈이눈이눈이눈이  ')
    expect(JSON.parse(localStorage.getItem('ryuso.walk.snowmen')!)[0].name).toBe('눈이눈이눈이눈이눈이')
    expect(ui).toBeNull()
  })
})

describe('눈사람을 친구에게 보내는 글', () => {
  it('없으면 보내지 않는다', () => expect(encodeSnow([])).toBeNull())
  it('보냈다 받으면 같다(이름의 구분 글자는 빈칸으로)', () => {
    const l = [{ x: 3.5, z: -2, yaw: 1.2, r: [0.5, 0.3] as [number, number], name: '눈,돌이' }, { x: 9, z: 9, yaw: 0, r: [0.4, 0.2] as [number, number] }]
    const d = decodeSnow(encodeSnow(l))
    expect(d).toHaveLength(2)
    expect(d[0]).toMatchObject({ x: 3.5, z: -2, yaw: 1.2, r: [0.5, 0.3], name: '눈 돌이' })
    expect(d[1].name).toBeUndefined()
  })
  it('열두 개가 가득 차도 길이 제한 안, 이상한 글은 버린다', () => {
    const l = Array.from({ length: 12 }, () => ({ x: -199.99, z: -199.99, yaw: -3.14, r: [0.65, 0.42] as [number, number], name: '가나다라마바사아자차' }))
    expect(encodeSnow(l)!.length).toBeLessThan(1400)
    for (const v of [null, 4, 'x', 'v2|1', 'v1|a,b,c,d,e,f', 'v1|999,0,0,0.5,0.3,']) expect(decodeSnow(v)).toEqual([])
  })
})
