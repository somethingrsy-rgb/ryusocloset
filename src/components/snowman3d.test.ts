import { describe, expect, it } from 'vitest'
import { GROW, PARTS, radiusFor, stackY } from './snowman3d'

describe('눈사람', () => {
  it('굴린 만큼 커지고 덩이마다 정한 크기를 넘지 않는다', () => {
    for (const [i, p] of PARTS.entries()) {
      const part = i as 0 | 1 | 2
      expect(radiusFor(part, 0)).toBeCloseTo(p.r0)
      expect(radiusFor(part, 1)).toBeGreaterThan(radiusFor(part, 0))
      expect(radiusFor(part, 1000)).toBe(p.cap)
    }
  })
  it('놓을 수 있는 크기까지 굴리는 거리가 너무 길지 않다(몸 10칸 이내)', () => {
    for (const p of PARTS) expect((p.ready - p.r0) / GROW).toBeLessThan(10)
  })
  it('가운데는 몸보다, 머리는 가운데보다 작게 만들어진다', () => {
    expect(PARTS[1].cap).toBeLessThan(PARTS[0].cap)
    expect(PARTS[2].cap).toBeLessThan(PARTS[1].cap)
    expect(PARTS[1].ready).toBeLessThan(PARTS[0].ready)
    expect(PARTS[2].ready).toBeLessThan(PARTS[1].ready)
  })
  it('몸 위에 가운데, 그 위에 머리가 쌓인다(아래서부터 높아진다)', () => {
    const y = stackY([0.6, 0.44, 0.32])
    expect(y[1]).toBeGreaterThan(y[0] + 0.7)
    expect(y[2]).toBeGreaterThan(y[1] + 0.5)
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
    // 가운데·머리 덩이: 눈덩이 뒤로 가서 몸 쪽으로 밀고, 몸 가까이 오면 놓는다
    const body = w.obstacles[0]
    const rollNearBody = () => {
      { // 몸에서 멀어지는 쪽으로 4.5칸 굴려서 키운다
        const b = sn.ballAt()!, dx = b.x - body.x, dz = b.z - body.z, d = Math.hypot(dx, dz)
        w.me.x = b.x - (dx / d) * 1.2; w.me.z = b.z - (dz / d) * 1.2
        pushTo(b.x + (dx / d) * 4.5, b.z + (dz / d) * 4.5)
      }
      // 몸 쪽으로 민다
      for (let n = 0; n < 6; n++) {
        const b = sn.ballAt()!, dx = body.x - b.x, dz = body.z - b.z, d = Math.hypot(dx, dz)
        if (d < 2.4) break
        w.me.x = b.x - (dx / d) * 1.2; w.me.z = b.z - (dz / d) * 1.2
        pushTo(b.x + (dx / d) * (d - 2.0), b.z + (dz / d) * (d - 2.0))
      }
    }
    rollNearBody(); sn.place(); tick(20) // 폴짝 올라가는 중 → 도착
    expect(ui!.part).toBe(2)
    rollNearBody(); sn.place(); tick(20)
    expect(earned).toEqual([5])
    expect(sn.active()).toBe(false)
    expect(JSON.parse(localStorage.getItem('ryuso.walk.snowmen')!)).toHaveLength(1)
  })
})
