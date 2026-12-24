import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { asset } from '../lib/assets'

/**
 * Trees: tapered trunks and boughs in photographed bark, with sprays of real
 * leaves on cards. The cards take their light as if they were one round crown,
 * so a tree shades like a tree and not like a heap of paper.
 * Sources: `public/assets/trees/CREDITS.md`.
 */

const rand = (seed: number) => {
  let v = seed
  return () => {
    v = (v * 16807) % 2147483647
    return (v - 1) / 2147483646
  }
}

const texture = (file: string, tile = false): THREE.Texture => {
  const t = new THREE.TextureLoader().load(asset(`/assets/trees/${file}`))
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  if (tile) t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

type Leaf = 'leaves' | 'frond' | 'needles'
interface Library {
  leaf: Record<Leaf, THREE.MeshStandardMaterial>
  bark: THREE.MeshStandardMaterial
  palmBark: THREE.MeshStandardMaterial
}
let made: Library | null = null
export function treeMaterials(): Library {
  if (made) return made
  const leaf = (file: string, color: string, alphaTest: number) => {
    const m = new THREE.MeshPhysicalMaterial({ map: texture(file), color, alphaTest, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.8, specularIntensity: 0 })
    m.onBeforeCompile = (shader) => {
      // Both faces keep the crown's own normal; the back is not turned round.
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;')
    }
    return m
  }
  made = {
    leaf: { leaves: leaf('leaves.webp', '#f0cfb4', 0.42), frond: leaf('frond.webp', '#e4dfa4', 0.35), needles: leaf('needles.webp', '#dfe2b8', 0.42) },
    bark: new THREE.MeshStandardMaterial({ map: texture('bark.jpg', true), color: '#d8cbbb', roughness: 0.95 }),
    palmBark: new THREE.MeshStandardMaterial({ map: texture('palm-bark.jpg', true), color: '#cdb99c', roughness: 0.95 }),
  }
  return made
}

type V3 = [number, number, number]

/** A bent, tapering limb through the given points. */
function limb(points: V3[], r0: number, r1: number, sides = 7): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  const rings = Math.max(3, points.length * 2)
  const g = new THREE.TubeGeometry(curve, rings, 1, sides, false)
  const pos = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  const c = new THREE.Vector3()
  const length = curve.getLength()
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings
    curve.getPointAt(t, c)
    const r = r0 + (r1 - r0) * t ** 0.8
    for (let k = 0; k <= sides; k += 1) {
      const n = i * (sides + 1) + k
      pos.setXYZ(n, c.x + (pos.getX(n) - c.x) * r, c.y + (pos.getY(n) - c.y) * r, c.z + (pos.getZ(n) - c.z) * r)
      uv.setXY(n, (k / sides) * Math.max(1, Math.round(r0 * 5)), t * length * 0.8)
    }
  }
  return g
}

/** Leaf cards round a set of clumps; each clump is lit as a ball. */
class Cards {
  private pos: number[] = []
  private nor: number[] = []
  private uv: number[] = []
  private r: () => number
  constructor(seed: number) {
    this.r = rand(seed)
  }

  /** `flat` squashes the clump, `lie` lays its cards towards level. */
  clump(at: V3, radius: number, n: number, size: number, heart: V3, flat = 0.8, lie = 0): void {
    const { r } = this
    const up = new THREE.Vector3()
    const side = new THREE.Vector3()
    const face = new THREE.Vector3()
    const p = new THREE.Vector3()
    const light = new THREE.Vector3()
    for (let i = 0; i < n; i += 1) {
      const a = r() * Math.PI * 2
      const h = r() * 2 - 1
      const s = Math.sqrt(1 - h * h)
      const d = radius * (0.45 + 0.55 * Math.sqrt(r()))
      const out = new THREE.Vector3(Math.cos(a) * s, h, Math.sin(a) * s)
      p.set(at[0] + out.x * d, at[1] + out.y * d * flat, at[2] + out.z * d)
      up.copy(out).addScaledVector(new THREE.Vector3(r() - 0.5, r() * 0.9 - 0.25, r() - 0.5), 1.1).normalize()
      if (lie) up.y *= 1 - lie
      up.normalize()
      face.set(r() - 0.5, (r() - 0.5) * (1 - lie) + lie * 2.4, r() - 0.5)
      side.crossVectors(up, face).normalize()
      const w = size * (0.75 + r() * 0.5)
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const x = p.x + side.x * (u - 0.5) * w + up.x * (v - 0.45) * w
        const y = p.y + side.y * (u - 0.5) * w + up.y * (v - 0.45) * w
        const z = p.z + side.z * (u - 0.5) * w + up.z * (v - 0.45) * w
        light.set(x - heart[0], (y - heart[1]) * 1.25 + radius * 0.35, z - heart[2]).normalize()
        this.pos.push(x, y, z)
        this.nor.push(light.x, light.y, light.z)
        this.uv.push(u, v)
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    return g
  }
}

export interface TreeShape {
  wood: THREE.BufferGeometry
  leaves: THREE.BufferGeometry
}

/** A shade tree about 5.6 m tall. `fine` is for the ones beside the road. */
export function shadeTree(seed: number, fine: boolean): TreeShape {
  const r = rand(seed)
  const lean = (r() - 0.5) * 0.4
  const fork: V3 = [lean, 2.1, (r() - 0.5) * 0.3]
  const wood = [limb([[0, -0.1, 0], [lean * 0.2, 0.9, 0.04], fork], 0.17, 0.115)]
  const cards = new Cards(seed + 5)
  const heart: V3 = [lean, 3.5, 0]
  const n = 7
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + r() * 0.7
    const top = i === n - 1
    const reach = top ? 0.2 : 1.05 + r() * 0.6
    const tip: V3 = [fork[0] + Math.cos(a) * reach, top ? 4.7 : 3.1 + r() * 1.15, fork[2] + Math.sin(a) * reach]
    if (fine || i % 2 === 0) wood.push(limb([fork, [fork[0] + Math.cos(a) * reach * 0.42, (fork[1] + tip[1]) / 2 + 0.1, fork[2] + Math.sin(a) * reach * 0.42], tip], 0.085, 0.02, 5))
    cards.clump(tip, 0.95 + r() * 0.3, fine ? 34 : 9, fine ? 0.92 : 1.75, heart, 0.78)
  }
  cards.clump([lean, 3.7, 0], 1.15, fine ? 34 : 8, fine ? 0.95 : 1.8, heart, 0.85)
  return { wood: mergeGeometries(wood.map((g) => g.toNonIndexed())), leaves: cards.build() }
}

/** A date palm with its crown at 7.4 m: feathered fronds that arch and hang. */
export function datePalm(): TreeShape {
  const r = rand(77)
  const top = 7.4
  const wood = [limb([[0, -0.1, 0], [0.05, 2.4, 0.02], [-0.03, 5, 0.03], [0, top, 0]], 0.27, 0.19, 10)]
  // The knob of cut frond bases under the crown
  for (let i = 0; i < 22; i += 1) {
    const a = i * 2.4
    const y = top - 1.1 + i * 0.05
    wood.push(limb([[Math.cos(a) * 0.14, y, Math.sin(a) * 0.14], [Math.cos(a) * 0.29, y + 0.16, Math.sin(a) * 0.29], [Math.cos(a) * 0.37, y + 0.36, Math.sin(a) * 0.37]], 0.06, 0.025, 4))
  }
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const n = 46
  for (let i = 0; i < n; i += 1) {
    const a = i * 2.39996
    const age = i / n
    const rise = 1.25 - age * 1.75 + (r() - 0.5) * 0.2
    const len = 2.7 + r() * 0.6
    const c = Math.cos(a)
    const s = Math.sin(a)
    const steps = 7
    const spine: V3[] = []
    let ang = rise
    let out = 0.1
    let y = top + 0.12 - age * 0.35
    for (let k = 0; k <= steps; k += 1) {
      spine.push([out, y, 0])
      out += (Math.cos(ang) * len) / steps
      y += (Math.sin(ang) * len) / steps
      ang -= 0.2 + age * 0.05
    }
    const put = (k: number, side: number) => {
      const [o, h] = spine[k]
      const t = k / steps
      const w = 0.62
      // Leaflets fold up from the rib, and droop towards the tip
      const fold = 0.2 - t * 0.34
      pos.push(c * o - s * side * w, h + Math.abs(side) * w * fold, s * o + c * side * w)
      const v = new THREE.Vector3(c * o * 0.5 - s * side * 0.5, 0.9 + (h - top) * 0.35, s * o * 0.5 + c * side * 0.5).normalize()
      nor.push(v.x, v.y, v.z)
      uv.push(0.5 + side * 0.5, t)
    }
    for (let k = 0; k < steps; k += 1) for (const side of [-1, 1]) for (const [e, f] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) put(k + e, side * f)
  }
  const leaves = new THREE.BufferGeometry()
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return { wood: mergeGeometries(wood.map((g) => g.toNonIndexed())), leaves }
}

/**
 * The big cloud-pruned pine in the middle slot of the facade, as in the front
 * render: a leaning trunk, and flat pads of needles on bare boughs. Metres,
 * standing at the origin.
 */
export function cloudPine(): TreeShape {
  const pads: Array<[V3, number]> = [
    [[0.1, 5.6, 0], 1.0],
    [[-0.9, 4.7, 0.25], 0.95],
    [[1.05, 4.55, 0.1], 1.0],
    [[0.1, 4.25, 0.45], 0.9],
    [[-1.75, 3.45, 0.1], 1.05],
    [[1.9, 3.3, 0.2], 1.1],
    [[0.65, 3.2, 0.55], 0.85],
    [[-0.75, 2.85, 0.5], 0.85],
    [[-2.5, 2.1, 0.15], 0.95],
    [[2.65, 1.95, 0.1], 0.95],
    [[1.35, 1.95, 0.55], 0.75],
  ]
  const spine: V3[] = [[0.15, -0.1, 0], [-0.2, 0.9, 0.05], [0.25, 1.9, -0.05], [-0.12, 3, 0], [0.12, 4.1, 0], [0.1, 5.4, 0]]
  const wood = [limb(spine, 0.27, 0.07, 9)]
  const cards = new Cards(41)
  for (const [p, r] of pads) {
    const from = spine.reduce((best, q) => (q[1] < p[1] - 0.35 && q[1] > best[1] ? q : best), spine[1])
    wood.push(limb([from, [(from[0] + p[0]) / 2, (from[1] + p[1]) / 2 - 0.12, (from[2] + p[2]) / 2], [p[0], p[1] - 0.16, p[2]]], 0.1, 0.035, 6))
    cards.clump(p, r * 0.92, 62, 0.62, [p[0], p[1] - 0.35, p[2]], 0.34, 0.45)
  }
  return { wood: mergeGeometries(wood.map((g) => g.toNonIndexed())), leaves: cards.build() }
}
