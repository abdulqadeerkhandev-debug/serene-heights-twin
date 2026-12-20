import { createContext, useContext, useEffect, useMemo } from 'react'
import type { ThreeElements } from '@react-three/fiber'
import { Edges, Html } from '@react-three/drei'
import { FLOORS, ZONES, type Floor, type FloorStatus, type ZoneId } from '../data/project'
import { useProjectStore } from '../store/useProjectStore'

const TOWER_WIDTH = 26
const TOWER_DEPTH = 16
const HALF_W = TOWER_WIDTH / 2
const HALF_D = TOWER_DEPTH / 2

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

/* ------------------------------------------------------------------ */
/* Materials that respect the floor "ghost" fade                        */
/* ------------------------------------------------------------------ */

const FadeContext = createContext(1)

function Std({ opacity = 1, transparent, depthWrite, ...props }: ThreeElements['meshStandardMaterial']) {
  const fade = useContext(FadeContext)
  const finalOpacity = opacity * fade
  return (
    <meshStandardMaterial
      {...props}
      transparent={transparent || finalOpacity < 1}
      opacity={finalOpacity}
      depthWrite={depthWrite ?? fade > 0.9}
    />
  )
}

function Basic({ opacity = 1, transparent, depthWrite, ...props }: ThreeElements['meshBasicMaterial']) {
  const fade = useContext(FadeContext)
  const finalOpacity = opacity * fade
  return (
    <meshBasicMaterial
      {...props}
      transparent={transparent || finalOpacity < 1}
      opacity={finalOpacity}
      depthWrite={depthWrite ?? fade > 0.9}
      toneMapped={props.toneMapped ?? false}
    />
  )
}

/* ------------------------------------------------------------------ */
/* Palette & deterministic helpers                                      */
/* ------------------------------------------------------------------ */

const PALETTE = {
  glass: '#17384b',
  glassBright: '#2d5a74',
  glassDark: '#0d1d28',
  stone: '#5d6a75',
  stoneAlt: ['#5a6772', '#65717b', '#58646f', '#6b7680'],
  stoneLight: '#a7b0b6',
  slab: '#9ca6ad',
  slabDark: '#3d4a54',
  core: '#263742',
  bronze: '#9b794e',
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

function rng(seed: number) {
  let value = seed % 2147483647
  if (value <= 0) value += 2147483646
  return () => {
    value = (value * 16807) % 2147483647
    return (value - 1) / 2147483646
  }
}

/* ------------------------------------------------------------------ */
/* Small architectural elements                                         */
/* ------------------------------------------------------------------ */

function Slab({
  y,
  height = 0.22,
  width = TOWER_WIDTH + 0.5,
  depth = TOWER_DEPTH + 0.5,
  z = 0,
  color = PALETTE.slab,
}: {
  y: number
  height?: number
  width?: number
  depth?: number
  z?: number
  color?: string
}) {
  return (
    <mesh position={[0, y, z]}>
      <boxGeometry args={[width, height, depth]} />
      <Std color={color} roughness={0.68} metalness={0.18} />
    </mesh>
  )
}

function WarmStrip({
  position,
  size,
  color = PALETTE.amber,
  opacity = 0.95,
}: {
  position: [number, number, number]
  size: [number, number, number]
  color?: string
  opacity?: number
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <Basic color={color} opacity={opacity} />
    </mesh>
  )
}

function Planter({
  position,
  scale = 1,
  seed = 1,
}: {
  position: [number, number, number]
  scale?: number
  seed?: number
}) {
  const random = useMemo(() => rng(seed), [seed])
  const blobs = useMemo(
    () => [
      { pos: [-0.32, 0.56, 0.05] as [number, number, number], r: 0.4 },
      { pos: [0.25, 0.62, -0.08] as [number, number, number], r: 0.46 },
      { pos: [0.02, 0.86, 0.04] as [number, number, number], r: 0.36 },
    ],
    [],
  )
  const lean = (random() - 0.5) * 0.3
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[1.15, 0.4, 1.05]} />
        <Std color={PALETTE.planter} roughness={0.82} />
      </mesh>
      {blobs.map((blob, index) => (
        <mesh key={index} position={[blob.pos[0] + lean, blob.pos[1], blob.pos[2]]}>
          <icosahedronGeometry args={[blob.r, 1]} />
          <Std
            color={index === 1 ? PALETTE.foliageLight : PALETTE.foliage}
            roughness={0.92}
          />
        </mesh>
      ))}
    </group>
  )
}

function Tree({
  position,
  scale = 1,
  seed = 1,
}: {
  position: [number, number, number]
  scale?: number
  seed?: number
}) {
  const random = useMemo(() => rng(seed), [seed])
  const tilt = (random() - 0.5) * 0.16
  return (
    <group position={position} scale={scale}>
      <mesh position={[tilt * 0.5, 0.9, 0]}>
        <cylinderGeometry args={[0.09, 0.15, 1.8, 7]} />
        <Std color="#6b5640" roughness={0.95} />
      </mesh>
      <mesh position={[tilt, 2.05, 0]}>
        <icosahedronGeometry args={[0.72, 1]} />
        <Std color={PALETTE.foliage} roughness={0.95} />
      </mesh>
      <mesh position={[tilt + 0.38, 1.72, 0.16]}>
        <icosahedronGeometry args={[0.48, 1]} />
        <Std color={PALETTE.foliageLight} roughness={0.95} />
      </mesh>
      <mesh position={[tilt - 0.34, 1.82, -0.14]}>
        <icosahedronGeometry args={[0.43, 1]} />
        <Std color={PALETTE.foliageDark} roughness={0.95} />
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
      {[-1, 1].map((side) => (
        <group key={side}>
          {[-1.15, 1.15].map((wheelZ) => (
            <mesh
              key={wheelZ}
              position={[side * 0.86, 0.28, wheelZ]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry args={[0.27, 0.27, 0.18, 10]} />
              <Std color="#0b0f12" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Zone floor models                                                    */
/* ------------------------------------------------------------------ */

function CommercialRetail({ item }: { item: StackItem }) {
  const { floor, h } = item
  const isLowerGround = floor.id === 'lg'
  const panes = [0, 1, 2, 3]
  const paneW = 2.15
  const gap = 0.14
  const random = useMemo(() => rng(floor.id === 'lg' ? 13 : 29), [floor.id])

  return (
    <group>
      {/* Core volume */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[TOWER_WIDTH - 0.8, h - 0.28, TOWER_DEPTH - 0.8]} />
        <Std color={PALETTE.glassDark} roughness={0.18} metalness={0.7} />
      </mesh>

      {/* Stone side and rear walls */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * (HALF_W - 0.17), h / 2, 0]}>
            <boxGeometry args={[0.34, h - 0.2, TOWER_DEPTH]} />
            <Std color={PALETTE.stone} roughness={0.76} metalness={0.12} />
          </mesh>
          {[-4, 0.2, 4.2].map((z) => (
            <WarmStrip
              key={z}
              position={[side * (HALF_W + 0.025), h * 0.52, z]}
              size={[0.06, h * (0.42 + random() * 0.25), 0.42]}
              color={PALETTE.amberDeep}
              opacity={0.85}
            />
          ))}
        </group>
      ))}
      <mesh position={[0, h / 2, -HALF_D + 0.17]}>
        <boxGeometry args={[TOWER_WIDTH, h - 0.2, 0.34]} />
        <Std color={PALETTE.stone} roughness={0.76} />
      </mesh>

      {/* Storefront panes: left and right of the central portal */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {panes.map((pane) => {
            // Center the 4-pane run against the central portal.
            const runWidth = panes.length * paneW + (panes.length - 1) * gap
            const runStart = 3.0
            const paneCenter =
              side * (runStart + runWidth / 2 + (pane - (panes.length - 1) / 2) * (paneW + gap))
            const lit = random() > (isLowerGround ? 0.28 : 0.22)
            const warm = pane % 3 === 0 ? PALETTE.amberHot : PALETTE.amber
            return (
              <mesh key={pane} position={[paneCenter, h / 2 - 0.05, HALF_D + 0.01]}>
                <boxGeometry args={[paneW, h - 0.62, 0.14]} />
                <Std
                  color={lit ? warm : '#21465c'}
                  emissive={lit ? warm : '#0b1d29'}
                  emissiveIntensity={lit ? 0.75 : 0.25}
                  roughness={lit ? 0.3 : 0.08}
                  metalness={lit ? 0.08 : 0.7}
                />
              </mesh>
            )
          })}
          {/* Storefront frame */}
          <WarmStrip
            position={[side * 8.05, h - 0.34, HALF_D + 0.09]}
            size={[9.3, 0.13, 0.12]}
            color={isLowerGround ? PALETTE.amberDeep : PALETTE.amber}
            opacity={0.85}
          />
        </group>
      ))}

      {/* Central arrival portal */}
      <mesh position={[0, h / 2 - 0.06, HALF_D + 0.06]}>
        <boxGeometry args={[5.2, h - 0.38, 0.34]} />
        <Std color="#0d1a22" roughness={0.35} metalness={0.4} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 2.62, h / 2, HALF_D + 0.23]}>
          <boxGeometry args={[0.2, h - 0.3, 0.3]} />
          <Std color={PALETTE.bronze} roughness={0.35} metalness={0.65} />
        </mesh>
      ))}
      <WarmStrip position={[0, h - 0.45, HALF_D + 0.24]} size={[4.8, 0.13, 0.1]} color={PALETTE.amberHot} />
      <WarmStrip position={[0, h - 0.72, HALF_D + 0.2]} size={[4.2, 0.08, 0.1]} color={PALETTE.amber} opacity={0.85} />
      <mesh position={[0, 0.34, HALF_D + 0.2]}>
        <boxGeometry args={[5.4, 0.22, 0.3]} />
        <Std color="#2a3137" roughness={0.55} metalness={0.3} />
      </mesh>

      {/* Lintel + canopy */}
      <Slab y={h - 0.12} height={0.24} width={TOWER_WIDTH + 0.7} depth={TOWER_DEPTH + 1.3} z={0.3} color={PALETTE.slab} />
      {!isLowerGround && (
        <Slab y={0.1} height={0.2} width={TOWER_WIDTH + 0.35} depth={TOWER_DEPTH + 0.35} color={PALETTE.slabDark} />
      )}

      {/* Completed marker for Lower Ground: warm ceiling wash at the completed retail level */}
      {isLowerGround && (
        <WarmStrip position={[0, h - 0.52, HALF_D + 0.16]} size={[TOWER_WIDTH - 1.4, 0.07, 0.08]} color={PALETTE.amberHot} opacity={0.55} />
      )}
    </group>
  )
}

const COMMERCIAL_PANEL_WIDTHS = [1.8, 2.0, 1.3, 2.6, 1.2, 1.9, 1.4, 2.5, 1.2, 2.0, 1.7, 2.9]
const COMMERCIAL_SCREEN_WIDTH = 25.4

function CommercialUpper({ item }: { item: StackItem }) {
  const { h, index } = item
  const random = useMemo(() => rng(101 + index * 17), [index])
  const gap = (COMMERCIAL_SCREEN_WIDTH - COMMERCIAL_PANEL_WIDTHS.reduce((a, b) => a + b, 0)) / (COMMERCIAL_PANEL_WIDTHS.length - 1)
  const startX = -COMMERCIAL_SCREEN_WIDTH / 2

  const panels = COMMERCIAL_PANEL_WIDTHS.map((width, panelIndex) => {
    const priorWidth = COMMERCIAL_PANEL_WIDTHS.slice(0, panelIndex).reduce((sum, w) => sum + w + gap, 0)
    const center = startX + priorWidth + width / 2
    return {
      width,
      center,
      color: PALETTE.stoneAlt[(panelIndex + index) % PALETTE.stoneAlt.length],
      strip: panelIndex % 3 === 1 || (panelIndex + index) % 4 === 0,
      stripOffset: width * (panelIndex % 2 === 0 ? -0.22 : 0.24),
      gapAfter: center + width / 2 + gap / 2,
      lit: random() > 0.26,
      slitHeight: h - 0.95 - random() * 0.45,
      slitBias: (random() - 0.5) * 0.28,
      doubleSlit: random() > 0.7,
    }
  })

  return (
    <group>
      {/* Recessed dark glazing behind the stone screen */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[TOWER_WIDTH - 0.7, h - 0.3, TOWER_DEPTH - 0.7]} />
        <Std color={PALETTE.glassDark} roughness={0.18} metalness={0.72} />
      </mesh>

      {/* Stone side walls + rear */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * (HALF_W - 0.17), h / 2, 0]}>
            <boxGeometry args={[0.34, h - 0.24, TOWER_DEPTH]} />
            <Std color={PALETTE.stone} roughness={0.78} metalness={0.12} />
          </mesh>
          {[-4.8, -1.4, 2.2, 5.0].map((z, slitIndex) => (
            <WarmStrip
              key={z}
              position={[side * (HALF_W + 0.022), h * (0.44 + slitIndex * 0.03), z]}
              size={[0.06, h * (0.34 + random() * 0.24), 0.36]}
              color={slitIndex % 2 === 0 ? PALETTE.amber : PALETTE.amberDeep}
              opacity={0.9}
            />
          ))}
        </group>
      ))}
      <mesh position={[0, h / 2, -HALF_D + 0.17]}>
        <boxGeometry args={[TOWER_WIDTH, h - 0.24, 0.34]} />
        <Std color={PALETTE.stone} roughness={0.78} />
      </mesh>
      {[-8.2, -3.4, 1.8, 7.1].map((x, slitIndex) => (
        <WarmStrip
          key={x}
          position={[x, h * 0.5, -HALF_D - 0.02]}
          size={[0.36, h * (0.3 + random() * 0.24), 0.06]}
          color={slitIndex % 2 === 0 ? PALETTE.amberDeep : PALETTE.amber}
          opacity={0.8}
        />
      ))}

      {/* Stone screen panels */}
      {panels.map((panel, panelIndex) => (
        <group key={panelIndex}>
          <mesh position={[panel.center, h / 2, HALF_D - 0.08]}>
            <boxGeometry args={[panel.width, h - 0.44, 0.44]} />
            <Std color={panel.color} roughness={0.7} metalness={0.22} />
          </mesh>
          {/* Shadow reveal on the left edge */}
          <mesh position={[panel.center - panel.width / 2 + 0.03, h / 2, HALF_D - 0.33]}>
            <boxGeometry args={[0.08, h - 0.52, 0.06]} />
            <Std color="#303c46" roughness={0.8} />
          </mesh>
          {panel.strip && (
            <WarmStrip
              position={[panel.center + panel.stripOffset, h / 2, HALF_D + 0.16]}
              size={[0.045, h - 0.86, 0.05]}
              color={PALETTE.amberHot}
              opacity={0.94}
            />
          )}
          {/* Vertical light slot after this panel */}
          {panelIndex < panels.length - 1 && panel.lit && (
            <>
              <WarmStrip
                position={[panel.gapAfter, h / 2 + panel.slitBias, HALF_D + 0.06]}
                size={[0.15, panel.slitHeight, 0.06]}
                color={panelIndex % 3 === 0 ? PALETTE.amberDeep : PALETTE.amber}
                opacity={0.95}
              />
              {panel.doubleSlit && (
                <WarmStrip
                  position={[panel.gapAfter + 0.2, h * 0.62, HALF_D + 0.02]}
                  size={[0.09, h * 0.42, 0.06]}
                  color={PALETTE.amberHot}
                  opacity={0.8}
                />
              )}
            </>
          )}
        </group>
      ))}

      {/* Floor line + top slab */}
      <Slab y={h - 0.12} height={0.24} width={TOWER_WIDTH + 0.55} depth={TOWER_DEPTH + 1.0} z={0.2} color={PALETTE.slab} />
      <Slab y={0.08} height={0.16} width={TOWER_WIDTH + 0.15} depth={TOWER_DEPTH + 0.15} color={PALETTE.slabDark} />
    </group>
  )
}

function ParkingDeck({ item }: { item: StackItem }) {
  const { h, index } = item
  const random = useMemo(() => rng(211 + index * 31), [index])
  const carColors = ['#2c3942', '#9aa3a8', '#17222b', '#4a4f56', '#c7c4bc', '#1f3347']
  const carSpots = [
    { x: -10.1, z: 3.7 + random() * 0.7, color: carColors[Math.floor(random() * carColors.length)] },
    { x: -7.9, z: 4.1 + random() * 0.6, color: carColors[Math.floor(random() * carColors.length)] },
    { x: 8.0, z: 3.8 + random() * 0.6, color: carColors[Math.floor(random() * carColors.length)] },
    { x: 10.4, z: 4.1 + random() * 0.6, color: carColors[Math.floor(random() * carColors.length)] },
  ]
  if (index % 2 === 0) {
    carSpots.push({ x: 5.4, z: -4.0 + random() * 0.6, color: carColors[0] })
  }

  return (
    <group>
      {/* Deck slab */}
      <mesh position={[0, 0.13, 0]}>
        <boxGeometry args={[TOWER_WIDTH + 0.55, 0.26, TOWER_DEPTH + 0.55]} />
        <Std color={PALETTE.slabDark} roughness={0.7} metalness={0.2} />
      </mesh>

      {/* Rear wall */}
      <mesh position={[0, h / 2, -HALF_D + 0.14]}>
        <boxGeometry args={[TOWER_WIDTH, h, 0.28]} />
        <Std color="#384752" roughness={0.8} />
      </mesh>
      {[-9, -3, 3, 9].map((x, i) => (
        <WarmStrip
          key={x}
          position={[x, h * 0.55, -HALF_D + 0.29]}
          size={[0.5, 0.14, 0.04]}
          color={i % 2 === 0 ? PALETTE.amberDeep : PALETTE.amber}
          opacity={0.7}
        />
      ))}

      {/* Structural columns */}
      {[-12.55, 12.55].map((x) =>
        [-5.3, 0.2, 7.35].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, h / 2, z]}>
            <boxGeometry args={[0.62, h, 0.62]} />
            <Std color="#8e999f" roughness={0.75} metalness={0.12} />
          </mesh>
        )),
      )}
      {[-6.3, 6.3, 0].map((x) => (
        <mesh key={x} position={[x, h / 2, 7.38]}>
          <boxGeometry args={[0.58, h, 0.58]} />
          <Std color="#a0a9ae" roughness={0.74} metalness={0.12} />
        </mesh>
      ))}

      {/* Lit central core */}
      <mesh position={[0, h / 2, -2.35]}>
        <boxGeometry args={[7.8, h - 0.26, 7.2]} />
        <Std color={PALETTE.core} roughness={0.55} metalness={0.25} />
      </mesh>
      <WarmStrip position={[0, h * 0.42, 1.28]} size={[6.3, 0.13, 0.06]} color={PALETTE.amber} opacity={0.92} />
      <WarmStrip position={[0, h * 0.76, 1.28]} size={[5.3, 0.11, 0.06]} color={PALETTE.amberHot} opacity={0.88} />
      <mesh position={[-1.9, h * 0.46, 1.27]}>
        <boxGeometry args={[2.2, h * 0.56, 0.08]} />
        <Std color={PALETTE.glassBright} roughness={0.12} metalness={0.65} />
      </mesh>
      <mesh position={[1.9, h * 0.46, 1.27]}>
        <boxGeometry args={[2.2, h * 0.56, 0.08]} />
        <Std color={PALETTE.glassBright} roughness={0.12} metalness={0.65} />
      </mesh>

      {/* Parked cars */}
      {carSpots.map((car, i) => (
        <Car key={i} x={car.x} z={car.z} color={car.color} />
      ))}

      {/* Slab edge fascia */}
      <mesh position={[0, h - 0.14, HALF_D + 0.25]}>
        <boxGeometry args={[TOWER_WIDTH + 0.7, 0.28, 0.55]} />
        <Std color={PALETTE.slab} roughness={0.68} metalness={0.18} />
      </mesh>
      <mesh position={[0, h - 0.1, -HALF_D - 0.05]}>
        <boxGeometry args={[TOWER_WIDTH + 0.4, 0.2, 0.27]} />
        <Std color={PALETTE.slab} roughness={0.68} />
      </mesh>
    </group>
  )
}

function OfficeFloor({ item }: { item: StackItem }) {
  const { h, index } = item
  const random = useMemo(() => rng(331 + index * 13), [index])
  const wingX = 8.55
  const wingW = 8.4
  const finOffsets = [-3.55, -2.42, -1.28, -0.06, 1.2, 2.38, 3.5]
  const finColors = [PALETTE.bronze, PALETTE.stoneLight, PALETTE.bronzeDark, '#b2a38c', PALETTE.bronze, PALETTE.stoneLight, PALETTE.bronzeDark]
  const finWidths = [0.46, 0.26, 0.62, 0.3, 0.58, 0.24, 0.44]

  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Glazed wing */}
          <mesh position={[side * wingX, h / 2, 0.1]}>
            <boxGeometry args={[wingW, h - 0.24, 14.6]} />
            <Std color={PALETTE.glass} roughness={0.12} metalness={0.72} />
          </mesh>
          <mesh position={[side * wingX, h / 2, 7.34]}>
            <boxGeometry args={[wingW - 0.5, h - 0.58, 0.08]} />
            <Std color={PALETTE.glassBright} roughness={0.06} metalness={0.8} />
          </mesh>

          {/* Interior ceiling light washes */}
          {[-2.45, 0, 2.45].map((offset, i) => (
            <WarmStrip
              key={offset}
              position={[side * wingX + offset, h - 0.74 - (i === 1 ? 0.1 : 0), 7.43]}
              size={[2.05, 0.12, 0.06]}
              color={i === 1 ? PALETTE.amberHot : PALETTE.amber}
              opacity={0.9}
            />
          ))}
          {[-2.3, 1.9].map((offset, i) => (
            <WarmStrip
              key={offset}
              position={[side * wingX + offset, h * 0.32, 7.43]}
              size={[1.3, h * 0.38, 0.05]}
              color={i === 0 ? PALETTE.amber : PALETTE.amberDeep}
              opacity={0.55}
            />
          ))}

          {/* Bronze vertical fins */}
          {finOffsets.map((offset, finIndex) => (
            <mesh
              key={offset}
              position={[side * wingX + offset, h / 2, 7.68]}
            >
              <boxGeometry args={[finWidths[finIndex], h - 0.48, 0.4]} />
              <Std
                color={finColors[(finIndex + (side === 1 ? 2 : 0)) % finColors.length]}
                roughness={0.45}
                metalness={finIndex % 2 === 0 ? 0.6 : 0.25}
              />
            </mesh>
          ))}

          {/* Wing outer edge light line */}
          <WarmStrip
            position={[side * (wingX + wingW / 2 - 0.02), h / 2, 7.72]}
            size={[0.06, h - 0.62, 0.08]}
            color={PALETTE.amberDeep}
            opacity={0.8}
          />
        </group>
      ))}

      {/* Recessed luminous atrium */}
      <mesh position={[0, h / 2, -1.8]}>
        <boxGeometry args={[6.0, h - 0.24, 10.2]} />
        <Std
          color="#1b2d38"
          emissive="#ffb767"
          emissiveIntensity={0.24}
          roughness={0.22}
          metalness={0.5}
        />
      </mesh>
      {[0.24, 0.45, 0.66, 0.86].map((ratio) => (
        <WarmStrip
          key={ratio}
          position={[0, h * ratio, 3.35]}
          size={[5.25, 0.11, 0.06]}
          color={ratio === 0.66 ? PALETTE.amberHot : PALETTE.amber}
          opacity={0.92}
        />
      ))}
      {[-2.45, -1.22, 0, 1.22, 2.45].map((x, i) => (
        <mesh key={x} position={[x, h / 2, 3.52]}>
          <boxGeometry args={[i % 2 === 0 ? 0.16 : 0.1, h - 0.4, 0.22]} />
          <Std color={i % 2 === 0 ? PALETTE.bronze : PALETTE.stoneLight} roughness={0.38} metalness={0.55} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 3.42, h / 2, 3.98]}>
          <boxGeometry args={[0.4, h, 0.4]} />
          <Std color={PALETTE.slabDark} roughness={0.6} metalness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, h - 0.22, 3.7]}>
        <boxGeometry args={[7.2, 0.32, 0.62]} />
        <Std color={PALETTE.slab} roughness={0.65} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.15, 3.7]}>
        <boxGeometry args={[7.2, 0.2, 0.62]} />
        <Std color={PALETTE.slabDark} roughness={0.7} />
      </mesh>

      {/* Floor slab + edge band */}
      <Slab y={h - 0.12} height={0.24} width={TOWER_WIDTH + 0.55} depth={TOWER_DEPTH + 0.75} z={0.15} color={PALETTE.slab} />
      <Slab y={0.07} height={0.14} width={TOWER_WIDTH + 0.2} depth={TOWER_DEPTH + 0.2} color={PALETTE.slabDark} />

      {/* Random warm window glints */}
      {random() > 0.45 && (
        <WarmStrip
          position={[index % 2 === 0 ? -7.2 : 9.2, h * 0.52, 7.75]}
          size={[1.1, 0.12, 0.05]}
          color={PALETTE.amberHot}
          opacity={0.8}
        />
      )}
    </group>
  )
}

function CoworkingFloor({ item }: { item: StackItem }) {
  const { h, index } = item
  const wingX = 8.65
  const wingW = 8.1
  const finOffsets = [-3.15, -1.58, 0, 1.58, 3.15]
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * wingX, h / 2, -0.65]}>
            <boxGeometry args={[wingW, h - 0.24, 13.6]} />
            <Std color={PALETTE.glass} roughness={0.12} metalness={0.7} />
          </mesh>
          <mesh position={[side * wingX, h / 2, 6.19]}>
            <boxGeometry args={[wingW - 0.35, h - 0.55, 0.08]} />
            <Std color="#3b6d88" roughness={0.06} metalness={0.78} />
          </mesh>
          {[-2.3, 0, 2.3].map((offset, i) => (
            <WarmStrip
              key={offset}
              position={[side * wingX + offset, h - 0.76, 6.26]}
              size={[1.8, 0.11, 0.06]}
              color={i === 1 ? PALETTE.amberHot : PALETTE.amber}
              opacity={0.9}
            />
          ))}
          {finOffsets.map((offset, finIndex) => (
            <mesh key={offset} position={[side * wingX + offset, h / 2, 6.45]}>
              <boxGeometry args={[finIndex % 2 === 0 ? 0.2 : 0.1, h - 0.42, 0.26]} />
              <Std
                color={finIndex % 2 === 0 ? PALETTE.bronze : PALETTE.stoneLight}
                roughness={0.4}
                metalness={0.55}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Glowing central lounge */}
      <mesh position={[0, h / 2, -2.45]}>
        <boxGeometry args={[6.0, h - 0.24, 9.2]} />
        <Std color="#1b2d38" emissive="#ffbb6e" emissiveIntensity={0.28} roughness={0.22} metalness={0.5} />
      </mesh>
      {[0.3, 0.58, 0.84].map((ratio) => (
        <WarmStrip
          key={ratio}
          position={[0, h * ratio, 2.18]}
          size={[5.25, 0.12, 0.06]}
          color={ratio === 0.58 ? PALETTE.amberHot : PALETTE.amber}
          opacity={0.92}
        />
      ))}
      {[-2.4, -1.2, 0, 1.2, 2.4].map((x, i) => (
        <mesh key={x} position={[x, h / 2, 2.35]}>
          <boxGeometry args={[i % 2 === 0 ? 0.15 : 0.09, h - 0.4, 0.2]} />
          <Std color={i % 2 === 0 ? PALETTE.bronze : PALETTE.stoneLight} roughness={0.38} metalness={0.55} />
        </mesh>
      ))}

      {/* Planted central sky terrace */}
      <mesh position={[0, 0.22, 5.75]}>
        <boxGeometry args={[6.0, 0.24, 3.1]} />
        <Std color="#59666d" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.55, 7.22]}>
        <boxGeometry args={[5.9, 0.62, 0.07]} />
        <Std color="#9bc3d5" transparent opacity={0.22} roughness={0.08} metalness={0.2} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.9, 7.22]}>
        <boxGeometry args={[6.0, 0.06, 0.09]} />
        <Std color={PALETTE.bronze} roughness={0.35} metalness={0.65} />
      </mesh>
      <Planter position={[-2.15, 0.33, 5.3]} scale={0.62} seed={501 + index * 3} />
      <Planter position={[2.15, 0.33, 5.3]} scale={0.62} seed={502 + index * 3} />
      <Tree position={[-0.65, 0.33, 5.25]} scale={0.52} seed={77 + index} />
      <Tree position={[0.75, 0.33, 5.6]} scale={0.44} seed={177 + index} />
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 3.15, h / 2, 3.75]}>
          <boxGeometry args={[0.32, h, 0.32]} />
          <Std color={PALETTE.slabDark} roughness={0.6} metalness={0.3} />
        </mesh>
      ))}

      {/* Deep overhanging slab */}
      <Slab y={h - 0.13} height={0.26} width={TOWER_WIDTH + 1.0} depth={TOWER_DEPTH + 1.8} z={0.35} color={PALETTE.slab} />
      <Slab y={0.07} height={0.14} width={TOWER_WIDTH + 0.2} depth={TOWER_DEPTH + 0.2} color={PALETTE.slabDark} />
    </group>
  )
}

function HotelFloor({ item }: { item: StackItem }) {
  const { h, index } = item
  const random = useMemo(() => rng(733 + index * 19), [index])
  const wingX = 8.95
  const wingW = 7.5

  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Guestroom wing */}
          <mesh position={[side * wingX, h / 2, -1.2]}>
            <boxGeometry args={[wingW, h - 0.24, 12.6]} />
            <Std color={PALETTE.glass} roughness={0.12} metalness={0.7} />
          </mesh>

          {/* Warm room windows */}
          {[-2.2, 0, 2.2].map((offset, i) => {
            const lit = (i + index + (side === 1 ? 1 : 0)) % 3 !== 1
            return (
              <mesh key={offset} position={[side * wingX + offset, h / 2 + 0.02, 5.12]}>
                <boxGeometry args={[1.72, h - 1.02, 0.07]} />
                <Std
                  color={lit ? (i === 1 ? PALETTE.amberHot : PALETTE.amber) : '#24485c'}
                  emissive={lit ? PALETTE.amber : '#0b1d29'}
                  emissiveIntensity={lit ? 0.88 : 0.2}
                  roughness={lit ? 0.3 : 0.08}
                  metalness={lit ? 0.05 : 0.7}
                />
              </mesh>
            )
          })}
          {[-3.25, -1.1, 1.1, 3.25].map((offset) => (
            <mesh key={offset} position={[side * wingX + offset, h / 2, 5.2]}>
              <boxGeometry args={[0.11, h - 0.36, 0.18]} />
              <Std color={PALETTE.bronzeDark} roughness={0.4} metalness={0.55} />
            </mesh>
          ))}

          {/* Private balcony */}
          <mesh position={[side * wingX, 0.2, 6.52]}>
            <boxGeometry args={[wingW + 0.5, 0.18, 2.55]} />
            <Std color="#6e7a82" roughness={0.7} metalness={0.16} />
          </mesh>
          <mesh position={[side * wingX, 0.64, 7.73]}>
            <boxGeometry args={[wingW + 0.45, 0.72, 0.06]} />
            <Std color="#a6d3e4" transparent opacity={0.26} roughness={0.06} metalness={0.25} depthWrite={false} />
          </mesh>
          <mesh position={[side * wingX, 1.01, 7.73]}>
            <boxGeometry args={[wingW + 0.55, 0.06, 0.1]} />
            <Std color={PALETTE.bronze} roughness={0.32} metalness={0.7} />
          </mesh>
          <Planter position={[side * (wingX + 3.05), 0.32, 6.55]} scale={0.5} seed={900 + index * 2 + (side === 1 ? 1 : 0)} />
          <Planter position={[side * (wingX - 3.0), 0.32, 6.55]} scale={0.44} seed={930 + index * 2 + (side === 1 ? 1 : 0)} />
        </group>
      ))}

      {/* Luminous central atrium */}
      <mesh position={[0, h / 2, -2.55]}>
        <boxGeometry args={[5.35, h - 0.24, 9.4]} />
        <Std color="#1c2c37" emissive="#ffb767" emissiveIntensity={0.3} roughness={0.22} metalness={0.5} />
      </mesh>
      {[0.26, 0.5, 0.74, 0.9].map((ratio) => (
        <WarmStrip
          key={ratio}
          position={[0, h * ratio, 2.19]}
          size={[4.65, 0.11, 0.06]}
          color={ratio === 0.5 ? PALETTE.amberHot : PALETTE.amber}
          opacity={0.92}
        />
      ))}
      {[-2.2, -1.1, 0, 1.1, 2.2].map((x, i) => (
        <mesh key={x} position={[x, h / 2, 2.35]}>
          <boxGeometry args={[i % 2 === 0 ? 0.14 : 0.09, h - 0.4, 0.2]} />
          <Std color={i % 2 === 0 ? PALETTE.bronze : PALETTE.stoneLight} roughness={0.38} metalness={0.55} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 3.12, h / 2, 3.5]}>
          <boxGeometry args={[0.32, h, 0.32]} />
          <Std color={PALETTE.slabDark} roughness={0.6} metalness={0.3} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 12.95, h / 2, 4.3]}>
          <boxGeometry args={[0.28, h - 0.4, 0.95]} />
          <Std color={PALETTE.bronze} roughness={0.35} metalness={0.65} />
        </mesh>
      ))}

      {/* Deep slab */}
      <Slab y={h - 0.13} height={0.26} width={TOWER_WIDTH + 1.2} depth={TOWER_DEPTH + 2.2} z={0.35} color={PALETTE.slab} />
      <Slab y={0.07} height={0.14} width={TOWER_WIDTH + 0.2} depth={TOWER_DEPTH + 0.2} color={PALETTE.slabDark} />

      {random() > 0.5 && (
        <WarmStrip
          position={[index % 2 === 0 ? 8.95 : -8.95, h * 0.48, 7.85]}
          size={[2.6, 0.07, 0.06]}
          color={PALETTE.amberHot}
          opacity={0.7}
        />
      )}
    </group>
  )
}

function RoofGarden({ item }: { item: StackItem }) {
  const { h } = item
  return (
    <group>
      {/* Roof deck */}
      <mesh position={[0, 0.22, 0.35]}>
        <boxGeometry args={[TOWER_WIDTH - 0.6, 0.44, TOWER_DEPTH + 0.8]} />
        <Std color="#33434e" roughness={0.72} metalness={0.2} />
      </mesh>
      {/* Perimeter parapet */}
      <mesh position={[0, 0.72, HALF_D + 0.66]}>
        <boxGeometry args={[TOWER_WIDTH - 0.4, 0.62, 0.22]} />
        <Std color={PALETTE.stoneLight} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.72, -HALF_D + 0.05]}>
        <boxGeometry args={[TOWER_WIDTH - 0.4, 0.62, 0.22]} />
        <Std color={PALETTE.stoneLight} roughness={0.7} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (HALF_W - 0.47), 0.72, 0.35]}>
          <boxGeometry args={[0.22, 0.62, TOWER_DEPTH + 0.6]} />
          <Std color={PALETTE.stoneLight} roughness={0.7} />
        </mesh>
      ))}

      {/* Back pavilion: gym / dining lounge */}
      <mesh position={[0, 1.62, -4.3]}>
        <boxGeometry args={[11.6, 2.3, 4.8]} />
        <Std color={PALETTE.glass} roughness={0.12} metalness={0.68} />
      </mesh>
      <mesh position={[0, 1.5, -1.88]}>
        <boxGeometry args={[10.9, 1.65, 0.08]} />
        <Std color={PALETTE.glassBright} roughness={0.06} metalness={0.76} />
      </mesh>
      {[-4.2, -2.1, 0, 2.1, 4.2].map((x, i) => (
        <WarmStrip
          key={x}
          position={[x, 1.56, -1.82]}
          size={[1.45, 0.95, 0.05]}
          color={i % 2 === 0 ? PALETTE.amber : PALETTE.amberDeep}
          opacity={0.75}
        />
      ))}
      {[-5.7, -4.2, -2.1, 0, 2.1, 4.2, 5.7].map((x) => (
        <mesh key={x} position={[x, 1.56, -1.78]}>
          <boxGeometry args={[0.12, 2.15, 0.2]} />
          <Std color={PALETTE.bronze} roughness={0.36} metalness={0.62} />
        </mesh>
      ))}
      <mesh position={[0, 2.9, -4.3]}>
        <boxGeometry args={[12.9, 0.24, 5.9]} />
        <Std color={PALETTE.slab} roughness={0.65} metalness={0.2} />
      </mesh>
      <WarmStrip position={[0, 2.76, -1.35]} size={[10.5, 0.07, 0.08]} color={PALETTE.amberHot} opacity={0.9} />

      {/* Garden */}
      <Planter position={[-10.6, 0.44, 2.4]} scale={0.9} seed={71} />
      <Planter position={[10.6, 0.44, 2.4]} scale={0.9} seed={72} />
      <Planter position={[-10.6, 0.44, -2.6]} scale={0.8} seed={73} />
      <Planter position={[10.6, 0.44, -2.6]} scale={0.8} seed={74} />
      <Planter position={[-4.4, 0.44, 6.2]} scale={0.8} seed={75} />
      <Planter position={[4.4, 0.44, 6.2]} scale={0.8} seed={76} />
      <Tree position={[-10.4, 0.42, 5.1]} scale={0.92} seed={11} />
      <Tree position={[10.4, 0.42, 5.1]} scale={0.92} seed={12} />
      <Tree position={[-10.5, 0.42, -5.6]} scale={0.8} seed={13} />
      <Tree position={[10.5, 0.42, -5.6]} scale={0.8} seed={14} />

      {/* Helipad canopy + flight deck */}
      {[-1, 1].map((sideX) =>
        [-1, 1].map((sideZ) => (
          <mesh key={`${sideX}-${sideZ}`} position={[sideX * 3.0, 2.0, 0.5 + sideZ * 2.0]}>
            <cylinderGeometry args={[0.16, 0.16, 3.0, 10]} />
            <Std color="#7e8b94" roughness={0.35} metalness={0.65} />
          </mesh>
        )),
      )}
      {[-1, 1].map((side) => (
        <mesh key={`brace-${side}`} position={[side * 1.5, 2.1, 0.5]} rotation={[0, 0, side * 0.62]}>
          <cylinderGeometry args={[0.06, 0.06, 3.5, 8]} />
          <Std color="#6e7c86" roughness={0.4} metalness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 3.56, 0.5]}>
        <boxGeometry args={[9.1, 0.26, 8.2]} />
        <Std color="#34444f" roughness={0.55} metalness={0.3} />
      </mesh>
      <WarmStrip position={[0, 3.4, 4.3]} size={[7.4, 0.06, 0.08]} color={PALETTE.amberHot} opacity={0.82} />
      <mesh position={[0, 3.82, 0.5]}>
        <cylinderGeometry args={[3.35, 3.35, 0.26, 48]} />
        <Std color="#222e36" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, 3.96, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.88, 0.065, 8, 64]} />
        <Std color="#f0c576" emissive="#f0c576" emissiveIntensity={0.35} roughness={0.35} metalness={0.6} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.55, 3.97, 0.5]}>
          <boxGeometry args={[0.3, 0.07, 1.95]} />
          <Basic color="#f8dca8" />
        </mesh>
      ))}
      <mesh position={[0, 3.97, 0.5]}>
        <boxGeometry args={[1.4, 0.07, 0.3]} />
        <Basic color="#f8dca8" />
      </mesh>
      <mesh position={[0, 4.0, 0.5]}>
        <cylinderGeometry args={[0.42, 0.5, 0.5, 16]} />
        <Std color="#f0c576" roughness={0.3} metalness={0.65} />
      </mesh>
      <mesh position={[0, 3.82, 0.5]}>
        <cylinderGeometry args={[3.38, 3.38, 0.25, 48]} />
        <Basic color="#ffd89a" opacity={0.12} transparent />
      </mesh>

      {/* Small roof-level marker (helps the hitbox align with the visible roof) */}
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[0.01, 0.01, 0.01]} />
        <Basic color={PALETTE.amber} opacity={0} />
      </mesh>
      <WarmStrip position={[0, 0.7, 8.23]} size={[TOWER_WIDTH - 2.2, 0.05, 0.05]} color={PALETTE.amberDeep} opacity={0.65} />
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Level wrapper with hitbox, highlight and label                       */
/* ------------------------------------------------------------------ */

const STATUS_LABEL: Record<FloorStatus, string> = {
  completed: 'Completed',
  construction: 'Under construction',
  planned: 'Planned',
}

function FloorGeometry({ item }: { item: StackItem }) {
  const zone: ZoneId = item.floor.zone
  if (zone === 'commercial') {
    return item.floor.id === 'lg' || item.floor.id === 'gf' ? (
      <CommercialRetail item={item} />
    ) : (
      <CommercialUpper item={item} />
    )
  }
  if (zone === 'parking') return <ParkingDeck item={item} />
  if (zone === 'office') return <OfficeFloor item={item} />
  if (zone === 'coworking') return <CoworkingFloor item={item} />
  if (zone === 'hotel') return <HotelFloor item={item} />
  return <RoofGarden item={item} />
}

function LevelModel({ item }: { item: StackItem }) {
  const { floor, y, h } = item
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const hoveredFloorId = useProjectStore((state) => state.hoveredFloorId)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const setHoveredFloor = useProjectStore((state) => state.setHoveredFloor)
  const cameraGoal = useProjectStore((state) => state.cameraGoal)

  const active = selectedFloorId === floor.id
  const hovered = hoveredFloorId === floor.id
  const ghosted = selectedFloorId !== null && !active && cameraGoal !== 'front'
  const fade = active ? 1 : ghosted ? (hovered ? 0.55 : 0.12) : hovered ? 0.92 : 1

  useEffect(() => {
    if (hovered) {
      document.body.style.cursor = 'pointer'
      return () => {
        document.body.style.cursor = ''
      }
    }
    return undefined
  }, [hovered])

  const hitHeight = floor.zone === 'roof' ? h + 0.9 : h
  const hitCenterY = floor.zone === 'roof' ? hitHeight / 2 : h / 2

  return (
    <FadeContext.Provider value={fade}>
      <group
        position={[0, y, 0]}
        onClick={(event) => {
          event.stopPropagation()
          selectFloor(floor.id)
        }}
        onPointerOver={(event) => {
          event.stopPropagation()
          setHoveredFloor(floor.id)
        }}
        onPointerOut={(event) => {
          event.stopPropagation()
          setHoveredFloor(null)
        }}
      >
        <FloorGeometry item={item} />

        {/* Invisible interaction volume + selection outline */}
        <mesh position={[0, hitCenterY, 0]}>
          <boxGeometry args={[TOWER_WIDTH + 1.15, hitHeight, TOWER_DEPTH + 1.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          {(active || hovered) && (
            <Edges
              threshold={15}
              color={active ? '#f4c676' : '#9ed5ef'}
              lineWidth={active ? 2.2 : 1.3}
              transparent
              opacity={active ? 0.95 : 0.65}
            />
          )}
        </mesh>

        {active && (
          <Html
            position={[0, hitCenterY + hitHeight / 2 - 0.2, HALF_D + 0.6]}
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
