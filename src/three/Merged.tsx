import * as THREE from 'three'
import type { Mat } from '../lib/levelParts'
import { materials } from './kit'

export type MergedGeometry = Array<{ mat: Mat; geometry: THREE.BufferGeometry }>

const NO_SHADOW: Mat[] = ['glass', 'glassFront', 'glow', 'glassLit']

/** Facade glass seen from inside the room: nothing between the eye and the view. */
const FROM_INSIDE = new THREE.MeshStandardMaterial({ color: '#dfeaee', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.05, depthWrite: false, envMapIntensity: 0.4 })

const glassy = (opacity: number, color: string) => new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, roughness: 1 })
/** Walls and floors turned to glass, for the network views. */
const GHOST = { faint: glassy(0.075, '#8fa9ba'), dim: glassy(0.022, '#8fa9ba'), strong: glassy(0.7, '#a9bac6') }
export type GhostLook = keyof typeof GHOST

export function Ghost({ items, look }: { items: MergedGeometry; look: GhostLook }) {
  return (
    <>
      {items.filter(({ mat }) => mat !== 'glow' && mat !== 'paint').map(({ mat, geometry }) => (
        <mesh key={mat} geometry={geometry} material={GHOST[look]} renderOrder={look === 'strong' ? 2 : 1} raycast={() => null} />
      ))}
    </>
  )
}

/**
 * Draws what a `Builder` produced: one mesh per material. `clear` turns the
 * tinted facade glass see-through for somebody standing behind it.
 */
export function Merged({ items, shadows = true, clear = false }: { items: MergedGeometry; shadows?: boolean; clear?: boolean }) {
  const lib = materials()
  return (
    <>
      {items.map(({ mat, geometry }) => (
        <mesh
          key={mat}
          geometry={geometry}
          material={clear && (mat === 'glassTint' || mat === 'glassLit' || mat === 'glassFront' || mat === 'glass') ? FROM_INSIDE : lib[mat]}
          castShadow={shadows && !NO_SHADOW.includes(mat)}
          receiveShadow={mat !== 'glow'}
          renderOrder={mat === 'glass' ? 2 : mat === 'glassFront' ? 4 : 0}
          raycast={() => null}
        />
      ))}
    </>
  )
}
