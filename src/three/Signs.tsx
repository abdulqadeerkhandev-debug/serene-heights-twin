import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { INITIAL_UNITS } from '../data/project'
import { asset } from '../lib/assets'
import { shopName } from '../lib/shopNames'
import { FRONT_FACE, FT, FRONT_VOID, STACK, STREET_INDEX, hasFrontVoid, layoutBays, wx, wz } from '../lib/towerLayout'

/**
 * Lettering on the building: the developer's emblem and name on the stone band
 * over the entrance, as in the "Arrival & signage" render, and the shop names.
 */

const CREAM = '#fdf6d8'

/** Parts of `logo-white.png`, in its own pixels. */
const EMBLEM = { x: 652, y: 94, w: 608, h: 824 }
const WORDS = [
  { x: 140, y: 1092, w: 1644, h: 304 },
  { x: 92, y: 1438, w: 1758, h: 306 },
]

function texture(el: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

function sheet(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')
  if (ctx) draw(ctx)
  return texture(el)
}

const NAME_W = 2048
const NAME_H = 200

export function FacadeLogo({ raise }: { raise: number }) {
  const art = useMemo(() => {
    const blank = () => sheet(8, 8, () => undefined)
    return {
      face: new THREE.MeshBasicMaterial({ map: blank(), transparent: true, toneMapped: false, alphaTest: 0.35 }),
      name: new THREE.MeshBasicMaterial({ map: blank(), transparent: true, toneMapped: false, alphaTest: 0.35, color: CREAM }),
      shade: new THREE.MeshBasicMaterial({ map: blank(), transparent: true, alphaTest: 0.35, color: '#0b0c0e' }),
      rim: new THREE.MeshStandardMaterial({ color: '#0d0e10', roughness: 0.6 }),
    }
  }, [])
  useEffect(() => {
    let live = true
    const image = new Image()
    image.onload = () => {
      if (!live) return
      // Emblem: cream oval, with the mountain left dark as the artwork cuts it
      art.face.map = sheet(608, 824, (ctx) => {
        ctx.drawImage(image, EMBLEM.x, EMBLEM.y, EMBLEM.w, EMBLEM.h, 0, 0, 608, 824)
        ctx.globalCompositeOperation = 'source-in'
        ctx.fillStyle = CREAM
        ctx.fillRect(0, 0, 608, 824)
      })
      // Name on one line; drawn a few times over for the render's bolder stroke
      const words = sheet(NAME_W, NAME_H, (ctx) => {
        const k = 160 / WORDS[0].h
        const gap = 70
        const total = (WORDS[0].w + WORDS[1].w) * k + gap
        let x = (NAME_W - total) / 2
        for (const w of WORDS) {
          for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, -2], [2, -2], [-2, 2]]) {
            ctx.drawImage(image, w.x, w.y, w.w, w.h, x + dx, 20 + dy, w.w * k, w.h * k)
          }
          x += w.w * k + gap
        }
      })
      art.name.map = words
      art.shade.map = words
      for (const m of [art.face, art.name, art.shade]) m.needsUpdate = true
    }
    image.src = asset('/assets/brand/logo-white.png')
    return () => {
      live = false
    }
  }, [art])

  const rim = useMemo(() => {
    const [w, h, r] = [3.5, 4.75, 1.72]
    const s = new THREE.Shape()
    s.moveTo(-w / 2, -h / 2 + r)
    s.lineTo(-w / 2, h / 2 - r)
    s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI, Math.PI / 2, true)
    s.absarc(w / 2 - r, h / 2 - r, r, Math.PI / 2, 0, true)
    s.lineTo(w / 2, -h / 2 + r)
    s.absarc(w / 2 - r, -h / 2 + r, r, 0, -Math.PI / 2, true)
    s.absarc(-w / 2 + r, -h / 2 + r, r, -Math.PI / 2, -Math.PI, true)
    return new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: false, curveSegments: 24 })
  }, [])

  const base = STACK[3].y + raise
  const wall = FRONT_FACE + 0.96 * FT + 0.02
  const nameW = 16.4
  const nameH = (nameW * NAME_H) / NAME_W
  return (
    <group position={[0, base, wall]}>
      <mesh geometry={rim} material={art.rim} position={[-10.4, 4.5, 0]} raycast={() => null} />
      <mesh material={art.face} position={[-10.4, 4.5, 0.43]} raycast={() => null}>
        <planeGeometry args={[3.35, 4.54]} />
      </mesh>
      {/* Built-up letters: dark returns stepping back from a lit face */}
      {[0.05, 0.12, 0.19, 0.26].map((z) => (
        <mesh key={z} material={art.shade} position={[0.6 - (0.32 - z) * 0.12, 2.5 - (0.32 - z) * 0.3, z]} raycast={() => null}>
          <planeGeometry args={[nameW, nameH]} />
        </mesh>
      ))}
      <mesh material={art.name} position={[0.6, 2.5, 0.32]} raycast={() => null}>
        <planeGeometry args={[nameW, nameH]} />
      </mesh>
    </group>
  )
}

interface Board {
  key: string
  name: string
  at: [number, number, number]
  turn: number
  w: number
}

const BOARDS: Record<number, Board[]> = {}

/** Names over the hall fronts of a level, and on the two boulevard corners. */
function boardsOf(index: number): Board[] {
  if (BOARDS[index]) return BOARDS[index]
  const out: Board[] = []
  layoutBays(STACK[index].floor, INITIAL_UNITS).forEach((bay, i) => {
    const r = bay.rect
    if (r.x1 - r.x0 > 50) return
    const name = shopName(bay, i)
    const front = hasFrontVoid(index) && r.z1 > FRONT_VOID.z0 ? FRONT_VOID.z0 : r.z1
    const x = wx(bay.side === -1 ? r.x1 + 0.6 : r.x0 - 0.6)
    out.push({ key: bay.unit.id, name, at: [x, 2.87, wz((r.z0 + front) / 2)], turn: (-bay.side * Math.PI) / 2, w: 3.1 })
    if (r.z1 > 250 && index <= STREET_INDEX + 1 && index >= STREET_INDEX) {
      out.push({ key: `${bay.unit.id}-front`, name, at: [wx((r.x0 + r.x1) / 2), 2.55, FRONT_FACE - 0.05], turn: 0, w: 3.6 })
    }
  })
  BOARDS[index] = out
  return out
}

const nameMaterials = new Map<string, THREE.MeshBasicMaterial>()
function nameMaterial(name: string): THREE.MeshBasicMaterial {
  const hit = nameMaterials.get(name)
  if (hit) return hit
  const map = sheet(768, 128, (ctx) => {
    ctx.font = '700 84px "Gill Sans", "Trebuchet MS", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(name, 384, 68, 740)
  })
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false })
  nameMaterials.set(name, material)
  return material
}

const boardShape = new THREE.PlaneGeometry(1, 1 / 6)

export function ShopSigns({ index }: { index: number }) {
  return (
    <>
      {boardsOf(index).map((b) => (
        <mesh key={b.key} geometry={boardShape} material={nameMaterial(b.name)} position={b.at} rotation={[0, b.turn, 0]} scale={b.w} raycast={() => null} />
      ))}
    </>
  )
}
