import { createContext, useContext, useEffect, useMemo } from 'react'
import type { ThreeElements } from '@react-three/fiber'
import { Edges, Html } from '@react-three/drei'
import * as THREE from 'three'
import { FLOORS, STATUS_META, ZONES, type Floor, type FloorStatus, type Unit, type ZoneId } from '../data/project'
import { useProjectStore } from '../store/useProjectStore'
import {
  bronzeFinish,
  louvreScreen,
  retailGlazing,
  signageBand,
  slotBayTiled,
  stoneCladding,
} from './facade'

/**
 * Tower geometry.
 *
 * The structural hall on every supplied drawing is 94′ × 256′, and each
 * residence module is 43′ wide with an 8′ passage down the middle
 * (43 + 8 + 43 = 94). The model therefore builds a 94′ × 256′ slab and lays the
 * transcribed unit bays onto it at true scale, rather than faking a generic box.
 *
 * The envelope follows the developer's launch film rather than a generic glass
 * box: a double-height bronze-framed retail base, pale limestone piers with
 * tall window slots above it, a planted sky-garden band where the retail stack
 * hands over to parking, bronze louvres screening the decks, and a deep
 * charcoal crown that oversails the roof.
 *
 * Two things keep the lit windows from breaking up when you zoom or orbit:
 * every glass plane sits a clear 40–60 mm proud of the wall behind it (never
 * coplanar, which is what produced the flickering "light bulb" patches), and
 * the glow comes from a low-intensity `emissiveMap` on a tall-slot texture
 * instead of bright emissive rectangles.
 *
 * Every level exposes an X-ray state: the envelope fades out and the unit
 * plates inside become the readable object, which is what "show me the shops
 * left on each floor" needs.
 */

const FT = 0.3048
/**
 * The sanctioned hall is 94′ deep and 256′ along the boulevard, so the long
 * frontage faces Main Boulevard. Units sit in two 43′ banks either side of the
 * 8′ central passage (43 + 8 + 43 = 94), stacked along the 256′ frontage.
 */
export const TOWER_WIDTH = 256 * FT // 78.03 m along the boulevard
export const TOWER_DEPTH = 94 * FT // 28.65 m into the plot
const HALF_W = TOWER_WIDTH / 2
const HALF_D = TOWER_DEPTH / 2
const PASSAGE_W = 8 * FT
const BANK_DEPTH = (TOWER_DEPTH - PASSAGE_W) / 2
/** Boulevard face of the envelope: the plane every front elevation detail sits on. */
const FRONT_FACE = HALF_D
/** The opening in the west wall at each parking deck, onto the ramp landing. */
const RAMP_DOOR = { z0: 5.6, z1: 10.6 }

export interface StackItem {
  floor: Floor
  index: number
  y: number
  centerY: number
  h: number
}

export const STACK: StackItem[] = (() => {
  let cursor = 0
  return FLOORS.map((floor, index) => {
    const item: StackItem = {
      floor,
      index,
      y: cursor,
      centerY: cursor + floor.height / 2,
      h: floor.height,
    }
    cursor += floor.height
    return item
  })
})()

export const BUILDING_HEIGHT = STACK[STACK.length - 1].y + STACK[STACK.length - 1].h
export const ROOF_SLAB_EXTRA = 3.9

export function stackItemFor(floorId: string | null): StackItem | undefined {
  if (!floorId) return undefined
  return STACK.find((item) => item.floor.id === floorId)
}

/** Centre of a level in world space, used by the right-rail focus and the label. */
export function levelCenterY(floorId: string | null): number | null {
  const item = stackItemFor(floorId)
  return item ? item.centerY : null
}

/* ------------------------------------------------------------------ */
/* Materials that respect the floor "ghost" and X-ray fade              */
/* ------------------------------------------------------------------ */

interface FadeValue {
  /** Multiplier applied to every material's opacity. */
  fade: number
  /** Envelope visibility: 1 = solid, 0 = fully x-rayed. */
  shell: number
}

const FadeContext = createContext<FadeValue>({ fade: 1, shell: 1 })

function Std({
  opacity = 1,
  transparent,
  depthWrite,
  shell = false,
  color,
  emissiveIntensity,
  ...props
}: ThreeElements['meshStandardMaterial'] & { shell?: boolean }) {
  const { fade, shell: shellFactor } = useContext(FadeContext)
  const finalOpacity = opacity * fade * (shell ? shellFactor : 1)
  // Ghosting a whole level by dropping alpha on every mesh stacks hundreds of
  // translucent boxes on top of each other, which piles up into a milky grid of
  // bright rectangles that crawls as the camera orbits. Tinting an opaque
  // surface instead recedes the level without any transparency at all.
  if (fade < 0.9) {
    return (
      <meshStandardMaterial
        {...props}
        color={ghostTint(color, fade)}
        emissiveIntensity={0}
        transparent={false}
        opacity={1}
        depthWrite
      />
    )
  }
  return (
    <meshStandardMaterial
      {...props}
      color={color}
      emissiveIntensity={emissiveIntensity}
      transparent={transparent || finalOpacity < 1}
      opacity={finalOpacity}
      depthWrite={depthWrite ?? finalOpacity > 0.9}
    />
  )
}

function Basic({
  opacity = 1,
  transparent,
  depthWrite,
  shell = false,
  color,
  ...props
}: ThreeElements['meshBasicMaterial'] & { shell?: boolean }) {
  const { fade, shell: shellFactor } = useContext(FadeContext)
  const finalOpacity = opacity * fade * (shell ? shellFactor : 1)
  if (fade < 0.9) {
    return (
      <meshBasicMaterial
        {...props}
        color={ghostTint(color, fade)}
        transparent={false}
        opacity={1}
        depthWrite
      />
    )
  }
  return (
    <meshBasicMaterial
      {...props}
      color={color}
      transparent={transparent || finalOpacity < 1}
      opacity={finalOpacity}
      depthWrite={depthWrite ?? finalOpacity > 0.9}
    />
  )
}

/**
 * Blend a colour toward the stage's deep teal so a ghosted level reads as a
 * quiet silhouette. `fade` 1 = untouched, 0 = fully submerged in the backdrop.
 */
function ghostTint(color: ThreeElements['meshStandardMaterial']['color'], fade: number): string {
  const base = new THREE.Color('#0a1a23')
  const source = color === undefined ? new THREE.Color('#ffffff') : new THREE.Color(color as string)
  // Never fully vanish: a legible silhouette is more useful than a hole.
  const mix = 0.35 + 0.65 * Math.max(0, Math.min(1, fade))
  return source.lerp(base, 1 - mix).getStyle()
}

const PALETTE = {
  glass: '#1d3d50',
  glassBright: '#2f5c76',
  glassDark: '#0d1d28',
  stone: '#c2c1bb',
  stoneLight: '#cfcdc6',
  stoneDark: '#8d8a83',
  slab: '#b9b7b0',
  slabDark: '#39413f',
  core: '#242f34',
  bronze: '#a9834f',
  bronzeDark: '#5d482d',
  crown: '#1b2428',
  amber: '#ffd596',
  amberHot: '#ffe6bd',
  amberDeep: '#f1b46a',
  cool: '#8fc4de',
  foliage: '#4e7558',
  foliageLight: '#6a9270',
  foliageDark: '#2f4d3b',
  planter: '#5d6a63',
}

function WarmStrip({
  position,
  size,
  color = PALETTE.amber,
  opacity = 0.95,
  rotationY = 0,
}: {
  position: [number, number, number]
  size: [number, number, number]
  color?: string
  opacity?: number
  rotationY?: number
}) {
  return (
    <mesh position={position} rotation={[0, rotationY, 0]}>
      <boxGeometry args={size} />
      <Basic color={color} opacity={opacity} />
    </mesh>
  )
}

function Planter({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const blobs = [
    { pos: [-0.32, 0.56, 0.05] as [number, number, number], r: 0.4 },
    { pos: [0.25, 0.62, -0.08] as [number, number, number], r: 0.46 },
    { pos: [0.02, 0.86, 0.04] as [number, number, number], r: 0.36 },
  ]
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[1.15, 0.4, 1.05]} />
        <Std color={PALETTE.planter} roughness={0.82} />
      </mesh>
      {blobs.map((blob, index) => (
        <mesh key={index} position={blob.pos}>
          <icosahedronGeometry args={[blob.r, 1]} />
          <Std color={index === 1 ? PALETTE.foliageLight : PALETTE.foliage} roughness={0.92} />
        </mesh>
      ))}
    </group>
  )
}

function Tree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.09, 0.15, 1.8, 7]} />
        <Std color="#6b5640" roughness={0.95} />
      </mesh>
      <mesh position={[0, 2.05, 0]}>
        <icosahedronGeometry args={[0.72, 1]} />
        <Std color={PALETTE.foliage} roughness={0.95} />
      </mesh>
      <mesh position={[0.38, 1.72, 0.16]}>
        <icosahedronGeometry args={[0.48, 1]} />
        <Std color={PALETTE.foliageLight} roughness={0.95} />
      </mesh>
    </group>
  )
}

function Car({ x, z, color }: { x: number; z: number; color: string }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[1.75, 0.42, 3.6]} />
        <Std color={color} roughness={0.35} metalness={0.55} />
      </mesh>
      <mesh position={[0, 0.8, -0.1]}>
        <boxGeometry args={[1.45, 0.32, 1.9]} />
        <Std color="#16212a" roughness={0.2} metalness={0.6} />
      </mesh>
      {[-1, 1].map((side) =>
        [-1.15, 1.15].map((wheelZ) => (
          <mesh key={`${side}-${wheelZ}`} position={[side * 0.86, 0.28, wheelZ]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.27, 0.27, 0.18, 10]} />
            <Std color="#0b0f12" roughness={0.9} />
          </mesh>
        )),
      )}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Unit bays: true-scale layout of the drawings                         */
/* ------------------------------------------------------------------ */

export interface UnitBay {
  unit: Unit
  /** +1 = boulevard bank, -1 = rear bank. */
  side: 1 | -1
  /** Position and size in world metres. */
  x: number
  z: number
  width: number
  depth: number
  /** Fraction along the frontage, used for lighting variety. */
  t: number
}

/**
 * Lay the transcribed units onto the 94′ × 256′ plate. Units are split into the
 * boulevard and rear banks, sorted by the position their label occupies on the
 * sheet, then spread along the 256′ frontage in proportion to the width written
 * on the drawing (43′ modules on residence floors, 24′/36′ shop bays).
 */
export function layoutBays(floor: Floor, units: Record<string, Unit>): UnitBay[] {
  const list = floor.unitIds.map((id) => units[id]).filter(Boolean)
  if (list.length === 0) return []

  const banks: Record<'1' | '-1', Unit[]> = { '1': [], '-1': [] }
  for (const unit of list) {
    // Level 01 shops wrap the plot, so split by the label's vertical position;
    // every other level splits by the label's left/right half of the sheet.
    const key = floor.level === '01' ? ((unit.py ?? 50) > 50 ? '1' : '-1') : (unit.px ?? 50) > 50 ? '1' : '-1'
    banks[key].push(unit)
  }

  const bays: UnitBay[] = []
  for (const key of ['1', '-1'] as const) {
    const side = Number(key) as 1 | -1
    const bank = banks[key].slice().sort((a, b) => (b.px ?? 0) - (a.px ?? 0))
    const totalWidth = bank.reduce((sum, unit) => sum + bayWidthFt(unit), 0) || 1
    const scale = (TOWER_WIDTH / FT) / totalWidth
    let cursor = -HALF_W
    for (const unit of bank) {
      const width = bayWidthFt(unit) * scale * FT
      bays.push({
        unit,
        side,
        x: cursor + width / 2,
        z: side * (PASSAGE_W / 2 + BANK_DEPTH / 2),
        width: width - 0.12,
        depth: BANK_DEPTH - 0.12,
        t: (cursor + width / 2 + HALF_W) / TOWER_WIDTH,
      })
      cursor += width
    }
  }
  return bays
}

/** Frontage in feet from the drawing, falling back to area ÷ depth. */
function bayWidthFt(unit: Unit): number {
  const match = /^(\d+(?:\.\d+)?)/.exec((unit.dim ?? '').trim())
  if (match) {
    const value = Number(match[1])
    if (Number.isFinite(value) && value > 4) return value
  }
  return Math.max(18, unit.areaSqft / 30)
}

/** A unit is "lit" when the current reveal/spotlight asks for it. */
function useRevealState() {
  const reveal = useProjectStore((state) => state.reveal)
  const xray = useProjectStore((state) => state.xray)
  const selectedUnitId = useProjectStore((state) => state.selectedUnitId)
  return { reveal, xray, selectedUnitId }
}

function unitLit(
  bay: UnitBay,
  reveal: ReturnType<typeof useRevealState>['reveal'],
  xray: string,
  teamMode: boolean,
): boolean {
  if (!reveal || xray === 'off') return false
  if (!reveal.floorIds.includes(bay.unit.floorId)) return false
  if (reveal.availableOnly && bay.unit.status !== 'available') return false
  if (!teamMode && !bay.unit.publicVisible) return false
  return true
}

/* ------------------------------------------------------------------ */
/* Envelope pieces shared by the plates                                */
/* ------------------------------------------------------------------ */

const flutedTexture = () => stoneCladding('fluted')
const smoothStoneTexture = () => stoneCladding('smooth')
const glazingTexture = () => retailGlazing()
const bronzeTexture = () => bronzeFinish()
const signTexture = () => signageBand()
const louvreTexture = () => louvreScreen()

/** Outer face of a bay (world z), given the bay group sits at `bay.z`. */
function bayFace(bay: UnitBay): number {
  return bay.z + bay.side * (bay.depth / 2)
}

/**
 * Slab band: the pale stone edge visible on every level of the elevations.
 * `shell` marks it as envelope geometry so X-ray can fade it.
 */
function SlabBand({ h, proud = 0.55, dark = PALETTE.slab }: { h: number; proud?: number; dark?: string }) {
  return (
    <mesh position={[0, h - 0.14, 0]}>
      <boxGeometry args={[TOWER_WIDTH + proud, 0.28, TOWER_DEPTH + proud]} />
      <Std color={dark} roughness={0.72} metalness={0.1} shell />
    </mesh>
  )
}

/**
 * Bronze fin. Placed in plate space by the caller: the blade stands proud of
 * the wall it is fixed to, so it throws a real shadow instead of z-fighting
 * with the plane behind it. `z` is the wall face it sits on and `out` is how far
 * the blade projects towards the boulevard.
 */
function Fin({
  x,
  y,
  z,
  h,
  depth = 0.62,
  out = 0.42,
  side = 1,
}: {
  x: number
  y: number
  z: number
  h: number
  depth?: number
  out?: number
  side?: 1 | -1
}) {
  const texture = bronzeTexture()
  return (
    <mesh position={[x, y, z + side * (out - depth / 2)]}>
      <boxGeometry args={[0.16, Math.max(0.3, h - 0.5), depth]} />
      <Std map={texture} color="#ffffff" roughness={0.34} metalness={0.72} shell />
    </mesh>
  )
}

/**
 * Showroom and residence glazing: one textured plane per bay.
 *
 * The plane sits 0.1 m proud of the wall (never coplanar, which is what caused
 * the flickering patches) and carries the whole slot rhythm in its texture, so
 * a floor costs one draw instead of a hundred. The pattern is baked with the
 * stone piers between the slots, so it reads as a wall with openings rather
 * than glass stuck onto a box.
 */
function GlazingSlots({
  bay,
  h,
  variant,
  brightness = 0.42,
}: {
  bay: UnitBay
  h: number
  variant: number
  brightness?: number
}) {
  const slot = slotBayTiled(variant, Math.max(1, Math.round(bay.width / 11)))
  const face = bayFace(bay) - bay.z
  // How many slot groups of four across this bay. A 43′ module gets two.

  return (
    <mesh position={[0, h * 0.5, face + bay.side * 0.1]}>
      <planeGeometry args={[bay.width - 0.15, h * 0.94]} />
      <Std
        map={slot}
        color="#ffffff"
        roughness={0.62}
        metalness={0.1}
        envMapIntensity={0.4}
        emissiveMap={slot}
        emissive="#ffdcae"
        emissiveIntensity={brightness}
      />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */
/* Shop / showroom plates                                              */
/* ------------------------------------------------------------------ */

function ShopPlate({ item, bays }: { item: StackItem; bays: UnitBay[] }) {
  const { h, index } = item
  const { reveal, xray, selectedUnitId } = useRevealState()
  const teamMode = useProjectStore((state) => state.teamMode)
  const glass = glazingTexture()
  const sign = signTexture()
  const bronze = bronzeTexture()
  const stone = flutedTexture()
  const stoneSmooth = smoothStoneTexture()

  // Level 01 is the full-height glazed shopfront; the showroom levels above are
  // pale stone with tall slots, and L07 carries the planted sky-garden terrace.
  const glazed = index === 0
  const skyGarden = index === 6

  const litSet = useMemo(() => {
    const set = new Set<string>()
    if (!reveal) return set
    for (const bay of bays) {
      if (unitLit(bay, reveal, xray, teamMode)) set.add(bay.unit.id)
    }
    return set
  }, [bays, reveal, xray, teamMode])

  return (
    <group>
      {/* Slab */}
      <mesh position={[0, 0.11, 0]}>
        <boxGeometry args={[TOWER_WIDTH + 0.3, 0.22, TOWER_DEPTH + 0.3]} />
        <Std color={PALETTE.slabDark} roughness={0.7} metalness={0.2} shell />
      </mesh>

      {/* Structural end walls, in pale stone with a bronze corner blade */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * (HALF_W - 0.16), h / 2, 0]}>
            <boxGeometry args={[0.32, h - 0.22, TOWER_DEPTH]} />
            <Std map={stone} color="#ffffff" roughness={0.8} shell />
          </mesh>
          <mesh position={[side * (HALF_W - 0.02), h / 2, HALF_D - 0.02]}>
            <boxGeometry args={[0.34, h - 0.3, 0.34]} />
            <Std map={bronze} color="#ffffff" roughness={0.34} metalness={0.7} shell />
          </mesh>
        </group>
      ))}

      {bays.map((bay) => {
        const meta = STATUS_META[bay.unit.status]
        const face = bayFace(bay)
        const lit = litSet.has(bay.unit.id)
        const chosen = selectedUnitId === bay.unit.id
        return (
          <group key={bay.unit.id} position={[bay.x, 0, bay.z]}>
            {/* The unit volume. Ground frontage is glazed; the showroom levels
                are pale stone, so the slots read as openings in a solid wall. */}
            <mesh position={[0, h / 2, 0]}>
              <boxGeometry args={[bay.width, h - 0.55, bay.depth]} />
              {glazed && bay.side === 1 ? (
                <Std
                  map={glass}
                  color="#ffffff"
                  roughness={0.16}
                  metalness={0.5}
                  envMapIntensity={1.1}
                  emissiveMap={glass}
                  emissive="#ffd9a4"
                  emissiveIntensity={0.5}
                />
              ) : (
                <Std map={stone} color="#ffffff" roughness={0.76} metalness={0.08} />
              )}
            </mesh>

            {/* Ground-floor shopfront: a separate plane 40 mm proud of the box so
                it can never z-fight with the volume behind it. */}
            {glazed && bay.side === 1 && (
              <mesh position={[0, h * 0.46, face - bay.z + 0.04]}>
                <planeGeometry args={[bay.width - 0.34, h * 0.82]} />
                <Std
                  map={glass}
                  color="#ffffff"
                  roughness={0.1}
                  metalness={0.4}
                  envMapIntensity={1.2}
                  emissiveMap={glass}
                  emissive="#ffe0ae"
                  emissiveIntensity={lit ? 0.95 : 0.52}
                />
              </mesh>
            )}

            {/* Sign fascia above each ground-floor shopfront */}
            {glazed && bay.side === 1 && (
              <mesh position={[0, h - 0.62, face - bay.z + 0.06]}>
                <planeGeometry args={[bay.width - 0.26, 0.4]} />
                <Basic map={sign} color="#ffffff" opacity={0.92} />
              </mesh>
            )}

            {/* Showroom levels: the slot rhythm, with a bronze fin on each pier */}
            {!glazed && bay.side === 1 && (
              <>
                <GlazingSlots bay={bay} h={h} variant={(index + Math.round(bay.t * 7)) % 3} brightness={lit ? 0.8 : 0.42} />
                {[0, 1, 2, 3].map((slot) => (
                  <Fin
                    key={slot}
                    x={(slot / 3 - 0.5) * bay.width * 0.8}
                    y={h / 2}
                    z={bay.depth / 2}
                    h={h}
                    depth={0.5}
                    out={0.34}
                  />
                ))}
              </>
            )}

            {/* Party-line mullion, buried in the wall and proud of it */}
            <mesh position={[bay.width / 2, h / 2, 0]}>
              <boxGeometry args={[0.1, h - 0.6, bay.depth - 0.1]} />
              <Std map={bronze} color="#ffffff" roughness={0.5} metalness={0.55} shell />
            </mesh>

            {/* Per-unit status glow: the X-ray read-out */}
            {lit && (
              <mesh position={[0, h * 0.5, face - bay.z + 0.1]}>
                <planeGeometry args={[bay.width - 0.2, h * 0.8]} />
                <Basic color={bay.unit.status === 'available' ? '#5fd3a0' : meta.color} opacity={0.26} />
              </mesh>
            )}

            {chosen && <Edges threshold={20} color="#f4c676" lineWidth={2} />}
          </group>
        )
      })}

      {/* Boulevard canopy running the full frontage */}
      <mesh position={[0, h - 0.18, FRONT_FACE + 0.9]}>
        <boxGeometry args={[TOWER_WIDTH + 0.6, 0.16, 2.2]} />
        <Std map={bronze} color="#ffffff" roughness={0.4} metalness={0.6} shell />
      </mesh>
      <WarmStrip
        position={[0, h - 0.3, FRONT_FACE + 1.96]}
        size={[TOWER_WIDTH - 1.2, 0.06, 0.06]}
        color={PALETTE.amberDeep}
        opacity={index === 0 ? 0.95 : 0.7}
      />

      {/* Ledger LED lines above the showroom frontage: the warm wash the film
          shows under each slab band, drawn as one thin emissive strip per level
          rather than a full-height pattern that would tile into a grid. */}
      {index >= 1 && index <= 5 && (
        <mesh position={[0, h * 0.955, FRONT_FACE + 0.34]}>
          <boxGeometry args={[TOWER_WIDTH - 0.8, 0.05, 0.05]} />
          <Basic color={PALETTE.amberHot} opacity={0.72} />
        </mesh>
      )}

      {/* Planted ledge at L03, as on the film's double-height retail bays */}
      {index === 2 && (
        <group>
          <mesh position={[0, h - 0.06, FRONT_FACE + 0.85]}>
            <boxGeometry args={[TOWER_WIDTH + 0.3, 0.26, 1.8]} />
            <Std color={PALETTE.stoneLight} roughness={0.62} shell />
          </mesh>
          {[-32, -24, -16, -8, 0, 8, 16, 24, 32].map((x) => (
            <Planter key={x} position={[x, h + 0.08, FRONT_FACE + 0.95]} scale={0.78} />
          ))}
          <WarmStrip
            position={[0, h - 0.24, FRONT_FACE + 1.7]}
            size={[TOWER_WIDTH - 1.4, 0.05, 0.05]}
            color={PALETTE.amberDeep}
            opacity={0.55}
          />
        </group>
      )}

      {/* Sky garden: L07 oversails the parking below as a planted terrace band */}
      {skyGarden && (
        <group>
          <mesh position={[0, 0.26, FRONT_FACE + 1.55]}>
            <boxGeometry args={[TOWER_WIDTH + 2.4, 0.5, 3.4]} />
            <Std map={stoneSmooth} color="#ffffff" roughness={0.66} metalness={0.08} shell />
          </mesh>
          {/* Bronze edge of the overhang, lit from below */}
          <mesh position={[0, 0.0, FRONT_FACE + 3.2]}>
            <boxGeometry args={[TOWER_WIDTH + 2.4, 0.18, 0.22]} />
            <Std map={bronze} color="#ffffff" roughness={0.32} metalness={0.72} shell />
          </mesh>
          <WarmStrip
            position={[0, -0.1, FRONT_FACE + 1.7]}
            size={[TOWER_WIDTH + 1.6, 0.05, 0.05]}
            color={PALETTE.amberDeep}
            opacity={0.7}
          />
          {Array.from({ length: 11 }, (_, i) => -34 + i * 6.8).map((x) => (
            <Planter key={`sg-${x}`} position={[x, 0.6, FRONT_FACE + 1.7]} scale={0.92} />
          ))}
          {[-27, -13, 1, 15, 29].map((x) => (
            <Tree key={`sgt-${x}`} position={[x, 0.58, FRONT_FACE + 1.5]} scale={0.92} />
          ))}
          {/* Glass balustrade at the terrace edge */}
          <mesh position={[0, 1.24, FRONT_FACE + 3.18]}>
            <boxGeometry args={[TOWER_WIDTH + 2.2, 1.0, 0.05]} />
            <Std color={PALETTE.glassBright} roughness={0.08} metalness={0.7} transparent opacity={0.32} shell />
          </mesh>
        </group>
      )}

      <SlabBand h={h} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Parking decks                                                       */
/* ------------------------------------------------------------------ */

function ParkingDeck({ item }: { item: StackItem }) {
  const { h, index } = item
  const carColors = ['#2c3942', '#9aa3a8', '#17222b', '#4a4f56', '#c7c4bc', '#1f3347']
  // Parked in the back and middle rows; the front half of the deck (z ≈ 4–14)
  // stays clear as the drive aisle for the vehicle walkthrough.
  const carRows = [-HALF_D + 5.5, 0]
  const columnRows = [-HALF_D + 5.5, 0, HALF_D - 0.45]
  const columns = Array.from({ length: 9 }, (_, i) => -HALF_W + 4.4 + i * 8.6)
  const louvre = louvreTexture()
  const bronze = bronzeTexture()
  const reveal = useProjectStore((state) => state.reveal)
  const focused = Boolean(reveal && reveal.floorIds.includes(item.floor.id))

  return (
    <group>
      <mesh position={[0, 0.13, 0]}>
        <boxGeometry args={[TOWER_WIDTH + 0.4, 0.26, TOWER_DEPTH + 0.2]} />
        <Std color={PALETTE.slabDark} roughness={0.72} metalness={0.18} shell />
      </mesh>

      {/* Open-sided deck: columns only, so the cars stay visible */}
      {columns.map((x) =>
        columnRows.map((z) => (
          <mesh key={`${x}-${z}`} position={[x, h / 2, z]}>
            <boxGeometry args={[0.5, h, 0.5]} />
            <Std color="#8e9598" roughness={0.75} metalness={0.12} />
          </mesh>
        )),
      )}

      {/* End walls. The east end is a bronze louvre screen, as on the film's
          garage bands. The west end faces the ramp tower, so it is a plain
          screen with the bronze-framed opening the car drives through at every
          deck, rather than a louvre the car would have to pass through. */}
      {[-1, 1].map((side) =>
        side === 1 ? (
          <group key={side}>
            <mesh position={[side * (HALF_W - 0.18), h / 2, 0]}>
              <boxGeometry args={[0.36, h, TOWER_DEPTH]} />
              <Std color="#2b3336" roughness={0.82} />
            </mesh>
            <mesh position={[side * (HALF_W - 0.34), h / 2, 0]} rotation={[0, side * (Math.PI / 2), 0]}>
              <planeGeometry args={[TOWER_DEPTH - 0.6, h - 0.5]} />
              <Std map={louvre} color="#ffffff" roughness={0.7} metalness={0.25} emissiveMap={louvre} emissive="#ffc98a" emissiveIntensity={0.28} />
            </mesh>
          </group>
        ) : (
          <group key={side}>
            {/* South of the opening, the head over it, and north of it */}
            {[
              { from: -HALF_D, to: RAMP_DOOR.z0 },
              { from: RAMP_DOOR.z1, to: HALF_D },
            ].map((piece) => (
              <mesh key={piece.from} position={[-(HALF_W - 0.18), h / 2, (piece.from + piece.to) / 2]}>
                <boxGeometry args={[0.36, h, piece.to - piece.from]} />
                <Std color="#2b3336" roughness={0.82} />
              </mesh>
            ))}
            <mesh position={[-(HALF_W - 0.18), h - 0.55, (RAMP_DOOR.z0 + RAMP_DOOR.z1) / 2]}>
              <boxGeometry args={[0.36, 1.1, RAMP_DOOR.z1 - RAMP_DOOR.z0]} />
              <Std color="#2b3336" roughness={0.82} />
            </mesh>
            {/* The opening itself: recessed dark reveal with a bronze frame and
                a warm line at head height, so the way out reads from the deck */}
            <mesh position={[-(HALF_W - 0.02), 1.62, (RAMP_DOOR.z0 + RAMP_DOOR.z1) / 2]} rotation={[0, Math.PI / 2, 0]}>
              <planeGeometry args={[RAMP_DOOR.z1 - RAMP_DOOR.z0, Math.min(3.2, h - 1.2)]} />
              <Std color="#0d1a21" roughness={0.5} metalness={0.3} />
            </mesh>
            {[RAMP_DOOR.z0, RAMP_DOOR.z1].map((z) => (
              <mesh key={`jamb-${z}`} position={[-(HALF_W - 0.44), 1.62, z]}>
                <boxGeometry args={[0.16, 3.3, 0.16]} />
                <meshStandardMaterial color="#b8935c" roughness={0.34} metalness={0.72} />
              </mesh>
            ))}
            <mesh position={[-(HALF_W - 0.44), 3.28, (RAMP_DOOR.z0 + RAMP_DOOR.z1) / 2]}>
              <boxGeometry args={[0.16, 0.16, RAMP_DOOR.z1 - RAMP_DOOR.z0]} />
              <meshStandardMaterial color="#b8935c" roughness={0.34} metalness={0.72} />
            </mesh>
            <mesh position={[-(HALF_W - 0.3), 3.12, (RAMP_DOOR.z0 + RAMP_DOOR.z1) / 2]} rotation={[0, Math.PI / 2, 0]}>
              <planeGeometry args={[RAMP_DOOR.z1 - RAMP_DOOR.z0 - 0.3, 0.07]} />
              <Basic color={PALETTE.amberHot} opacity={0.85} />
            </mesh>
          </group>
        ),
      )}

      {/* Rear service wall, screened so the deck reads as enclosed from behind */}
      <mesh position={[0, h / 2, -HALF_D + 0.2]} rotation={[0, 0, 0]}>
        <planeGeometry args={[TOWER_WIDTH - 0.8, h - 0.4]} />
        <Std map={louvre} color="#ffffff" roughness={0.7} metalness={0.25} emissiveMap={louvre} emissive="#ffc98a" emissiveIntensity={0.22} />
      </mesh>

      {/* Service core at the east end */}
      <mesh position={[-HALF_W + 4.4, h / 2, 0]}>
        <boxGeometry args={[6.4, h - 0.3, 7.6]} />
        <Std color={PALETTE.core} roughness={0.55} metalness={0.25} />
      </mesh>

      {/* Parked cars */}
      {Array.from({ length: 12 }).map((_, i) => {
        const z = carRows[i % carRows.length]
        const x = -HALF_W + 13 + Math.floor(i / carRows.length) * 9.2
        return <Car key={i} x={x} z={z} color={carColors[(i + index) % carColors.length]} />
      })}

      {/* Deck guide strip and the bronze fascia closing the open edge */}
      <WarmStrip
        position={[0, h - 0.32, FRONT_FACE + 0.16]}
        size={[TOWER_WIDTH - 1.5, 0.06, 0.08]}
        color={PALETTE.amberDeep}
        opacity={focused ? 0.85 : 0.55}
      />
      <mesh position={[0, h - 0.5, FRONT_FACE + 0.22]}>
        <boxGeometry args={[TOWER_WIDTH + 0.5, 0.34, 0.2]} />
        <Std map={bronze} color="#ffffff" roughness={0.36} metalness={0.68} shell />
      </mesh>

      <SlabBand h={h} proud={0.6} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Residence floors: stone piers, tall glazing, planted terraces        */
/* ------------------------------------------------------------------ */

function ResidencePlate({ item, bays }: { item: StackItem; bays: UnitBay[] }) {
  const { h, index } = item
  const { reveal, xray } = useRevealState()
  const teamMode = useProjectStore((state) => state.teamMode)
  const fluted = flutedTexture()
  const stone = smoothStoneTexture()

  const litSet = useMemo(() => {
    const set = new Set<string>()
    if (!reveal) return set
    for (const bay of bays) if (unitLit(bay, reveal, xray, teamMode)) set.add(bay.unit.id)
    return set
  }, [bays, reveal, xray, teamMode])

  const lit = litSet.size > 0
  // Planted terraces on two of the six residential levels, as on the elevation.
  const terraceLevel = index === 19 || index === 22

  return (
    <group>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[TOWER_WIDTH + 0.5, 0.24, TOWER_DEPTH + 0.5]} />
        <Std color={PALETTE.slab} roughness={0.68} metalness={0.18} shell />
      </mesh>

      {/* Lift and stair core in the middle of the passage */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[7.2, h - 0.3, PASSAGE_W + 1.6]} />
        <Std color={PALETTE.core} roughness={0.5} metalness={0.3} shell />
      </mesh>

      {bays.map((bay) => {
        const meta = STATUS_META[bay.unit.status]
        const face = bayFace(bay)
        const isLit = litSet.has(bay.unit.id)
        return (
          <group key={bay.unit.id} position={[bay.x, 0, bay.z]}>
            {/* Apartment volume in pale stone; the slots cut through visually. */}
            <mesh position={[0, h / 2, 0]}>
              <boxGeometry args={[bay.width, h - 0.45, bay.depth]} />
              <Std map={fluted} color="#ffffff" roughness={0.68} metalness={0.06} shell />
            </mesh>

            {bay.side === 1 && (
              <GlazingSlots bay={bay} h={h} variant={(index + Math.round(bay.t * 5)) % 3} brightness={isLit ? 0.7 : 0.34} />
            )}

            {/* Stone pier framing each apartment, standing 0.14 m proud */}
            {[-1, 1].map((edge) => (
              <mesh
                key={edge}
                position={[edge * (bay.width / 2 - 0.28), h / 2, face - bay.z + bay.side * 0.07]}
              >
                <boxGeometry args={[0.56, h - 0.42, 0.16]} />
                <Std map={stone} color="#ffffff" roughness={0.66} shell />
              </mesh>
            ))}

            {/* Balcony slab + glass balustrade on the outer face */}
            <mesh position={[0, 0.34, face - bay.z + bay.side * 0.5]}>
              <boxGeometry args={[bay.width - 0.6, 0.16, 1.05]} />
              <Std color={PALETTE.stoneLight} roughness={0.6} shell />
            </mesh>
            <mesh position={[0, 0.78, face - bay.z + bay.side * 1.0]}>
              <boxGeometry args={[bay.width - 0.65, 0.72, 0.05]} />
              <Std color={PALETTE.glassBright} roughness={0.08} metalness={0.7} transparent opacity={0.42} shell />
            </mesh>

            {/* Bronze fin pair at the party line, as on the elevation */}
            {[-0.46, 0.46].map((offset) => (
              <Fin
                key={offset}
                x={offset * bay.width}
                y={h / 2}
                z={bay.depth / 2}
                h={h}
                depth={0.56}
                out={0.4}
              />
            ))}

            {/* Party wall between apartments */}
            <mesh position={[bay.width / 2, h / 2, 0]}>
              <boxGeometry args={[0.1, h - 0.5, bay.depth - 0.1]} />
              <Std color={PALETTE.stoneDark} roughness={0.75} shell />
            </mesh>

            {isLit && (
              <>
                <mesh position={[0, h * 0.48, face - bay.z + bay.side * 0.12]}>
                  <planeGeometry args={[Math.max(2.2, bay.width - 2.2), h * 0.6]} />
                  <Basic color={bay.unit.status === 'available' ? '#5fd3a0' : meta.color} opacity={0.26} />
                </mesh>
                <Html
                  position={[0, h * 0.5, face - bay.z + bay.side * 0.95]}
                  center
                  zIndexRange={[4, 1]}
                  style={{ pointerEvents: 'none' }}
                >
                  <div className={`reveal-pin reveal-pin--${bay.unit.status}`}>
                    <strong>{bay.unit.code}</strong>
                    <em>{meta.label}</em>
                  </div>
                </Html>
              </>
            )}
          </group>
        )
      })}

      {/* One continuous luminous line under the slab band, unifying the stack
          the way the film's upper block is tied together by a light reveal. */}
      <mesh position={[0, h * 0.955, FRONT_FACE + 0.3]}>
        <boxGeometry args={[TOWER_WIDTH - 1.2, 0.05, 0.05]} />
        <Basic color={PALETTE.amberHot} opacity={lit ? 0.9 : 0.55} />
      </mesh>

      {/* Planted terrace bands */}
      {terraceLevel && (
        <group>
          <mesh position={[0, h - 0.02, FRONT_FACE + 1.0]}>
            <boxGeometry args={[TOWER_WIDTH + 0.6, 0.3, 2.1]} />
            <Std color={PALETTE.stoneLight} roughness={0.64} shell />
          </mesh>
          {[-30, -22, -14, -6, 2, 10, 18, 26, 34].map((x) => (
            <Planter key={`t-${x}`} position={[x, h + 0.12, FRONT_FACE + 1.1]} scale={0.8} />
          ))}
          {[-24, -8, 8, 24].map((x) => (
            <Tree key={`tt-${x}`} position={[x, h + 0.1, FRONT_FACE + 0.9]} scale={0.72} />
          ))}
        </group>
      )}

      <SlabBand h={h} proud={0.65} dark={PALETTE.stoneLight} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Roof: crown, helipad, generators, tanks                             */
/* ------------------------------------------------------------------ */

/** Deep charcoal crown that oversails the roof, with a lit underside. */
function Crown() {
  const band = PALETTE.crown
  const overhang = 1.6
  const height = 3.1
  return (
    <group>
      {/* Four fascia bands, inset from the corners so a shadow gap reads */}
      {[-1, 1].map((side) => (
        <mesh key={`front-${side}`} position={[0, 1.5, side * (HALF_D + overhang / 2)]}>
          <boxGeometry args={[TOWER_WIDTH + overhang * 2, height, overhang]} />
          <Std color={band} roughness={0.5} metalness={0.35} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={`side-${side}`} position={[side * (HALF_W + overhang / 2), 1.5, 0]}>
          <boxGeometry args={[overhang, height, TOWER_DEPTH]} />
          <Std color={band} roughness={0.5} metalness={0.35} />
        </mesh>
      ))}
      {/* Bronze soffit line: the warm edge under the crown in the film */}
      <WarmStrip
        position={[0, -0.06, HALF_D + overhang - 0.1]}
        size={[TOWER_WIDTH + overhang * 2 - 0.4, 0.06, 0.06]}
        color={PALETTE.amberDeep}
        opacity={0.85}
      />
      {[-1, 1].map((side) => (
        <WarmStrip
          key={`soffit-${side}`}
          position={[side * (HALF_W + overhang - 0.1), -0.06, 0]}
          size={[0.06, 0.06, TOWER_DEPTH - 0.6]}
          color={PALETTE.amberDeep}
          opacity={0.7}
        />
      ))}
      {/* Wordmark on the front band */}
      <Html position={[0, 1.55, HALF_D + overhang + 0.04]} center zIndexRange={[4, 2]} style={{ pointerEvents: 'none' }}>
        <div className="tower-sign tower-sign--crown">
          <span className="tower-sign__mark" aria-hidden="true" />
          <strong>SERENE HEIGHTS</strong>
        </div>
      </Html>
    </group>
  )
}

function RoofPlate({ item }: { item: StackItem }) {
  void item
  const padR = (70 * FT) / 2
  return (
    <group>
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[TOWER_WIDTH - 0.4, 0.4, TOWER_DEPTH - 0.4]} />
        <Std color="#33434e" roughness={0.74} metalness={0.18} />
      </mesh>

      {/* Parapet */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * (HALF_W - 0.35), 0.7, 0]}>
            <boxGeometry args={[0.24, 0.62, TOWER_DEPTH - 0.5]} />
            <Std color={PALETTE.stoneLight} roughness={0.7} shell />
          </mesh>
          <mesh position={[0, 0.7, side * (HALF_D - 0.35)]}>
            <boxGeometry args={[TOWER_WIDTH - 0.5, 0.62, 0.24]} />
            <Std color={PALETTE.stoneLight} roughness={0.7} shell />
          </mesh>
        </group>
      ))}

      {/* Helipad: 70′ × 70′ deck with the H marking, at the west end */}
      <group position={[-HALF_W + padR + 2.2, 0, 0]}>
        <mesh position={[0, 0.52, 0]}>
          <cylinderGeometry args={[padR, padR, 0.22, 48]} />
          <Std color="#222e36" roughness={0.62} metalness={0.28} />
        </mesh>
        <mesh position={[0, 0.66, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[padR * 0.84, 0.08, 8, 56]} />
          <Std color="#f0c576" emissive="#f0c576" emissiveIntensity={0.4} roughness={0.35} metalness={0.6} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.62, 0.67, 0]}>
            <boxGeometry args={[0.32, 0.06, 2.1]} />
            <Basic color="#f8dca8" />
          </mesh>
        ))}
        <mesh position={[0, 0.67, 0]}>
          <boxGeometry args={[1.56, 0.06, 0.32]} />
          <Basic color="#f8dca8" />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const angle = (i / 6) * Math.PI * 2
          return (
            <WarmStrip
              key={i}
              position={[Math.cos(angle) * padR * 1.12, 0.62, Math.sin(angle) * padR * 1.12]}
              size={[0.3, 0.08, 0.3]}
              color={PALETTE.amberHot}
              opacity={0.9}
            />
          )
        })}
      </group>

      {/* Generators: 3 × 1,000 kW plus 1 × 500 kW along the rear edge */}
      {[-8, -4.6, -1.2, 2.2].map((x, i) => (
        <mesh key={x} position={[x, 1.1, -HALF_D + 3.4]}>
          <boxGeometry args={[2.4, 1.5, i === 3 ? 4.0 : 5.2]} />
          <Std color="#4a5762" roughness={0.6} metalness={0.35} />
        </mesh>
      ))}

      {/* Water tanks: 15,000 gallons each */}
      {[0.4, 4.4].map((offset) => (
        <group key={offset} position={[HALF_W - 5.2 + offset, 0, -HALF_D + 4.6]}>
          <mesh position={[0, 1.5, 0]}>
            <cylinderGeometry args={[1.95, 1.95, 2.9, 20]} />
            <Std color="#7d8a92" roughness={0.45} metalness={0.55} />
          </mesh>
          <mesh position={[0, 3.05, 0]}>
            <cylinderGeometry args={[0.5, 1.95, 0.5, 20]} />
            <Std color="#68757d" roughness={0.5} metalness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Roof terrace planting, set back from the parapet the crown sits on */}
      {[-30, -22, -14, 14, 22, 30].map((x) => (
        <Planter key={x} position={[x, 0.42, HALF_D - 3.4]} scale={0.8} />
      ))}
      {[-26, -18, 18, 26].map((x) => (
        <Tree key={`t-${x}`} position={[x, 0.4, HALF_D - 2.4]} scale={0.8} />
      ))}

      <WarmStrip position={[0, 0.6, HALF_D - 1.1]} size={[TOWER_WIDTH - 4, 0.05, 0.06]} color={PALETTE.amberDeep} opacity={0.7} />

      <Crown />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Level wrapper: hitbox, highlight, per-unit picking                  */
/* ------------------------------------------------------------------ */

const STATUS_LABEL: Record<FloorStatus, string> = {
  completed: 'Completed',
  construction: 'Under construction',
  planned: 'Planned',
}

function FloorGeometry({ item, bays }: { item: StackItem; bays: UnitBay[] }) {
  const zone: ZoneId = item.floor.zone
  if (zone === 'shop') return <ShopPlate item={item} bays={bays} />
  if (zone === 'parking') return <ParkingDeck item={item} />
  if (zone === 'residence') return <ResidencePlate item={item} bays={bays} />
  return <RoofPlate item={item} />
}

function LevelModel({ item }: { item: StackItem }) {
  const { floor, y, h } = item
  const units = useProjectStore((state) => state.units)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const hoveredFloorId = useProjectStore((state) => state.hoveredFloorId)
  const selectedUnitId = useProjectStore((state) => state.selectedUnitId)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const selectUnit = useProjectStore((state) => state.selectUnit)
  const setHoveredFloor = useProjectStore((state) => state.setHoveredFloor)
  const cameraGoal = useProjectStore((state) => state.cameraGoal)
  const xray = useProjectStore((state) => state.xray)
  const reveal = useProjectStore((state) => state.reveal)
  const driveMode = useProjectStore((state) => state.driveMode)

  const active = selectedFloorId === floor.id
  const hovered = hoveredFloorId === floor.id
  const zoneXray = xray !== 'off' && (xray === 'on' || xray === floor.zone)
  // The reveal opens the levels that hold the stock in question and keeps the
  // rest of the stack translucent, so the answer is readable at a glance.
  const revealed = reveal ? reveal.floorIds.includes(floor.id) : false
  const ghosted =
    (selectedFloorId !== null && !active && cameraGoal !== 'front' && !zoneXray) ||
    (reveal !== null && !revealed)
  const baseFade = active ? 1 : ghosted ? (hovered ? 0.5 : 0.12) : hovered ? 0.94 : 1
  // X-ray drops the envelope and keeps the open plates at full strength.
  const shell = zoneXray ? (revealed || reveal === null ? 0.14 : 0.2) : 1
  const fade = revealed ? 1 : baseFade

  const bays = useMemo(() => layoutBays(floor, units), [floor, units])

  useEffect(() => {
    if (hovered && !driveMode) {
      document.body.style.cursor = 'pointer'
      return () => {
        document.body.style.cursor = ''
      }
    }
    return undefined
  }, [hovered, driveMode])

  const hitHeight = floor.zone === 'roof' ? h + 0.9 : h
  const hitCenterY = floor.zone === 'roof' ? hitHeight / 2 : h / 2
  const detailed = fade > 0.5

  const value = useMemo(() => ({ fade, shell }), [fade, shell])

  return (
    <FadeContext.Provider value={value}>
      <group
        position={[0, y, 0]}
        onClick={(event) => {
          if (driveMode) return
          event.stopPropagation()
          selectFloor(floor.id)
        }}
        onPointerOver={(event) => {
          if (driveMode) return
          event.stopPropagation()
          setHoveredFloor(floor.id)
        }}
        onPointerOut={(event) => {
          if (driveMode) return
          event.stopPropagation()
          setHoveredFloor(null)
        }}
      >
        <FloorGeometry item={item} bays={bays} />

        {/* Per-unit pick targets, live once the level is legible */}
        {detailed &&
          !driveMode &&
          bays.map((bay) => {
            const chosen = selectedUnitId === bay.unit.id
            return (
              <mesh
                key={`pick-${bay.unit.id}`}
                position={[bay.x, hitCenterY, bay.z]}
                onClick={(event) => {
                  event.stopPropagation()
                  selectFloor(floor.id)
                  selectUnit(bay.unit.id)
                }}
              >
                <boxGeometry args={[bay.width + 0.12, h, bay.depth + 0.08]} />
                <meshBasicMaterial
                  transparent
                  opacity={chosen ? 0.16 : 0}
                  depthWrite={false}
                  color={chosen ? '#f4c676' : '#ffffff'}
                />
                {chosen && <Edges threshold={15} color="#f4c676" lineWidth={2} transparent opacity={0.95} />}
              </mesh>
            )
          })}

        {/* Whole-level interaction volume */}
        {!driveMode && (
          <mesh position={[0, hitCenterY, 0]}>
            <boxGeometry args={[TOWER_WIDTH + 1.2, hitHeight, TOWER_DEPTH + 1.6]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
            {(active || hovered) && (
              <Edges
                threshold={15}
                color={active ? '#f4c676' : '#9ed5ef'}
                lineWidth={active ? 2.2 : 1.3}
                transparent
                opacity={active ? 0.9 : 0.6}
              />
            )}
          </mesh>
        )}

        {active && !driveMode && (
          <Html
            position={[0, hitCenterY + hitHeight / 2 - 0.2, HALF_D + 1.6]}
            center
            zIndexRange={[5, 0]}
            style={{ pointerEvents: 'none' }}
          >
            <div className={`floor-tag${floor.zone === 'roof' ? ' floor-tag--roof' : ''}`}>
              <span className="floor-tag__code">{floor.code}</span>
              <span className="floor-tag__name">{floor.name}</span>
              <span className="floor-tag__meta">
                {STATUS_LABEL[floor.status]} · {ZONES[floor.zone].label}
              </span>
            </div>
          </Html>
        )}
      </group>
    </FadeContext.Provider>
  )
}

export function Tower() {
  return (
    <group>
      {STACK.map((item) => (
        <LevelModel key={item.floor.id} item={item} />
      ))}
    </group>
  )
}
