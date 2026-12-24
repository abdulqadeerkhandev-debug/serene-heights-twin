import * as THREE from 'three'
import type { Mat, Part } from '../lib/levelParts'
import { wx, wz } from '../lib/towerLayout'
import { asset } from '../lib/assets'
import { onNight } from './dayNight'

/**
 * Materials and a small geometry builder.
 *
 * Every surface texture is drawn at load time, tiled in metres, and shared by
 * the whole scene. Boxes and rounds are merged into one mesh per material, so a
 * furnished floor of two thousand pieces costs about a dozen draw calls.
 */

const random = (seed: number) => {
  let v = seed
  return () => {
    v = (v * 16807) % 2147483647
    return (v - 1) / 2147483646
  }
}

function canvas(size: number, draw: (ctx: CanvasRenderingContext2D, s: number, r: () => number) => void, seed = 11): THREE.CanvasTexture {
  const el = document.createElement('canvas')
  el.width = size
  el.height = size
  const ctx = el.getContext('2d')
  if (ctx) draw(ctx, size, random(seed))
  const t = new THREE.CanvasTexture(el)
  t.wrapS = THREE.RepeatWrapping
  t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const speckle = (ctx: CanvasRenderingContext2D, s: number, r: () => number, n: number, alpha: number) => {
  for (let i = 0; i < n; i += 1) {
    ctx.fillStyle = r() > 0.5 ? `rgba(255,255,255,${alpha * r()})` : `rgba(0,0,0,${alpha * r()})`
    const w = 1 + r() * 2.4
    ctx.fillRect(r() * s, r() * s, w, w)
  }
}

/** Large-format panels with fine shadow joints. */
const stoneTexture = (base: [number, number, number], cols: number, rows: number, seed: number) =>
  canvas(
    512,
    (ctx, s, r) => {
      const w = s / cols
      const h = s / rows
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          const k = (r() - 0.5) * 9
          ctx.fillStyle = `rgb(${base[0] + k},${base[1] + k},${base[2] + k})`
          ctx.fillRect(i * w, j * h, w, h)
        }
      }
      speckle(ctx, s, r, 5200, 0.07)
      ctx.fillStyle = 'rgba(30,32,34,0.55)'
      for (let i = 0; i < cols; i += 1) ctx.fillRect(i * w, 0, 2, s)
      for (let j = 0; j < rows; j += 1) ctx.fillRect(0, j * h, s, 2)
    },
    seed,
  )

const woodTexture = (base: string, planks: number, seed: number) =>
  canvas(
    512,
    (ctx, s, r) => {
      const w = s / planks
      for (let i = 0; i < planks; i += 1) {
        ctx.fillStyle = base
        ctx.fillRect(i * w, 0, w, s)
        ctx.fillStyle = `rgba(${r() > 0.5 ? '255,220,170' : '40,20,8'},${0.05 + r() * 0.12})`
        ctx.fillRect(i * w, 0, w, s)
        for (let g = 0; g < 26; g += 1) {
          ctx.fillStyle = `rgba(50,26,10,${0.05 + r() * 0.1})`
          ctx.fillRect(i * w + r() * w, 0, 1 + r(), s)
        }
        ctx.fillStyle = 'rgba(20,10,4,0.5)'
        ctx.fillRect(i * w, 0, 1.6, s)
      }
    },
    seed,
  )

const herringbone = () =>
  canvas(512, (ctx, s, r) => {
    ctx.fillStyle = '#9b7146'
    ctx.fillRect(0, 0, s, s)
    const w = s / 16
    const l = s / 4
    ctx.save()
    for (let k = -8; k < 24; k += 1) {
      for (let i = -4; i < 20; i += 1) {
        const x = i * w + k * w
        const y = k * w - i * w
        for (const turn of [0, 1]) {
          ctx.save()
          ctx.translate(x + (turn ? w : 0), y + (turn ? 0 : 0))
          const v = 0.82 + r() * 0.3
          ctx.fillStyle = `rgb(${168 * v},${122 * v},${78 * v})`
          if (turn) ctx.fillRect(0, 0, l, w - 1.4)
          else ctx.fillRect(0, 0, w - 1.4, l)
          ctx.restore()
        }
      }
    }
    ctx.restore()
  }, 5)

/** Polished white marble slabs with soft grey and gold veins. */
const marbleTexture = () =>
  canvas(
    1024,
    (ctx, s, r) => {
      ctx.fillStyle = '#efebe4'
      ctx.fillRect(0, 0, s, s)
      const half = s / 2
      for (const [ox, oy] of [[0, 0], [half, 0], [0, half], [half, half]]) {
        ctx.save()
        ctx.beginPath()
        ctx.rect(ox, oy, half, half)
        ctx.clip()
        for (let i = 0; i < 26; i += 1) {
          let x = ox + r() * half * 1.4 - half * 0.2
          let y = oy - 20
          const main = i < 4
          ctx.beginPath()
          ctx.moveTo(x, y)
          while (y < oy + half + 20) {
            x += (r() - 0.36) * 46
            y += 10 + r() * 26
            ctx.lineTo(x, y)
          }
          const gold = r() > 0.72
          ctx.strokeStyle = gold ? `rgba(176,140,84,${main ? 0.3 : 0.12})` : `rgba(96,98,104,${main ? 0.3 : 0.08})`
          ctx.filter = main ? 'blur(1.4px)' : 'blur(5px)'
          ctx.lineWidth = main ? 2 + r() * 3 : 6 + r() * 16
          ctx.stroke()
        }
        ctx.restore()
      }
      ctx.filter = 'none'
      ctx.fillStyle = 'rgba(120,112,100,0.55)'
      for (const v of [0, half]) {
        ctx.fillRect(v, 0, 2, s)
        ctx.fillRect(0, v, s, 2)
      }
    },
    71,
  )

/** Clay pavers in running bond, as laid in the side passages. */
const brickTexture = () =>
  canvas(
    512,
    (ctx, s, r) => {
      ctx.fillStyle = '#6f6156'
      ctx.fillRect(0, 0, s, s)
      const w = s / 8
      const h = s / 16
      for (let j = 0; j < 16; j += 1) {
        for (let i = -1; i < 8; i += 1) {
          const v = 0.82 + r() * 0.3
          ctx.fillStyle = `rgb(${158 * v},${116 * v},${92 * v})`
          ctx.fillRect(i * w + (j % 2 ? w / 2 : 0) + 1.5, j * h + 1.5, w - 3, h - 3)
        }
      }
      speckle(ctx, s, r, 5000, 0.08)
    },
    27,
  )

const flat = (base: number, spread: number, seed: number, tint: [number, number, number] = [1, 1, 1]) =>
  canvas(
    256,
    (ctx, s, r) => {
      ctx.fillStyle = `rgb(${base * tint[0]},${base * tint[1]},${base * tint[2]})`
      ctx.fillRect(0, 0, s, s)
      speckle(ctx, s, r, 9000, spread)
    },
    seed,
  )

/** Metres covered by one repeat of each texture. */
const TILE: Partial<Record<Mat, number>> = {
  stone: 4.8,
  stoneDark: 4.8,
  slab: 4,
  concrete: 4,
  tile: 2.4,
  asphalt: 5,
  brick: 1.8,
  plaster: 4,
  wood: 1.2,
  floorWood: 2,
  marble: 2.4,
  green: 1.1,
  glassTint: 14.4,
}

/**
 * Frameless shopfront glass: clear looking straight in, and a mirror of the sky
 * and skyline at a slant, as in the developer's showroom render.
 */
function shopGlass(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: '#dfe9ee',
    roughness: 0.015,
    metalness: 0.92,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
    envMapIntensity: 1.5,
    side: THREE.DoubleSide,
  })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float slant = 1.0 - abs(dot(normalize(vViewPosition), normalize(normal)));
      diffuseColor.a = mix(diffuseColor.a, 0.78, pow(slant, 2.4));
      #include <opaque_fragment>`,
    )
  }
  return material
}

/** Rooms behind the tinted glass at night, 3.6 m each: some lit from the ceiling. */
const litRooms = () =>
  canvas(
    256,
    (ctx, s, r) => {
      ctx.fillStyle = '#050403'
      ctx.fillRect(0, 0, s, s)
      const c = s / 4
      for (let i = 0; i < 16; i += 1) {
        if (r() > 0.6) continue
        const [x, y] = [(i % 4) * c, Math.floor(i / 4) * c]
        const g = ctx.createLinearGradient(0, y, 0, y + c)
        g.addColorStop(0, '#ffe0ab')
        g.addColorStop(0.16, '#e0a35c')
        g.addColorStop(1, '#5a3a1c')
        ctx.globalAlpha = 0.45 + r() * 0.55
        ctx.fillStyle = g
        ctx.fillRect(x, y, c, c)
      }
      ctx.globalAlpha = 1
    },
    63,
  )

let library: Record<Mat, THREE.Material> | null = null

export function materials(): Record<Mat, THREE.Material> {
  if (library) return library
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o })
  library = {
    stone: std({ map: stoneTexture([122, 121, 126], 4, 3, 21), roughness: 0.72 }),
    stoneDark: std({ map: stoneTexture([92, 94, 96], 4, 3, 22), roughness: 0.7 }),
    concrete: std({ map: flat(158, 0.035, 31), roughness: 0.92 }),
    slab: std({ map: flat(182, 0.05, 32, [1, 0.995, 0.98]), roughness: 0.78 }),
    tile: std({ map: stoneTexture([206, 201, 191], 3, 3, 23), roughness: 0.3, envMapIntensity: 0.8 }),
    asphalt: std({ map: flat(74, 0.12, 33), roughness: 0.95 }),
    brick: std({ map: brickTexture(), roughness: 0.92 }),
    plaster: std({ map: flat(222, 0.025, 34, [1, 0.985, 0.95]), roughness: 0.95 }),
    wood: std({ map: woodTexture('#7d5637', 6, 41), roughness: 0.58 }),
    floorWood: std({ map: herringbone(), roughness: 0.42 }),
    marble: std({ map: marbleTexture(), roughness: 0.12, envMapIntensity: 0.9 }),
    dark: std({ color: '#1d2023', roughness: 0.42, metalness: 0.45 }),
    bronze: std({ color: '#b08a52', roughness: 0.32, metalness: 0.85 }),
    glass: new THREE.MeshStandardMaterial({
      color: '#c5dbe2',
      roughness: 0.04,
      metalness: 0.1,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      envMapIntensity: 1.5,
      side: THREE.DoubleSide,
    }),
    glassFront: shopGlass(),
    glassTint: new THREE.MeshStandardMaterial({ color: '#45545c', roughness: 0.07, metalness: 0.75, envMapIntensity: 1.35 }),
    glassLit: new THREE.MeshStandardMaterial({
      color: '#8d8474',
      roughness: 0.12,
      metalness: 0.35,
      emissive: '#ffcd8a',
      emissiveIntensity: 0.42,
    }),
    glow: new THREE.MeshBasicMaterial({ color: '#fff0cf', toneMapped: false }),
    paint: std({ vertexColors: true, roughness: 0.68 }),
    green: std({ color: '#b9bd8d', roughness: 0.95 }),
  }
  // Photographs take over from the drawn textures once they arrive
  const photo = (mat: Mat, key: 'map' | 'normalMap', file: string) =>
    new THREE.TextureLoader().load(asset(`/assets/interiors/${file}`), (t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = 8
      if (key === 'map') t.colorSpace = THREE.SRGBColorSpace
      const m = library![mat] as THREE.MeshStandardMaterial
      m[key] = t
      m.needsUpdate = true
    })
  photo('green', 'map', '../trees/hedge.jpg')
  photo('floorWood', 'map', 'parquet.jpg')
  photo('floorWood', 'normalMap', 'parquet-normal.jpg')
  photo('wood', 'map', 'walnut.jpg')
  const tinted = library.glassTint as THREE.MeshStandardMaterial
  const warm = library.glassLit as THREE.MeshStandardMaterial
  tinted.emissive.set('#ffffff')
  tinted.emissiveMap = litRooms()
  onNight((night) => {
    tinted.emissiveIntensity = night * 0.8
    warm.emissiveIntensity = 0.3 + night * 0.85
  })
  return library
}

interface Bucket {
  pos: number[]
  nor: number[]
  uv: number[]
  col: number[]
}

const FACES: Array<{ n: [number, number, number]; c: Array<[number, number, number]>; u: 0 | 1 | 2; v: 0 | 1 | 2 }> = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], u: 2, v: 1 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], u: 2, v: 1 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], u: 0, v: 2 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], u: 0, v: 2 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], u: 0, v: 1 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], u: 0, v: 1 },
]

const ROUND: Record<'cyl' | 'cone' | 'ball', THREE.BufferGeometry> = {
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14).toNonIndexed(),
  cone: new THREE.CylinderGeometry(0.22, 0.5, 1, 10).toNonIndexed(),
  ball: new THREE.SphereGeometry(0.5, 10, 7).toNonIndexed(),
}

const tint = new THREE.Color()

export class Builder {
  private buckets = new Map<Mat, Bucket>()
  private row: number

  /** `row` moves the lit-room pattern on, so no two storeys match. */
  constructor(row = 0) {
    this.row = row
  }

  private bucket(mat: Mat): Bucket {
    let b = this.buckets.get(mat)
    if (!b) {
      b = { pos: [], nor: [], uv: [], col: [] }
      this.buckets.set(mat, b)
    }
    return b
  }

  /** A box in metres. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Mat, color?: string): this {
    const b = this.bucket(mat)
    const lo = [x0, y0, z0]
    const size = [x1 - x0, y1 - y0, z1 - z0]
    const tile = TILE[mat] ?? 1
    const shift = mat === 'glassTint' ? this.row * 0.25 : 0
    if (mat === 'paint') tint.set(color ?? '#cccccc')
    for (const f of FACES) {
      const p = f.c.map((c) => [lo[0] + c[0] * size[0], lo[1] + c[1] * size[1], lo[2] + c[2] * size[2]])
      for (const k of [0, 1, 2, 0, 2, 3]) {
        b.pos.push(p[k][0], p[k][1], p[k][2])
        b.nor.push(f.n[0], f.n[1], f.n[2])
        b.uv.push(p[k][f.u] / tile + shift * 3, p[k][f.v] / tile + shift)
        if (mat === 'paint') b.col.push(tint.r, tint.g, tint.b)
      }
    }
    return this
  }

  round(shape: 'cyl' | 'cone' | 'ball', x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: Mat, color?: string): this {
    const b = this.bucket(mat)
    const g = ROUND[shape]
    const tile = TILE[mat] ?? 1
    const pos = g.getAttribute('position')
    const nor = g.getAttribute('normal')
    if (mat === 'paint') tint.set(color ?? '#cccccc')
    for (let i = 0; i < pos.count; i += 1) {
      const x = (x0 + x1) / 2 + pos.getX(i) * (x1 - x0)
      const y = (y0 + y1) / 2 + pos.getY(i) * (y1 - y0)
      const z = (z0 + z1) / 2 + pos.getZ(i) * (z1 - z0)
      b.pos.push(x, y, z)
      b.nor.push(nor.getX(i), nor.getY(i), nor.getZ(i))
      b.uv.push(x / tile, (y + z) / tile)
      if (mat === 'paint') b.col.push(tint.r, tint.g, tint.b)
    }
    return this
  }

  /** A level part: feet on plan, metres above the level's own floor. */
  part(p: Part): this {
    if (p.shape) return this.round(p.shape, wx(p.x0), wx(p.x1), p.y0, p.y1, wz(p.z0), wz(p.z1), p.mat, p.color)
    return this.box(wx(p.x0), wx(p.x1), p.y0, p.y1, wz(p.z0), wz(p.z1), p.mat, p.color)
  }

  /** A loose triangle strip pair: four corners, counter-clockwise from above. */
  quad(a: number[], b: number[], c: number[], d: number[], mat: Mat, color?: string): this {
    const k = this.bucket(mat)
    const n = new THREE.Vector3()
      .subVectors(new THREE.Vector3(...(b as [number, number, number])), new THREE.Vector3(...(a as [number, number, number])))
      .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...(d as [number, number, number])), new THREE.Vector3(...(a as [number, number, number]))))
      .normalize()
    const tile = TILE[mat] ?? 1
    if (mat === 'paint') tint.set(color ?? '#cccccc')
    for (const p of [a, b, c, a, c, d]) {
      k.pos.push(p[0], p[1], p[2])
      k.nor.push(n.x, n.y, n.z)
      k.uv.push(p[0] / tile, p[2] / tile)
      if (mat === 'paint') k.col.push(tint.r, tint.g, tint.b)
    }
    return this
  }

  build(): Array<{ mat: Mat; geometry: THREE.BufferGeometry }> {
    return [...this.buckets].map(([mat, b]) => {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2))
      if (b.col.length > 0) geometry.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3))
      return { mat, geometry }
    })
  }
}
