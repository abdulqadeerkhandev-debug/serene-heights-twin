#!/usr/bin/env node
/**
 * Re-bake the real Gulberg context used by the 3D scene.
 *
 * Fetches OpenStreetMap data for the Gulberg / Main Boulevard area, projects it
 * into the scene's local metre frame (origin = the Serene Heights plot, rotated
 * so Main Boulevard runs along +x), and rewrites `src/data/gulbergMap.ts`.
 *
 * Usage:  node scripts/fetch-osm.mjs
 * Data:   © OpenStreetMap contributors, ODbL 1.0.
 *
 * Only run this when the surrounding area has materially changed; the baked
 * file is what ships in the build (no runtime network calls).
 */

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = join(HERE, '..', 'src', 'data', 'gulbergMap.ts')

// Plot on 5, Main Boulevard, Block E-III, Gulberg III.
const ORIGIN = { lat: 31.5072619, lon: 74.3382573 }
// Rotate the city so Main Boulevard runs along +x, matching the hand-built site.
const ROTATION_DEG = 142.4
const ROAD_Z = 29
// Overpass/OSM bounding box around the plot: Liberty ⇄ Kalma Chowk corridor.
const BBOX = { south: 31.485, west: 74.312, north: 31.548, east: 74.374 }

// Named towers get published storey heights; OSM `height` wins where present.
const LANDMARK_HEIGHTS = {
  'Pace Mall': 72,
  'Askari Corporate Tower': 70,
  'Hafeez Centre': 58,
  'Century Tower': 56,
  'Al Hafeez Heights': 54,
  'Hassan Tower': 46,
  'Ahad Tower': 44,
  'I.T. Tower': 42,
  'Liberty Plaza': 38,
  'Mall of Gulberg': 32,
  'Main Pavillion': 22,
}
// What each named tower is, for the caption under its label in the 3D view.
const LANDMARK_KINDS = {
  'Pace Mall': 'shopping mall',
  'Askari Corporate Tower': 'office tower',
  'Hafeez Centre': 'electronics market',
  'Century Tower': 'office tower',
  'Al Hafeez Heights': 'mixed-use tower',
  'Hassan Tower': 'office tower',
  'Ahad Tower': 'office tower',
  'I.T. Tower': 'office tower',
  'Liberty Plaza': 'Liberty Market',
  'Mall of Gulberg': 'shopping mall',
  'Main Pavillion': 'mixed-use building',
}

/** Caption shown under a landmark's label: what it is and how far it is. */
function landmarkNote(name, x, z) {
  const d = Math.hypot(x, z)
  const dist = d >= 950 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`
  return `${LANDMARK_KINDS[name] ?? 'landmark'} · ${dist} from the site`
}

const M_PER_DEG_LAT = 110574
const M_PER_DEG_LON = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180)

/** lat/lon → scene metres (x along the boulevard, z across it). */
function project(lat, lon) {
  const east = (lon - ORIGIN.lon) * M_PER_DEG_LON
  const north = (lat - ORIGIN.lat) * M_PER_DEG_LAT
  const theta = (-ROTATION_DEG * Math.PI) / 180
  const x = north * Math.sin(theta) + east * Math.cos(theta)
  const z = north * Math.cos(theta) - east * Math.sin(theta)
  return [Math.round(x), Math.round(z - ROAD_Z)]
}

/** Ramer–Douglas–Peucker for road/footprint simplification. */
function simplify(points, tolerance = 2.5) {
  if (points.length <= 2) return points
  const sqTol = tolerance * tolerance
  const sqSegDist = (p, a, b) => {
    let [x, y] = a
    let dx = b[0] - x
    let dy = b[1] - y
    if (dx !== 0 || dy !== 0) {
      const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy)
      if (t > 1) [x, y] = b
      else if (t > 0) [x, y] = [x + dx * t, y + dy * t]
    }
    dx = p[0] - x
    dy = p[1] - y
    return dx * dx + dy * dy
  }
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack = [[0, points.length - 1]]
  while (stack.length) {
    const [first, last] = stack.pop()
    let maxDist = 0
    let index = 0
    for (let i = first + 1; i < last; i++) {
      const dist = sqSegDist(points[i], points[first], points[last])
      if (dist > maxDist) {
        maxDist = dist
        index = i
      }
    }
    if (maxDist > sqTol) {
      keep[index] = 1
      stack.push([first, index], [index, last])
    }
  }
  return points.filter((_, i) => keep[i])
}

const roadClass = (tags) => {
  if (tags.junction === 'roundabout') return 1
  switch (tags.highway) {
    case 'motorway':
    case 'trunk':
    case 'primary':
      return 1
    case 'secondary':
      return 2
    case 'tertiary':
      return 3
    default:
      return 4
  }
}

const buildingHeight = (tags) => {
  const named = LANDMARK_HEIGHTS[tags.name]
  if (named) return named
  if (tags.height) {
    const h = parseFloat(String(tags.height).replace(/[^0-9.]/g, ''))
    if (Number.isFinite(h) && h > 2) return Math.round(h)
  }
  if (tags['building:levels']) {
    const levels = parseFloat(String(tags['building:levels']))
    if (Number.isFinite(levels) && levels > 0) return Math.max(4, Math.round(levels * 3.4))
  }
  return 9
}

async function fetchOSM() {
  const query = `[out:json][timeout:120];(
    way["building"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
    way["highway"](${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east});
  );out body;>;out skel qt;`
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ]
  let lastError
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'serene-heights-twin/1.0 (static gallery; OSM context bake)',
        },
        body: new URLSearchParams({ data: query }),
      })
      if (!response.ok) throw new Error(`${endpoint} → HTTP ${response.status}`)
      return await response.json()
    } catch (error) {
      lastError = error
      console.warn(`fetch failed: ${error.message}`)
    }
  }
  throw lastError
}

async function main() {
  console.log('Fetching OSM data for Gulberg…')
  const data = await fetchOSM()

  const nodes = new Map()
  for (const element of data.elements) {
    if (element.type === 'node') nodes.set(element.id, [element.lat, element.lon])
  }

  const buildings = []
  const roads = []
  const rings = []
  const labels = []
  const landmarkSeen = new Set()

  for (const element of data.elements) {
    if (element.type !== 'way' || !element.nodes || !element.tags) continue
    const coords = element.tags.building ? element.nodes.map((id) => nodes.get(id)).filter(Boolean) : []
    const shape = element.tags.building ? simplify(coords.map(([lat, lon]) => project(lat, lon))) : []
    if (element.tags.building && shape.length >= 3) {
      const xs = shape.map((p) => p[0])
      const zs = shape.map((p) => p[1])
      const minX = Math.min(...xs)
      const maxX = Math.max(...xs)
      const minZ = Math.min(...zs)
      const maxZ = Math.max(...zs)
      const width = maxX - minX
      const depth = maxZ - minZ
      if (width * depth < 60) continue // skip sheds
      buildings.push({
        n: element.tags.name ?? '',
        h: buildingHeight(element.tags),
        a: width * depth,
        x: [Math.round((minX + maxX) / 2), Math.round((minZ + maxZ) / 2)],
        pts: shape,
      })
    } else if (element.tags.highway) {
      const line = simplify(element.nodes.map((id) => nodes.get(id)).filter(Boolean).map(([lat, lon]) => project(lat, lon)), 3.5)
      if (line.length < 2) continue
      const cls = roadClass(element.tags)
      const name = element.tags.name ?? ''
      if (element.tags.junction === 'roundabout') {
        rings.push({ n: name || 'Roundabout', p: line })
      } else {
        roads.push({ c: cls, n: name, p: line })
        if (name && !labels.some((label) => label.n === name) && line.length > 2) {
          const mid = line[Math.floor(line.length / 2)]
          labels.push({ n: name, x: mid[0], z: mid[1] })
        }
      }
    }

    if (element.tags.name && LANDMARK_HEIGHTS[element.tags.name] && !landmarkSeen.has(element.tags.name)) {
      landmarkSeen.add(element.tags.name)
      const pts = element.nodes.map((id) => nodes.get(id)).filter(Boolean).map(([lat, lon]) => project(lat, lon))
      if (pts.length) {
        const x = Math.round(pts.reduce((sum, p) => sum + p[0], 0) / pts.length)
        const z = Math.round(pts.reduce((sum, p) => sum + p[1], 0) / pts.length)
        labels.push({ n: element.tags.name, x, z }) // resolved into MAP_LANDMARKS below
      }
    }
  }

  const landmarks = Object.entries(LANDMARK_HEIGHTS).map(([name, height]) => {
    const hit = labels.find((label) => label.n === name)
    const x = hit?.x ?? 0
    const z = hit?.z ?? 0
    return { n: name, h: height, x, z, note: landmarkNote(name, x, z) }
  })
  // Only the roads a buyer would name. OSM also has dozens of unnamed service
  // lanes and route numbers; those would bury the frame.
  const ROAD_LABEL_NAMES = [
    'Main Boulevard Gulberg',
    'Liberty Roundabout',
    'Kalma Chowk',
    'Kalma Chowk Flyover',
    'Gaddafi Stadium Roundabout',
    'MM Alam Road',
    'Hussain Chowk',
    'Shahrah-e-Hazrat Imam Hussain',
    'Hali Road',
    'فیروزپور روڈ',
  ]
  const roadLabels = ROAD_LABEL_NAMES.map((name) => labels.find((label) => label.n === name)).filter(Boolean)

  const lines = [
    '/**',
    ' * Real Gulberg context, baked from OpenStreetMap (© OpenStreetMap contributors, ODbL).',
    ' *',
    ' * Coordinates are metres in a local frame centred on the Serene Heights plot',
    ` * (5, Main Boulevard, Block E-III, Gulberg III · ${ORIGIN.lat} N, ${ORIGIN.lon} E), rotated so that`,
    ` * Main Boulevard runs along +x, exactly like the 3D site context (rotation ${ROTATION_DEG}°).`,
    ' * Building heights use OSM `height`/`building:levels` where present, plus published',
    ' * storey counts for the named towers on the boulevard (Pace, Hafeez Centre, Askari…).',
    ' *',
    ' * Regenerate with `node scripts/fetch-osm.mjs` — see docs/GULBERG-CONTEXT.md.',
    ' */',
    '',
    "export const OSM_ATTRIBUTION = '© OpenStreetMap contributors (ODbL 1.0)'",
    `export const MAP_ORIGIN = { lat: ${ORIGIN.lat}, lon: ${ORIGIN.lon} }`,
    'export interface MapBuilding { n: string; h: number; a: number; x: [number, number]; pts: Array<[number, number]> }',
    'export interface MapRoad { c: 1 | 2 | 3 | 4; n: string; p: Array<[number, number]> }',
    '',
    'export const MAP_LANDMARKS: Array<{ n: string; h: number; x: number; z: number; note?: string }> = [',
    ...landmarks.map(
      (item) =>
        `  { n: ${JSON.stringify(item.n)}, h: ${item.h}, x: ${item.x}, z: ${item.z}${
          item.note ? `, note: ${JSON.stringify(item.note)}` : ''
        } },`,
    ),
    ']',
    '',
    'export const MAP_BUILDINGS: MapBuilding[] = [',
    ...buildings.map(
      (item) =>
        `  { n: ${JSON.stringify(item.n)}, h: ${item.h}, a: ${item.a}, x: [${item.x[0]},${item.x[1]}], pts: ${JSON.stringify(item.pts)} },`,
    ),
    ']',
    '',
    'export const MAP_ROADS: MapRoad[] = [',
    ...roads.map((item) => `  { c: ${item.c}, n: ${JSON.stringify(item.n)}, p: ${JSON.stringify(item.p)} },`),
    ']',
    '',
    'export const MAP_RINGS: Array<{ n: string; p: Array<[number, number]> }> = [',
    ...rings.map((item) => `  { n: ${JSON.stringify(item.n)}, p: ${JSON.stringify(item.p)} },`),
    ']',
    '',
    'export const MAP_ROAD_LABELS: Array<{ n: string; x: number; z: number }> = [',
    ...roadLabels.map((item) => `  { n: ${JSON.stringify(item.n)}, x: ${item.x}, z: ${item.z} },`),
    ']',
    '',
  ]

  writeFileSync(OUT, lines.join('\n'), 'utf8')
  console.log(
    `Wrote ${OUT}\n  ${buildings.length} buildings · ${roads.length} road segments · ${rings.length} roundabouts · ${landmarks.length} landmarks`,
  )
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
