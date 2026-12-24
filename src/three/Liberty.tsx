import { useMemo } from 'react'
import * as THREE from 'three'
import { APPROACH, U_TURNS, uTurnPoint, type Approach } from '../lib/liberty'
import { ROAD_WEST } from '../lib/street'
import { Builder } from './kit'
import { Merged } from './Merged'

/**
 * The boulevard from Liberty Roundabout to the plot: the bend, the service road
 * leaving it, and the two U-turns through the median (`liberty.ts`). Also the
 * lettering that names the service road in front of the plot.
 */

const STEP = 3
/** Kerbs stop this far either side of a U-turn's mouth. */
const MOUTH = 7

type Edge = (x: number) => number

function build() {
  const b = new Builder()
  // A strip between two curves, facing up
  const strip = (from: number, to: number, z0: Edge, z1: Edge, y: number, mat: 'asphalt' | 'green' | 'paint', color?: string) => {
    for (let x = from; x < to - 0.01; x += STEP) {
      const n = Math.min(to, x + STEP)
      b.quad([x, y, z1(x)], [n, y, z1(n)], [n, y, z0(n)], [x, y, z0(x)], mat, color)
    }
  }
  // Half width along z, so a slanted road keeps its true width
  const wide = (r: Approach, x: number, w: number) => w * Math.hypot(1, r.z(x + 0.5) - r.z(x - 0.5))
  const edge = (r: Approach, side: 1 | -1, inset = 0): Edge => (x) => r.z(x) + side * wide(r, x, r.half - inset)

  const { service, near, far, farSide } = APPROACH
  strip(-312, ROAD_WEST, edge(service, 1), edge(near, -1), 0.02, 'green')
  strip(-306, ROAD_WEST, edge(near, 1), edge(far, -1), 0.02, 'green')
  strip(-312, ROAD_WEST, edge(far, 1), edge(farSide, -1), 0.02, 'green')
  ;[service, near, far, farSide].forEach((r, i) => {
    const y = 0.045 + i * 0.005
    strip(r.from, ROAD_WEST, edge(r, -1), edge(r, 1), y, 'asphalt')
    for (let x = r.from + 14; x < ROAD_WEST - 3; x += 7) strip(x, x + 2.8, (v) => r.z(v) - 0.08, (v) => r.z(v) + 0.08, y + 0.012, 'paint', '#ece8dc')
  })

  for (const turn of U_TURNS) {
    const at = (t: number, off: number, y: number): number[] => {
      const p = uTurnPoint(turn, t)
      const q = uTurnPoint(turn, t + 0.01)
      const d = Math.hypot(q.x - p.x, q.z - p.z) || 1
      // `off` is to the right of the way the traffic turns
      return [p.x - ((q.z - p.z) / d) * off, y, p.z + ((q.x - p.x) / d) * off]
    }
    for (let i = 0; i < 24; i += 1) b.quad(at(i / 24, 3.1, 0.068), at((i + 1) / 24, 3.1, 0.068), at((i + 1) / 24, -3.1, 0.068), at(i / 24, -3.1, 0.068), 'asphalt')
    for (const t of [0.24, 0.5, 0.76]) {
      b.quad(at(t - 0.06, 0.16, 0.082), at(t, 0.16, 0.082), at(t, -0.16, 0.082), at(t - 0.06, -0.16, 0.082), 'paint', '#f0ead8')
      b.quad(at(t, 0.75, 0.082), at(t + 0.05, 0, 0.082), at(t + 0.05, 0, 0.082), at(t, -0.75, 0.082), 'paint', '#f0ead8')
    }
  }

  // Yellow-and-black kerbs, open where a U-turn joins
  const kerb = (r: Approach, side: 1 | -1, from: number, gaps: number[]) => {
    const z = edge(r, side, -0.1)
    for (let x = from, i = 0; x < ROAD_WEST - 0.1; x += 1.5, i += 1) {
      if (gaps.some((g) => Math.abs(x - g) < MOUTH)) continue
      const n = Math.min(ROAD_WEST, x + 1.5)
      const color = i % 2 ? '#25262a' : '#e0b838'
      b.quad([x, 0.2, z(x) + 0.12], [n, 0.2, z(n) + 0.12], [n, 0.2, z(n) - 0.12], [x, 0.2, z(x) - 0.12], 'paint', color)
      b.quad([x, 0, z(x) + 0.12], [n, 0, z(n) + 0.12], [n, 0.2, z(n) + 0.12], [x, 0.2, z(x) + 0.12], 'paint', color)
      b.quad([n, 0, z(n) - 0.12], [x, 0, z(x) - 0.12], [x, 0.2, z(x) - 0.12], [n, 0.2, z(n) - 0.12], 'paint', color)
    }
  }
  const mouths = U_TURNS.map((t) => t.x)
  kerb(near, 1, -306, mouths)
  kerb(far, -1, -306, mouths)
  kerb(service, 1, -312, [])
  kerb(near, -1, -312, [])
  // Sign posts at each U-turn
  for (const turn of U_TURNS) {
    const p = signAt(turn.x, turn.swing)
    b.round('cyl', p.x - 0.07, p.x + 0.07, 0, 3.6, p.z - 0.07, p.z + 0.07, 'dark')
  }
  return b.build()
}

/** The island beside a U-turn, on the side its loop swings away from. */
function signAt(x: number, swing: number): { x: number; z: number } {
  const sx = x + swing + Math.sign(swing) * 4.4
  return { x: sx, z: (APPROACH.near.z(sx) + APPROACH.far.z(sx)) / 2 }
}

function lettering(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')
  if (ctx) draw(ctx)
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function Liberty() {
  const items = useMemo(build, [])
  const { words, sign } = useMemo(
    () => ({
      words: lettering(256, 512, (ctx) => {
        ctx.fillStyle = '#f3efe2'
        ctx.font = '700 60px Arial, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.setTransform(1, 0, 0, 2.6, 0, 0)
        // Read from the driver's seat: the nearer word comes first.
        ctx.fillText('ROAD', 128, 48)
        ctx.fillText('SERVICE', 128, 142, 244)
      }),
      sign: lettering(256, 256, (ctx) => {
        ctx.fillStyle = '#0f4fa3'
        ctx.fillRect(0, 0, 256, 256)
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 8
        ctx.strokeRect(10, 10, 236, 236)
        ctx.lineWidth = 24
        ctx.beginPath()
        ctx.moveTo(84, 212)
        ctx.lineTo(84, 108)
        ctx.arc(128, 108, 44, Math.PI, 0)
        ctx.lineTo(172, 140)
        ctx.stroke()
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.moveTo(136, 140)
        ctx.lineTo(208, 140)
        ctx.lineTo(172, 196)
        ctx.fill()
      }),
    }),
    [],
  )
  return (
    <group>
      <Merged items={items} />
      {[-150, -44, 52].map((x) => (
        <mesh key={x} position={[x, 0.03, 27.8]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} raycast={() => null}>
          <planeGeometry args={[3, 8]} />
          <meshStandardMaterial map={words} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} roughness={0.9} />
        </mesh>
      ))}
      {U_TURNS.map((turn) => {
        const p = signAt(turn.x, turn.swing)
        // Faces the traffic that uses it
        return (
          <mesh key={turn.id} position={[p.x, 3, p.z]} rotation={[0, turn.from === 'near' ? -Math.PI / 2 : Math.PI / 2, 0]} raycast={() => null}>
            <planeGeometry args={[1.5, 1.5]} />
            <meshBasicMaterial map={sign} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        )
      })}
    </group>
  )
}
