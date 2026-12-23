import { useMemo } from 'react'
import { Edges, Html } from '@react-three/drei'
import { floorAvailability } from '../lib/availability'
import {
  FT,
  FRONT_FACE,
  HALF_D,
  HALF_W,
  PASSAGE_W,
  TOWER_DEPTH,
  TOWER_WIDTH,
  type StackItem,
  type UnitBay,
} from '../lib/towerLayout'
import { useProjectStore } from '../store/useProjectStore'

/**
 * The X-ray line view.
 *
 * When X-ray is on, each level is no longer a solid plate: it is drawn as a
 * black-and-white wireframe — slab outline, unit partitions, columns — so the
 * layout reads from the front, the side or from below while you orbit. Unit
 * boxes are tinted by availability: gold for a unit that can be bought, pale
 * grey for reserved, dim steel for sold, and a masked grey for a unit whose
 * status the public view is not allowed to publish. The per-level tag states
 * the same arithmetic as the stock board ("4 of 11 shops available").
 *
 * Nothing here handles clicks on the geometry: `Tower.tsx` keeps the pick
 * targets (and the zoom-to-tap camera) so the X-ray view and the solid tower
 * hit the same units in the same places.
 */

/** Ivory line for the structure: reads as white on the blueprint backdrop. */
const LINE = '#f2eee4'
const SLAB_FILL = '#0a1620'
const GOLD = '#ffd27d'
const RESERVED_LINE = '#b9cad6'
const SOLD_LINE = '#5c7080'
const HIDDEN_LINE = '#8ea2b0'
const GHOST_LINE = '#27414f'
const COLUMN_LINE = '#93b1c2'

interface WireBoxProps {
  position: [number, number, number]
  size: [number, number, number]
  color: string
  lineWidth?: number
  lineOpacity?: number
  /** Interior fill; omit for a hollow wire box. */
  fill?: string
  fillOpacity?: number
}

/**
 * A box drawn as edges with an optional translucent face. The face does not
 * write depth, so edges on the far side stay visible — that is what makes the
 * plate read as an X-ray rather than a box.
 */
function WireBox({ position, size, color, lineWidth = 1, lineOpacity = 1, fill, fillOpacity = 0 }: WireBoxProps) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshBasicMaterial
        color={fill ?? '#000000'}
        transparent
        opacity={fill ? fillOpacity : 0}
        depthWrite={false}
        toneMapped={false}
      />
      <Edges threshold={1} color={color} lineWidth={lineWidth} transparent opacity={lineOpacity} />
    </mesh>
  )
}

/** One batch of vertical column lines for a parking deck. */
function ColumnLines({ h }: { h: number }) {
  const points = useMemo(() => {
    const coords: number[] = []
    for (let i = 0; i < 9; i += 1) {
      const x = -HALF_W + 4.4 + i * 8.6
      for (const z of [-HALF_D + 3.2, 0, HALF_D - 3.2]) {
        coords.push(x, 0.22, z, x, h - 0.12, z)
      }
    }
    return new Float32Array(coords)
  }, [h])
  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[points, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={COLUMN_LINE} transparent opacity={0.7} toneMapped={false} />
    </lineSegments>
  )
}

/** Unit line colour + wash, respecting what the public view may show. */
function unitTone(unit: UnitBay['unit'], teamMode: boolean): { line: string; fill: string; fillOpacity: number } {
  if (!teamMode && !unit.publicVisible) {
    return { line: HIDDEN_LINE, fill: HIDDEN_LINE, fillOpacity: 0.05 }
  }
  if (unit.status === 'available') return { line: GOLD, fill: GOLD, fillOpacity: 0.24 }
  if (unit.status === 'reserved') return { line: RESERVED_LINE, fill: RESERVED_LINE, fillOpacity: 0.08 }
  return { line: SOLD_LINE, fill: SOLD_LINE, fillOpacity: 0.04 }
}

interface XrayLevelProps {
  item: StackItem
  bays: UnitBay[]
  active: boolean
  hovered: boolean
}

export function XrayLevel({ item, bays, active, hovered }: XrayLevelProps) {
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const reveal = useProjectStore((state) => state.reveal)
  const selectedUnitId = useProjectStore((state) => state.selectedUnitId)
  const zoomToSpot = useProjectStore((state) => state.zoomToSpot)

  const { floor, h } = item
  const zone = floor.zone
  const inReveal = Boolean(reveal && reveal.floorIds.includes(floor.id))
  const summary = useMemo(() => floorAvailability(floor, units, teamMode), [floor, units, teamMode])
  const selectedBay = bays.find((bay) => bay.unit.id === selectedUnitId) ?? null
  const slabLine = active ? GOLD : hovered ? '#d5ebf5' : LINE

  // The tag doubles as the tap target for "zoom to this floor": it sits on the
  // west end of the plate, and tapping it keeps the side you are looking from.
  const tag = (() => {
    const focus = () => zoomToSpot(floor.id, { x: 0, y: item.centerY, z: 0 }, 66)
    if (summary.total > 0) {
      return (
        <button
          type="button"
          className={`xray-tag${active ? ' is-active' : ''}${summary.available === 0 ? ' xray-tag--none' : ''}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            focus()
          }}
          title={`Zoom to ${floor.code} · ${floor.name}`}
        >
          <strong>{floor.code}</strong>
          <span>
            {summary.available} of {summary.total} {zone === 'shop' ? 'shops' : 'homes'} available
          </span>
          {!teamMode && summary.hidden > 0 && <em>· {summary.hidden} on request</em>}
        </button>
      )
    }
    return (
      <button
        type="button"
        className={`xray-tag xray-tag--plain${active ? ' is-active' : ''}`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation()
          focus()
        }}
        title={`Zoom to ${floor.code} · ${floor.name}`}
      >
        <strong>{floor.code}</strong>
        <span>{zone === 'roof' ? 'roof · helipad' : 'parking deck'}</span>
      </button>
    )
  })()

  // Only the saleable levels carry a standing tag; parking/roof name themselves
  // when hovered or selected so the stack stays readable from a distance.
  const showTag = summary.total > 0 || active || hovered

  return (
    <group>
      {/* Level slab: outline all four edges, with a dark wash that keeps depth. */}
      <WireBox
        position={[0, 0.11, 0]}
        size={[TOWER_WIDTH + 0.3, 0.22, TOWER_DEPTH + 0.3]}
        color={slabLine}
        lineWidth={active ? 1.8 : 1.2}
        lineOpacity={hovered || active ? 0.95 : 0.7}
        fill={SLAB_FILL}
        fillOpacity={active ? 0.6 : 0.45}
      />

      {zone === 'roof' ? (
        <>
          {/* Parapet and the helipad ring, the two things the roof sheet names. */}
          {([-1, 1] as const).map((side) => (
            <group key={side}>
              <WireBox
                position={[side * (HALF_W - 0.35), 0.7, 0]}
                size={[0.24, 0.62, TOWER_DEPTH - 0.5]}
                color={LINE}
                lineWidth={0.9}
                lineOpacity={0.6}
              />
              <WireBox
                position={[0, 0.7, side * (HALF_D - 0.35)]}
                size={[TOWER_WIDTH - 0.5, 0.62, 0.24]}
                color={LINE}
                lineWidth={0.9}
                lineOpacity={0.6}
              />
            </group>
          ))}
          <mesh position={[-HALF_W + (70 * FT) / 2 + 2.2, 0.62, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[((70 * FT) / 2) * 0.84, 0.07, 6, 48]} />
            <meshBasicMaterial color={GOLD} toneMapped={false} transparent opacity={0.85} />
          </mesh>
        </>
      ) : null}

      {zone === 'parking' ? (
        <>
          <ColumnLines h={h} />
          {/* Deck edge beam across the open frontage. */}
          <WireBox
            position={[0, h - 0.3, FRONT_FACE + 0.15]}
            size={[TOWER_WIDTH + 0.4, 0.3, 0.22]}
            color={LINE}
            lineWidth={0.9}
            lineOpacity={0.65}
          />
        </>
      ) : null}

      {bays.map((bay) => {
        const tone = unitTone(bay.unit, teamMode)
        const chosen = bay.unit.id === selectedUnitId
        return (
          <WireBox
            key={bay.unit.id}
            position={[bay.x, h / 2, bay.z]}
            size={[Math.max(0.3, bay.width), Math.max(0.8, h - 0.5), bay.depth]}
            color={chosen ? '#ffffff' : tone.line}
            lineWidth={chosen ? 2.2 : bay.unit.status === 'available' && (teamMode || bay.unit.publicVisible) ? 1.5 : 1}
            lineOpacity={chosen ? 1 : inReveal || bay.unit.status === 'available' ? 0.95 : 0.7}
            fill={chosen ? '#ffffff' : tone.fill}
            fillOpacity={chosen ? 0.32 : tone.fillOpacity}
          />
        )
      })}

      {zone === 'residence' ? (
        <WireBox
          position={[0, h / 2, 0]}
          size={[7.2, h - 0.3, PASSAGE_W + 1.6]}
          color={LINE}
          lineWidth={0.9}
          lineOpacity={0.6}
          fill="#0b1c27"
          fillOpacity={0.3}
        />
      ) : null}

      {showTag && (
        <Html position={[-HALF_W + 7, h * 0.52, FRONT_FACE + 0.3]} center zIndexRange={[5, 0]}>
          {tag}
        </Html>
      )}

      {selectedBay && (
        <Html
          position={[
            selectedBay.x,
            h * 0.55,
            selectedBay.z + selectedBay.side * (selectedBay.depth / 2 + 0.5),
          ]}
          center
          zIndexRange={[5, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div className="xray-tag xray-tag--unit">
            <strong>{selectedBay.unit.code}</strong>
            <span>
              {!teamMode && !selectedBay.unit.publicVisible
                ? 'Status on request'
                : selectedBay.unit.status === 'available'
                  ? 'Available'
                  : selectedBay.unit.status === 'reserved'
                    ? 'Reserved'
                    : 'Sold'}
            </span>
          </div>
        </Html>
      )}
    </group>
  )
}

/** Floors outside the X-ray spotlight stay as a dim wire silhouette. */
export function XrayGhost({ item }: { item: StackItem }) {
  const { h } = item
  return (
    <group>
      <WireBox
        position={[0, 0.11, 0]}
        size={[TOWER_WIDTH + 0.3, 0.22, TOWER_DEPTH + 0.3]}
        color={GHOST_LINE}
        lineWidth={0.8}
        lineOpacity={0.55}
        fill="#050e14"
        fillOpacity={0.3}
      />
      {([[-1, -1], [-1, 1], [1, -1], [1, 1]] as const).map(([sx, sz]) => (
        <WireBox
          key={`${sx}:${sz}`}
          position={[sx * (HALF_W - 0.2), h / 2, sz * (HALF_D - 0.2)]}
          size={[0.16, h, 0.16]}
          color={GHOST_LINE}
          lineWidth={0.7}
          lineOpacity={0.5}
        />
      ))}
    </group>
  )
}
