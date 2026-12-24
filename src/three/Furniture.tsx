import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { asset } from '../lib/assets'
import { levelParts, type Item, type ItemName } from '../lib/levelParts'
import { play } from '../lib/playSim'
import { wx, wz } from '../lib/towerLayout'

/**
 * Real furniture: photo-scanned pieces and photo-textured fabric and wood from
 * Poly Haven (CC0), in one file loaded the first time a furnished floor is
 * entered. Sources: `public/assets/interiors/CREDITS.md`.
 */

interface Piece {
  layers: Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }>
  w: number
  d: number
}
let pieces: Map<ItemName, Piece> | null = null
const jobs = new Map<string, Promise<void>>()
const FILES = ['decor.glb', 'rooms.glb']

function load(file: string): Promise<void> {
  const going = jobs.get(file)
  if (going) return going
  const job = new GLTFLoader().loadAsync(asset(`/assets/interiors/${file}`)).then(({ scene }) => {
    scene.updateMatrixWorld(true)
    const out = new Map<ItemName, Piece>(pieces ?? [])
    for (const node of [...scene.children]) {
      const by = new Map<THREE.Material, THREE.BufferGeometry[]>()
      node.traverse((o) => {
        const mesh = o as THREE.Mesh
        if (!mesh.isMesh) return
        const material = mesh.material as THREE.MeshStandardMaterial
        material.envMapIntensity = 0.9
        by.set(material, [...(by.get(material) ?? []), mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)])
      })
      const size = new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3())
      out.set(node.name as ItemName, {
        layers: [...by].map(([material, list]) => ({ material, geometry: list.length > 1 ? mergeGeometries(list)! : list[0] })),
        w: size.x,
        d: size.z,
      })
    }
    pieces = out
  })
  jobs.set(file, job)
  job.catch(() => jobs.delete(file))
  return job
}

/** The scanned security camera, for the CCTV views. */
export function usePieces(want = true): Map<ItemName, Piece> | null {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!want) return undefined
    let live = true
    for (const file of FILES) {
      load(file).then(
        () => live && refresh((n) => n + 1),
        (error: unknown) => console.warn(`${file} did not load`, error),
      )
    }
    return () => {
      live = false
    }
  }, [want])
  return pieces
}

export const softShadow = (() => {
  let made: THREE.MeshBasicMaterial | null = null
  return () => {
    if (made) return made
    const el = document.createElement('canvas')
    el.width = el.height = 64
    const ctx = el.getContext('2d')!
    const d = ctx.createImageData(64, 64)
    for (let y = 0; y < 64; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const f = (v: number) => Math.min(1, Math.max(0, (1 - Math.abs(v / 31.5 - 1)) / 0.45))
        const k = f(x) * f(y)
        d.data[(y * 64 + x) * 4 + 3] = k * k * (3 - 2 * k) * 135
      }
    }
    ctx.putImageData(d, 0, 0)
    made = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(el), transparent: true, depthWrite: false, color: '#000000' })
    return made
  }
})()
const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
const FLOATING: ItemName[] = ['pendant', 'curtain', 'rug', 'camera', 'chandelier', 'vase', 'vaseTall', 'brassVase', 'bust', 'horse', 'dummyA', 'dummyB', 'dummyC', 'dummyD']

function Batch({ geometry, material, items, shadow }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: Item[]; shadow?: Piece }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    items.forEach((it, i) => {
      const s = shadow ? new THREE.Vector3(shadow.w * it.sx * 1.35, 1, shadow.d * it.sz * 1.35) : new THREE.Vector3(it.sx, it.sy, it.sz)
      ref.current?.setMatrixAt(i, m.compose(new THREE.Vector3(wx(it.fx), shadow ? 0.034 : it.y, wz(it.fz)), q.setFromAxisAngle(up, it.yaw), s))
    })
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true
      ref.current.computeBoundingSphere()
    }
  }, [items, shadow])
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} renderOrder={shadow ? 1 : 0} receiveShadow={!shadow} raycast={() => null} />
}

const NEAR = 24

/** Behind the glass on the boulevard. */
const FRONT_Z = 200

/**
 * The furniture of one level; when somebody is on it, only what is near them,
 * and from outside (`front`) only what shows through the shop windows.
 */
export function Furniture({ index, following, front = false }: { index: number; following: boolean; front?: boolean }) {
  const { items } = levelParts(index)
  const [settled, setSettled] = useState(!front)
  useEffect(() => {
    // Let the building itself appear first.
    const id = window.setTimeout(() => setSettled(true), 700)
    return () => window.clearTimeout(id)
  }, [])
  const ready = usePieces(settled && items.length > 0)
  const [spot, setSpot] = useState('')
  const clock = useRef(1)
  useFrame((_, dt) => {
    clock.current += dt
    if (!following || clock.current < 0.4) return
    clock.current = 0
    const p = play.place()
    const next = `${Math.round(p.x / 5) * 5},${Math.round(p.z / 5) * 5}`
    if (next !== spot) setSpot(next)
  })
  const groups = useMemo(() => {
    const [x, z] = spot ? spot.split(',').map(Number) : [0, 0]
    const by = new Map<ItemName, Item[]>()
    for (const it of items) {
      if (front && it.fz < FRONT_Z) continue
      if (following && (!spot || Math.hypot(wx(it.fx) - x, wz(it.fz) - z) > NEAR)) continue
      by.set(it.name, [...(by.get(it.name) ?? []), it])
    }
    return [...by]
  }, [items, following, front, spot])
  if (!ready) return null
  return (
    <group>
      {groups.map(([name, list]) => {
        const piece = ready.get(name)
        if (!piece) return null
        return (
          <group key={`${name}-${list.length}`}>
            {piece.layers.map((layer, i) => (
              <Batch key={i} geometry={layer.geometry} material={layer.material} items={list} />
            ))}
            {!FLOATING.includes(name) && <Batch geometry={flat} material={softShadow()} items={list} shadow={piece} />}
          </group>
        )
      })}
    </group>
  )
}
