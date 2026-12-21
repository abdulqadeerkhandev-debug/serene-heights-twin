import { createContext, useContext, useEffect, useMemo } from 'react'
import type { ThreeElements } from '@react-three/fiber'
import { Edges, Html } from '@react-three/drei'
import { FLOORS, STATUS_META, ZONES, type Floor, type FloorStatus, type Unit, type ZoneId } from '../data/project'
import { useProjectStore } from '../store/useProjectStore'
import { bronzeFinish, curtainGlass, ledStripes, retailGlazing, signageBand, stoneCladding } from './facade'

/**
 * Tower geometry.
 *
 * The structural hall on every supplied drawing is 94′ × 256′, and each
 * residence module is 43′ wide with an 8′ passage down the middle
 * (43 + 8 + 43 = 94). The model therefore builds a 94′ × 256′ slab and lays the
 * transcribed unit bays onto it at true scale, rather than faking a generic box.
 *
 * The envelope follows the developer's own elevations: a double-height glazed
 * retail base with bronze mullions, a pale-stone podium band carrying the
 * illuminated Serene Heights fascia, then a stack of fluted stone with bronze
 * fins and vertical LED lines, capped by the roof plant and helipad.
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
  ...props
}: ThreeElements['meshStandardMaterial'] & { shell?: boolean }) {
  const { fade, shell: shellFactor } = useContext(FadeContext)
  const finalOpacity = opacity * fade * (shell ? shellFactor : 1)
  return (
    <meshStandardMaterial
      {...props}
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
  ...props
}: ThreeElements['meshBasicMaterial'] & { shell?: boolean }) {
  const { fade, shell: shellFactor } = useContext(FadeContext)
  const finalOpacity = opacity * fade * (shell ? shellFactor : 1)
  return (
    <meshBasicMaterial
      {...props}
      transparent={transparent || finalOpacity < 1}
      opacity={finalOpacity}
      depthWrite={depthWrite ?? finalOpacity > 0.9}
    />
  )
}

const PALETTE = {
  glass: '#1d3d50',
  glassBright: '#2f5c76',
  glassDark: '#0d1d28',
  stone: '#b6bbc0',
  stoneAlt: ['#b9bec2', '#b0b5ba', '#c1c5c8', '#a9aeb3'],
  stoneLight: '#c8ccce',
  stoneDark: '#7d848a',
  slab: '#aab0b4',
  slabDark: '#3d4a54',
  core: '#263742',
  bronze: '#b08a52',
  bronzeDark: '#6d5638',
  amber: '#ffd596',
  amberHot: '#ffe6bd',
  amberDeep: '#f1b46a',
  cool: '#8fc4de',
  foliage: '#4e7558',
  foliageLight: '#6a9270',
  foliageDark: '#2f4d3b',
  planter: '#66747c',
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
const glassTexture = () => curtainGlass()
const glazingTexture = () => retailGlazing()
const bronzeTexture = () => bronzeFinish()
const ledTexture = () => ledStripes()
const signTexture = () => signageBand()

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

/** Bronze fin, oriented along z on the frontage. */
function Fin({ x, h, y }: { x: number; h: number; y: number }) {
  const texture = bronzeTexture()
  return (
    <mesh position={[x, y, HALF_D + 0.34]}>
      <boxGeometry args={[0.17, h - 0.5, 0.62]} />
      <Std map={texture} color="#ffffff" roughness={0.34} metalness={0.72} shell />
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
  const ledLines = ledTexture()

  // Ground level is glazed; upper showroom levels are clad in stone with
  // vertical LED lines and bronze fin ribs, as on the elevations.
  const glazed = index === 0
  const finned = index >= 1 && index <= 4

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

      {/* Structural end walls */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (HALF_W - 0.16), h / 2, 0]}>
          <boxGeometry args={[0.32, h - 0.22, TOWER_DEPTH]} />
          <Std map={stone} color="#ffffff" roughness={0.8} shell />
        </mesh>
      ))}

      {/* Shopfronts: full-height glazing on the boulevard bank, stone piers between */}
      {bays.map((bay) => {
        const meta = STATUS_META[bay.unit.status]
        const outerZ = bay.side * (HALF_D - 0.12)
        const lit = litSet.has(bay.unit.id)
        const chosen = selectedUnitId === bay.unit.id
        return (
          <group key={bay.unit.id} position={[bay.x, 0, bay.z]}>
            {/* The unit volume. Glazed retail on the ground frontage, stone above; rear bank in stone. */}
            <mesh position={[0, h / 2, 0]}>
              <boxGeometry args={[bay.width, h - 0.55, bay.depth]} />
              {glazed && bay.side === 1 ? (
                <Std map={glass} color="#ffffff" roughness={0.16} metalness={0.55} emissiveMap={glass} emissive="#ffd9a4" emissiveIntensity={0.55} />
              ) : (
                <Std map={stone} color="#ffffff" roughness={0.74} metalness={0.08} />
              )}
            </mesh>

            {/* Shopfront glass plane on the boulevard face */}
            {glazed && bay.side === 1 && (
              <mesh position={[0, h * 0.46, outerZ - bay.z + 0.02]}>
                <planeGeometry args={[bay.width - 0.3, h * 0.8]} />
                <Std
                  map={glass}
                  color="#ffffff"
                  roughness={0.1}
                  metalness={0.4}
                  emissiveMap={glass}
                  emissive="#ffe0ae"
                  emissiveIntensity={lit ? 1.6 : 0.7}
                  transparent
                  opacity={0.94}
                />
              </mesh>
            )}

            {/* Sign fascia above each ground-floor shopfront */}
            {glazed && bay.side === 1 && (
              <mesh position={[0, h - 0.64, outerZ - bay.z + 0.03]}>
                <planeGeometry args={[bay.width - 0.24, 0.42]} />
                <Basic map={sign} color="#ffffff" opacity={0.94} />
              </mesh>
            )}

            {/* Bronze mullion on the party line */}
            <mesh position={[bay.width / 2, h / 2, 0]}>
              <boxGeometry args={[0.09, h - 0.6, bay.depth - 0.1]} />
              <Std map={bronze} color="#ffffff" roughness={0.5} metalness={0.55} shell />
            </mesh>

            {/* Bronze fin ribs on the showroom levels */}
            {finned && [0.5, 1.5, 2.5].map((slot) => (
              <Fin key={slot} x={bay.x + bay.width * (slot / 3 - 0.5)} h={h} y={h / 2} />
            ))}

            {/* Per-unit status glow: the X-ray read-out */}
            {lit && (
              <>
                <mesh position={[0, h * 0.5, outerZ - bay.z + 0.06]}>
                  <planeGeometry args={[bay.width - 0.2, h * 0.8]} />
                  <Basic color={bay.unit.status === 'available' ? '#5fd3a0' : meta.color} opacity={0.3} />
                </mesh>
                <mesh position={[0, h * 0.5, outerZ - bay.z + 0.07]}>
                  <planeGeometry args={[bay.width - 0.2, h * 0.8]} />
                  <Basic color={bay.unit.status === 'available' ? '#7dffc4' : meta.color} opacity={0.12} />
                </mesh>
              </>
            )}

            {chosen && <Edges threshold={20} color="#f4c676" lineWidth={2} />}
          </group>
        )
      })}

      {/* Boulevard canopy running the full frontage */}
      <mesh position={[0, h - 0.18, HALF_D + 0.85]}>
        <boxGeometry args={[TOWER_WIDTH + 0.6, 0.16, 2.1]} />
        <Std color={PALETTE.bronzeDark} roughness={0.45} metalness={0.55} shell />
      </mesh>
      <WarmStrip position={[0, h - 0.3, HALF_D + 1.85]} size={[TOWER_WIDTH - 1.2, 0.06, 0.06]} color={PALETTE.amberDeep} opacity={index === 0 ? 0.95 : 0.7} />

      {/* Full-height illuminated brand sign across the Level 01 canopy, as rendered */}
      {index === 0 && (
        <group position={[0, h - 0.78, HALF_D + 1.93]}>
          <mesh>
            <planeGeometry args={[17.5, 0.92]} />
            <Basic color="#0c171d" opacity={0.88} shell />
          </mesh>
          <Html position={[0, 0, 0.04]} center zIndexRange={[4, 2]} style={{ pointerEvents: 'none' }}>
            <div className="tower-sign">
              <span className="tower-sign__mark" aria-hidden="true" />
              <strong>SERENE HEIGHTS</strong>
            </div>
          </Html>
        </group>
      )}

      {/* Ledger LED lines and planted terraces on the showroom levels above */}
      {index >= 1 && index <= 4 && (
        <>
          <mesh position={[0, h * 0.52, HALF_D + 0.16]}>
            <planeGeometry args={[TOWER_WIDTH, h * 0.72]} />
            <Basic map={ledLines} transparent opacity={0.34} color="#ffe0ae" shell />
          </mesh>
          {[-28, -14, 0, 14, 28].map((x) => (
            <group key={`terrace-${index}-${x}`} position={[x, h - 0.2, HALF_D + 1.25]}>
              <Planter position={[0, 0.06, 0]} scale={0.8} />
              {index % 2 === 0 && x !== 0 && <Tree position={[0.9, 0.04, 0]} scale={0.62} />}
            </group>
          ))}
        </>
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
  // stays clear as the drive aisle for the vehicle walkthrough. The column row
  // nearest the boulevard moves out to the slab edge so it frames the open
  // frontage without standing in the aisle.
  const carRows = [-HALF_D + 5.5, 0]
  const columnRows = [-HALF_D + 5.5, 0, HALF_D - 0.45]
  const columns = Array.from({ length: 9 }, (_, i) => -HALF_W + 4.4 + i * 8.6)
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
            <Std color="#8e999f" roughness={0.75} metalness={0.12} />
          </mesh>
        )),
      )}

      {/* End walls + service core at one end */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (HALF_W - 0.18), h / 2, 0]}>
          <boxGeometry args={[0.36, h, TOWER_DEPTH]} />
          <Std color="#384752" roughness={0.82} />
        </mesh>
      ))}
      <mesh position={[-HALF_W + 4.4, h / 2, 0]}>
        <boxGeometry args={[6.4, h - 0.3, 7.6]} />
        <Std color={PALETTE.core} roughness={0.55} metalness={0.25} />
      </mesh>

      {/* Ramp band running along the deck */}
      <mesh position={[0, h / 2, -HALF_D + 1.9]} rotation={[Math.atan2(h, TOWER_WIDTH * 0.55), 0, 0]}>
        <boxGeometry args={[TOWER_WIDTH * 0.58, 0.2, 3.2]} />
        <Std color={PALETTE.slab} roughness={0.75} />
      </mesh>

      {/* Parked cars */}
      {Array.from({ length: 12 }).map((_, i) => {
        const z = carRows[i % carRows.length]
        const x = -HALF_W + 13 + Math.floor(i / carRows.length) * 9.2
        return <Car key={i} x={x} z={z} color={carColors[(i + index) % carColors.length]} />
      })}

      {/* Deck guide strip */}
      <WarmStrip position={[0, h - 0.32, HALF_D + 0.16]} size={[TOWER_WIDTH - 1.5, 0.06, 0.08]} color={PALETTE.amberDeep} opacity={focused ? 0.85 : 0.55} />

      <SlabBand h={h} proud={0.6} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Residence floors: stone + bronze fins, glazed apartments             */
/* ------------------------------------------------------------------ */

function ResidencePlate({ item, bays }: { item: StackItem; bays: UnitBay[] }) {
  const { h } = item
  const { reveal, xray } = useRevealState()
  const teamMode = useProjectStore((state) => state.teamMode)
  const glass = glassTexture()
  const fluted = flutedTexture()
  const led = ledTexture()

  const litSet = useMemo(() => {
    const set = new Set<string>()
    if (!reveal) return set
    for (const bay of bays) if (unitLit(bay, reveal, xray, teamMode)) set.add(bay.unit.id)
    return set
  }, [bays, reveal, xray, teamMode])

  const lit = litSet.size > 0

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
        const outerZ = bay.side * (HALF_D - 0.1)
        const isLit = litSet.has(bay.unit.id)
        return (
          <group key={bay.unit.id} position={[bay.x, 0, bay.z]}>
            {/* Apartment volume: fluted stone on the ends, curtain wall in the middle */}
            <mesh position={[0, h / 2, 0]}>
              <boxGeometry args={[bay.width, h - 0.45, bay.depth]} />
              <Std map={fluted} color="#ffffff" roughness={0.62} metalness={0.1} shell />
            </mesh>

            {/* Glazed bay */}
            <mesh position={[0, h * 0.5, outerZ - bay.z + bay.side * 0.02]}>
              <planeGeometry args={[Math.max(2.4, bay.width - 2.1), h * 0.62]} />
              <Std
                map={glass}
                color="#ffffff"
                roughness={0.12}
                metalness={0.6}
                emissiveMap={glass}
                emissive="#ffdcae"
                emissiveIntensity={isLit ? 1.35 : 0.35}
                transparent
                opacity={0.9}
              />
            </mesh>

            {/* Balcony slab + glass balustrade on the outer face */}
            <mesh position={[0, 0.34, outerZ - bay.z + bay.side * 0.55]}>
              <boxGeometry args={[bay.width - 0.5, 0.16, 1.15]} />
              <Std color={PALETTE.stoneLight} roughness={0.6} shell />
            </mesh>
            <mesh position={[0, 0.78, outerZ - bay.z + bay.side * 1.1]}>
              <boxGeometry args={[bay.width - 0.55, 0.72, 0.06]} />
              <Std color={PALETTE.glassBright} roughness={0.08} metalness={0.7} transparent opacity={0.55} shell />
            </mesh>

            {/* Bronze fin pair at the party line, as on the elevation */}
            {[-0.5, 0.5].map((offset) => (
              <Fin key={offset} x={bay.x + offset * bay.width * 0.5} h={h} y={h / 2} />
            ))}

            {/* Party wall between apartments */}
            <mesh position={[bay.width / 2, h / 2, 0]}>
              <boxGeometry args={[0.1, h - 0.5, bay.depth - 0.1]} />
              <Std color={PALETTE.stoneDark} roughness={0.75} shell />
            </mesh>

            {isLit && (
              <>
                <mesh position={[0, h * 0.48, outerZ - bay.z + bay.side * 0.09]}>
                  <planeGeometry args={[Math.max(2.2, bay.width - 2.2), h * 0.6]} />
                  <Basic color={bay.unit.status === 'available' ? '#5fd3a0' : meta.color} opacity={0.3} />
                </mesh>
                <Html
                  position={[0, h * 0.5, outerZ - bay.z + bay.side * 0.9]}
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

      {/* LED vertical lines between the fin pairs on the frontage */}
      <mesh position={[0, h * 0.52, HALF_D + 0.36]}>
        <planeGeometry args={[TOWER_WIDTH, h * 0.7]} />
        <Basic map={led} transparent opacity={lit ? 0.85 : 0.42} color="#ffe6bd" />
      </mesh>

      <SlabBand h={h} proud={0.65} dark={PALETTE.stoneLight} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Roof: helipad, generators, tanks                                    */
/* ------------------------------------------------------------------ */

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

      {/* Roof terrace planters along the frontage */}
      {[-30, -22, -14, 14, 22, 30].map((x) => (
        <Planter key={x} position={[x, 0.42, HALF_D - 2.6]} scale={0.85} />
      ))}
      {[-26, -18, 18, 26].map((x) => (
        <Tree key={`t-${x}`} position={[x, 0.4, HALF_D - 1.5]} scale={0.85} />
      ))}

      <WarmStrip position={[0, 0.6, HALF_D - 1.1]} size={[TOWER_WIDTH - 4, 0.05, 0.06]} color={PALETTE.amberDeep} opacity={0.7} />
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
            position={[0, hitCenterY + hitHeight / 2 - 0.2, HALF_D + 0.8]}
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
