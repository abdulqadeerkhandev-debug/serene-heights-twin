import { useNeighbours } from './neighbours'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { CBD_SIGN, CUTS, DECK, GARDEN, LANDMARKS, LAWNS, PARAPETS, UNDERPASS, UNDERPASS_LENGTH, underpassPoint, type Landmark } from '../lib/landmarks'
import { onNight } from './dayNight'
import { Builder } from './kit'
import { Merged } from './Merged'

/**
 * The way on from the plot to CBD Punjab: the corner mall, the two buildings
 * across the boulevard, the CBD gateway sign and towers, and the underpass.
 */

/* ------------------------------------------------------------------ */
/* Facades: one painted module per style, with a matching night picture  */
/* ------------------------------------------------------------------ */

type Style = 'mall' | 'shops' | 'centre' | 'red' | 'cbd'
type Draw = (day: CanvasRenderingContext2D, night: CanvasRenderingContext2D, s: number, r: () => number) => void

/** Metres one repeat covers, across and up. */
const REPEAT: Record<Style, [number, number]> = { mall: [21, 20.4], shops: [24, 11], centre: [24, 20.4], red: [15, 13.5], cbd: [18, 24] }
const WARM = ['#ffd79a', '#ffe7c2', '#f6c077', '#dfe9ff']

const DRAW: Record<Style, Draw> = {
  mall: (d, n, s, r) => {
    d.fillStyle = '#d9c99a'
    d.fillRect(0, 0, s, s)
    const cx = s / 6
    const cy = s / 6
    for (let j = 0; j < 6; j += 1) {
      d.fillStyle = 'rgba(120,96,56,0.35)'
      d.fillRect(0, j * cy, s, 3)
      for (let i = 0; i < 6; i += 1) {
        const [x, y, w, h] = [i * cx + cx * 0.24, j * cy + cy * 0.26, cx * 0.52, cy * 0.5]
        d.fillStyle = '#efe5c6'
        d.fillRect(x - 5, y - 5, w + 10, h + 10)
        d.fillStyle = ['#4d606e', '#5a6e7c', '#3f505c'][Math.floor(r() * 3)]
        d.fillRect(x, y, w, h)
        d.fillStyle = 'rgba(239,229,198,0.9)'
        d.fillRect(x + w / 2 - 1.5, y, 3, h)
        if (r() > 0.5) {
          n.fillStyle = WARM[Math.floor(r() * 4)]
          n.fillRect(x, y, w, h)
        }
      }
    }
  },
  shops: (d, n, s, r) => {
    d.fillStyle = '#33383c'
    d.fillRect(0, 0, s, s)
    for (let j = 0; j < 2; j += 1) {
      for (let i = 0; i < 4; i += 1) {
        const [x, y, w, h] = [i * (s / 4) + 5, j * (s / 2) + s * 0.1, s / 4 - 10, s * 0.38]
        d.fillStyle = r() > 0.5 ? '#6d8794' : '#86a0ab'
        d.fillRect(x, y, w, h)
        n.fillStyle = WARM[Math.floor(r() * 3)]
        n.fillRect(x, y, w, h)
        n.fillStyle = 'rgba(40,24,10,0.45)'
        for (let k = 0; k < 4; k += 1) n.fillRect(x + r() * w * 0.9, y + h * (0.45 + r() * 0.3), 10, h)
      }
    }
  },
  centre: (d, n, s, r) => {
    d.fillStyle = '#b9b6ae'
    d.fillRect(0, 0, s, s)
    const cy = s / 6
    for (let j = 0; j < 6; j += 1) {
      d.fillStyle = '#4c5b66'
      d.fillRect(0, j * cy + cy * 0.3, s, cy * 0.5)
      for (let i = 0; i < 8; i += 1) {
        const x = (i * s) / 8
        d.fillStyle = `rgba(160,190,205,${r() * 0.4})`
        d.fillRect(x + 4, j * cy + cy * 0.3, s / 8 - 8, cy * 0.5)
        d.fillStyle = '#9c998f'
        d.fillRect(x - 3, j * cy, 6, cy)
        if (r() > 0.55) {
          n.fillStyle = WARM[Math.floor(r() * 4)]
          n.fillRect(x + 5, j * cy + cy * 0.32, s / 8 - 10, cy * 0.46)
        }
      }
    }
  },
  red: (d, n, s, r) => {
    for (let j = 0; j < 10; j += 1) {
      for (let i = 0; i < 6; i += 1) {
        const v = 0.85 + r() * 0.3
        d.fillStyle = `rgb(${148 * v},${50 * v},${36 * v})`
        d.fillRect((i * s) / 6, (j * s) / 10, s / 6, s / 10)
        d.fillStyle = 'rgba(40,8,4,0.5)'
        d.fillRect((i * s) / 6, (j * s) / 10, s / 6, 2)
        d.fillRect((i * s) / 6, (j * s) / 10, 2, s / 10)
      }
    }
    for (let i = 0; i < 4; i += 1) {
      const x = (i + 0.35) * (s / 4)
      const y = r() * s * 0.3
      const h = s * (0.4 + r() * 0.3)
      d.fillStyle = '#1b2026'
      d.fillRect(x, y, s * 0.075, h)
      if (r() > 0.3) {
        n.fillStyle = WARM[Math.floor(r() * 3)]
        n.fillRect(x + 4, y + 6, s * 0.075 - 8, h * (0.4 + r() * 0.5))
      }
    }
  },
  cbd: (d, n, s, r) => {
    const g = d.createLinearGradient(0, 0, s, s)
    g.addColorStop(0, '#7fa3b8')
    g.addColorStop(1, '#5a7f95')
    d.fillStyle = g
    d.fillRect(0, 0, s, s)
    for (let j = 0; j < 6; j += 1) {
      for (let i = 0; i < 12; i += 1) {
        const [x, y] = [(i * s) / 12, (j * s) / 6]
        d.fillStyle = `rgba(${r() > 0.5 ? '230,244,250' : '20,44,60'},${r() * 0.2})`
        d.fillRect(x, y, s / 12, s / 6)
        if (r() > 0.5) {
          n.fillStyle = WARM[Math.floor(r() * 4)]
          n.globalAlpha = 0.4 + r() * 0.6
          n.fillRect(x + 2, y + 12, s / 12 - 4, s / 6 - 18)
          n.globalAlpha = 1
        }
        d.fillStyle = 'rgba(24,36,44,0.55)'
        d.fillRect(x, y, 2, s / 6)
      }
      d.fillStyle = '#d5dde0'
      d.fillRect(0, (j * s) / 6, s, 8)
    }
  },
}

const facades = new Map<Style, THREE.MeshStandardMaterial>()
function facade(style: Style): THREE.MeshStandardMaterial {
  const hit = facades.get(style)
  if (hit) return hit
  const make = () => {
    const el = document.createElement('canvas')
    el.width = 512
    el.height = 512
    return el
  }
  const [day, night] = [make(), make()]
  const [d, n] = [day.getContext('2d'), night.getContext('2d')]
  if (d && n) {
    let seed = 411 + style.length * 97
    n.fillStyle = '#000'
    n.fillRect(0, 0, 512, 512)
    DRAW[style](d, n, 512, () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    })
  }
  const texture = (el: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(el)
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const glassy = style === 'cbd' || style === 'shops'
  const material = new THREE.MeshStandardMaterial({
    map: texture(day),
    emissiveMap: texture(night),
    emissive: '#ffffff',
    emissiveIntensity: 0,
    roughness: glassy ? 0.16 : 0.8,
    metalness: glassy ? 0.55 : 0.05,
    envMapIntensity: glassy ? 1.3 : 0.8,
    side: THREE.DoubleSide,
  })
  onNight((v) => {
    material.emissiveIntensity = v * 0.95
  })
  facades.set(style, material)
  return material
}

const roofMaterial = new THREE.MeshStandardMaterial({ color: '#8f8b82', roughness: 0.95, side: THREE.DoubleSide })

type Pt = [number, number]
interface Block {
  pts: Pt[]
  y0: number
  y1: number
  style: Style
}

/** Scale a footprint about its middle. */
const inset = (pts: Pt[], k: number): Pt[] => {
  const cx = pts.reduce((t, p) => t + p[0], 0) / pts.length
  const cz = pts.reduce((t, p) => t + p[1], 0) / pts.length
  return pts.map(([x, z]) => [cx + (x - cx) * k, cz + (z - cz) * k])
}

function blocksOf(l: Landmark): Block[] {
  switch (l.id) {
    case 'mall':
      // Glazed podium, then two wings with a recess between, as in the aerial
      return [
        { pts: l.pts, y0: 0, y1: 11, style: 'shops' },
        { pts: [[100, 13], [119, 13], [119, -43], [100, -43]], y0: 11, y1: l.h, style: 'mall' },
        { pts: [[126, 13], [145, 13], [147, 0], [128, -30], [126, -30]], y0: 11, y1: l.h - 3.4, style: 'mall' },
        { pts: [[119, 4], [126, 4], [126, -24], [119, -24]], y0: 11, y1: l.h + 3, style: 'mall' },
      ]
    case 'centre':
      return [{ pts: l.pts, y0: 0, y1: 8, style: 'shops' }, { pts: inset(l.pts, 0.97), y0: 8, y1: l.h, style: 'centre' }]
    case 'red':
      return [{ pts: l.pts, y0: 0, y1: 22, style: 'red' }, { pts: inset(l.pts, 0.9), y0: 22, y1: l.h, style: 'cbd' }]
    default:
      return [
        { pts: l.pts, y0: 0, y1: 10, style: 'shops' },
        { pts: inset(l.pts, 0.92), y0: 10, y1: l.h * 0.72, style: 'cbd' },
        { pts: inset(l.pts, 0.74), y0: l.h * 0.72, y1: l.h, style: 'cbd' },
      ]
  }
}

function buildLandmarks() {
  const walls = new Map<Style, { pos: number[]; uv: number[] }>()
  const roof: number[] = []
  for (const block of LANDMARKS.flatMap(blocksOf)) {
    const { pts, y0, y1, style } = block
    const w = walls.get(style) ?? { pos: [], uv: [] }
    walls.set(style, w)
    const [ru, rv] = REPEAT[style]
    let run = 0
    pts.forEach(([ax, az], i) => {
      const [bx, bz] = pts[(i + 1) % pts.length]
      const len = Math.hypot(bx - ax, bz - az)
      const [u0, u1, v0, v1] = [run / ru, (run + len) / ru, (y0 - block.y0) / rv, (y1 - block.y0) / rv]
      run += len
      w.pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y0, az, bx, y1, bz, ax, y1, az)
      w.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1)
      const c = inset(pts, 0)[0]
      roof.push(c[0], y1, c[1], ax, y1, az, bx, y1, bz)
    })
  }
  const finish = (pos: number[], uv?: number[]) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.computeVertexNormals()
    return g
  }
  return { walls: [...walls].map(([style, w]) => ({ style, geometry: finish(w.pos, w.uv) })), roof: finish(roof) }
}

/* ------------------------------------------------------------------ */
/* Underpass and gateway                                                */
/* ------------------------------------------------------------------ */

function buildUnderpass() {
  const b = new Builder()
  const U = UNDERPASS
  const n = 96
  const at = (s: number, off: number, y?: number): number[] => {
    const p = underpassPoint(s, off)
    return [p.x, y ?? p.y, p.z]
  }
  for (let i = 0; i < n; i += 1) {
    const s0 = (i / n) * UNDERPASS_LENGTH
    const s1 = ((i + 1) / n) * UNDERPASS_LENGTH
    const mid = underpassPoint((s0 + s1) / 2)
    const lift = (s: number, off: number, dy: number) => at(s, off, underpassPoint(s).y + dy)
    const covered = mid.z > DECK.from && mid.z < DECK.to
    b.quad(lift(s0, -U.half, 0), lift(s0, U.half, 0), lift(s1, U.half, 0), lift(s1, -U.half, 0), 'asphalt')
    for (const side of [-1, 1]) {
      const o = side * U.half
      // Wall, then a light line and the striped kerb along its foot
      const strip = (off: number, y0: number, y1: number, mat: Parameters<Builder['quad']>[4], color?: string) => {
        const [p, q] = side < 0 ? [s0, s1] : [s1, s0]
        b.quad(lift(p, off, y0), lift(q, off, y0), [...at(q, off, underpassPoint(q).y + y1)], [...at(p, off, underpassPoint(p).y + y1)], mat, color)
      }
      const [p, q] = side < 0 ? [s0, s1] : [s1, s0]
      if (mid.y < -0.05) b.quad(lift(p, o, 0), lift(q, o, 0), at(q, o, -0.02), at(p, o, -0.02), 'paint', '#bcb9b0')
      strip(o - side * 0.12, 0, 0.3, 'paint', i % 2 ? '#25262a' : '#e0b838')
      if (mid.y < -3.4) strip(o - side * 0.03, 2.6, 2.72, 'glow')
    }
    if (i % 4 < 2) b.quad(lift(s0, -0.07, 0.012), lift(s0, 0.07, 0.012), lift(s1, 0.07, 0.012), lift(s1, -0.07, 0.012), 'paint', '#ece8dc')
    if (covered) {
      b.quad(at(s1, -U.half - 0.3, -0.72), at(s1, U.half + 0.3, -0.72), at(s0, U.half + 0.3, -0.72), at(s0, -U.half - 0.3, -0.72), 'concrete')
      if (i % 3 === 0) b.quad(at(s1, -0.6, -0.74), at(s1, 0.6, -0.74), at(s0, 0.6, -0.74), at(s0, -0.6, -0.74), 'glow')
    }
    // Pavement filling the corner outside the bend
    if (mid.x < U.bend.x && mid.z > DECK.to - 1) {
      const a = at(s0, -U.half, 0.004)
      const c = at(s1, -U.half, 0.004)
      b.quad([a[0], 0.004, CUTS.north.z1], a, c, [c[0], 0.004, CUTS.north.z1], 'slab')
    }
  }
  for (const p of PARAPETS) {
    b.box(p.x0, p.x1, -0.1, 0.92, p.z0, p.z1, 'slab')
    b.box(p.x0 - 0.04, p.x1 + 0.04, 0.92, 1, p.z0 - 0.04, p.z1 + 0.04, 'dark')
  }
  // Portal beams
  b.box(CUTS.south.x0, CUTS.south.x1, -0.75, 0, DECK.from, DECK.from + 0.3, 'stone')
  b.box(CUTS.north.x0, U.bend.x + 1, -0.75, 0, DECK.to - 0.3, DECK.to, 'stone')

  // Lawns, and the pale wall along the front of the garden next door
  for (const g of LAWNS) b.box(g.x0, g.x1, -0.08, 0.05, g.z0, g.z1, 'green')
  b.box(GARDEN.x0, GARDEN.x1, 0, 2.2, GARDEN.z1, GARDEN.z1 + 0.3, 'plaster')
  b.box(GARDEN.x0, GARDEN.x1, 2.2, 2.28, GARDEN.z1 - 0.05, GARDEN.z1 + 0.35, 'dark')

  // Gateway sign: a white mast with the crescent ring over the name boards
  const { x, z, h } = CBD_SIGN
  b.box(x - 3, x + 3, 0, 0.5, z - 2, z + 2, 'slab')
  b.box(x - 2.8, x + 2.8, 0.5, 0.95, z - 1.8, z + 1.8, 'green')
  b.round('cyl', x - 0.42, x + 0.42, 0, h * 0.68, z - 0.42, z + 0.42, 'paint', '#f1f1ec')
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2
    const thick = 0.12 + 0.34 * Math.max(0, Math.cos(a - Math.PI * 1.25))
    const cy = h - 2.6
    b.box(x - 0.16, x + 0.16, cy + Math.sin(a) * 2.2 - thick, cy + Math.sin(a) * 2.2 + thick, z + Math.cos(a) * 2.2 - thick, z + Math.cos(a) * 2.2 + thick, 'glow')
  }
  return b.build()
}

function board(lines: Array<{ text: string; size: number; color: string }>, w: number, h: number, back: string | null): THREE.CanvasTexture {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')
  if (ctx) {
    if (back) {
      ctx.fillStyle = back
      ctx.fillRect(0, 0, w, h)
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const total = lines.reduce((t, l) => t + l.size * 1.12, 0)
    let y = (h - total) / 2
    for (const l of lines) {
      ctx.font = `800 ${l.size}px Manrope, Arial, sans-serif`
      ctx.fillStyle = l.color
      ctx.fillText(l.text, w / 2, y + l.size * 0.58, w * 0.94)
      y += l.size * 1.12
    }
  }
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function District() {
  const built = useMemo(buildLandmarks, [])
  const underpass = useMemo(buildUnderpass, [])
  const signs = useMemo(
    () => ({
      cbd: board([{ text: 'CBD', size: 190, color: '#0d7a45' }, { text: 'PUNJAB', size: 92, color: '#0d7a45' }], 512, 384, '#f6f7f2'),
      portal: board([{ text: 'CBD PUNJAB UNDERPASS', size: 60, color: '#f6e3b8' }], 1024, 96, '#14181b'),
      mall: board([{ text: 'TOWER MALL', size: 100, color: '#fff3d6' }], 1024, 144, '#26221c'),
    }),
    [],
  )
  useEffect(() => () => Object.values(signs).forEach((t) => t.dispose()), [signs])
  const plane = (map: THREE.Texture, w: number, h: number, at: [number, number, number], turn: number, key: string, clear = false) => (
    <mesh key={key} position={at} rotation={[0, turn, 0]} raycast={() => null}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={map} transparent={clear} color="#e2e2e2" />
    </mesh>
  )
  const { x, z, h } = CBD_SIGN
  const lane = (CUTS.south.x0 + CUTS.south.x1) / 2
  const near = useNeighbours()
  return (
    <group>
      {built.walls.map(({ style, geometry }) => (
        <mesh key={style} visible={near} geometry={geometry} material={facade(style)} raycast={() => null} castShadow receiveShadow />
      ))}
      <mesh visible={near} geometry={built.roof} material={roofMaterial} raycast={() => null} />
      <Merged items={underpass} shadows={false} />
      {/* Boards face the traffic from both ends of the boulevard */}
      {plane(signs.cbd, 4.8, 3.6, [x - 0.5, h * 0.62, z], -Math.PI / 2, 'cbd-w')}
      {plane(signs.cbd, 4.8, 3.6, [x + 0.5, h * 0.62, z], Math.PI / 2, 'cbd-e')}
      {plane(signs.portal, 6.4, 0.6, [lane, -0.37, DECK.from - 0.03], Math.PI, 'portal-s')}
      {plane(signs.portal, 6.4, 0.6, [327.5, -0.37, DECK.to + 0.03], 0, 'portal-n')}
      {near && plane(signs.mall, 16, 2.25, [122.5, 9.4, 14.2], 0, 'mall-f', true)}
      {near && plane(signs.mall, 16, 2.25, [98.8, 9.4, -10], -Math.PI / 2, 'mall-w', true)}
    </group>
  )
}
