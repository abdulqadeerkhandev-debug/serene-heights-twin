import type { Put } from './interiors'
import type { ItemName, Place } from './levelParts'
import type { Rect } from './towerLayout'

/**
 * A sample restaurant on the roof terrace, between the helipad and the front.
 *
 * The launch film speaks of a rooftop restaurant; no drawing shows one, so the
 * layout is illustrative and the app says so. It stays under three metres, below
 * the height the helicopter keeps over the roof. Feet on plan, metres up.
 */
export const TERRACE: Rect = { x0: 5, x1: 89, z0: 204, z1: 244 }

const TABLES_X = [21, 33, 47, 59]
const TABLES_Z = [217, 231]

export function furnishTerrace({ put, place }: { put: Put; place: Place }) {
  const box = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 })
  const round = (fx: number, fz: number, r: number): Rect => box(fx - r, fx + r, fz - r, fz + r)
  const add = (name: ItemName, fx: number, fz: number, yaw: number, o: { y?: number; s?: number; block?: [number, number] } = {}) => {
    const { y = 0.05, s = 1, block } = o
    place({ name, fx, fz, y, yaw, sx: s, sy: s, sz: s })
    if (block) put(box(fx - block[0], fx + block[0], fz - block[1], fz + block[1]), 0, 0.6, 'paint', { solid: true, hidden: true, layer: 'inside' })
  }

  // Timber floor with a brass edge
  put(TERRACE, 0, 0.04, 'floorWood')
  for (const r of [box(5, 89, 204, 204.15), box(5, 89, 243.85, 244), box(5, 5.15, 204, 244), box(88.85, 89, 204, 244)]) put(r, 0, 0.055, 'bronze')

  // Pergola: dark posts and beams, timber slats, warm light along the beams
  for (const x of [14.5, 27, 53, 69.5]) for (const z of [209.5, 239]) put(round(x, z, 0.3), 0, 2.7, 'dark', { solid: true })
  for (const z of [209.5, 239]) {
    put(box(13.5, 70.5, z - 0.3, z + 0.3), 2.62, 2.86, 'dark')
    put(box(14, 70, z - 0.12, z + 0.12), 2.58, 2.62, 'glow')
  }
  for (const x of [14.5, 27, 40, 53, 69.5]) put(box(x - 0.25, x + 0.25, 209.5, 239), 2.66, 2.86, 'dark')
  for (let z = 211.5; z < 238.5; z += 1.9) put(box(13.8, 70.2, z - 0.16, z + 0.16), 2.86, 2.96, 'wood')

  // Marble tables for four, a lit candle on each
  for (const x of TABLES_X) {
    for (const z of TABLES_Z) {
      put(round(x, z, 1.55), 0.72, 0.76, 'marble', { shape: 'cyl' })
      put(round(x, z, 1.6), 0.7, 0.72, 'bronze', { shape: 'cyl' })
      put(round(x, z, 0.13), 0.06, 0.7, 'bronze', { shape: 'cyl' })
      put(round(x, z, 0.8), 0.04, 0.07, 'bronze', { shape: 'cyl' })
      put(round(x, z, 0.8), 0, 0.7, 'paint', { solid: true, hidden: true, layer: 'inside' })
      put(round(x, z, 0.14), 0.76, 0.86, 'glow', { shape: 'cyl' })
      add('vase', x + 0.5, z + 0.35, 0, { y: 0.76, s: 0.45 })
      for (const s of [-1, 1]) {
        put(round(x + 0.95 * s, z, 0.32), 0.76, 0.775, 'paint', { shape: 'cyl', color: '#f3efe6' })
        put(round(x, z + 0.95 * s, 0.32), 0.76, 0.775, 'paint', { shape: 'cyl', color: '#f3efe6' })
        add('diningChair', x + s * 2.2, z, (-s * Math.PI) / 2, { block: [0.6, 0.6] })
        add('diningChair', x, z + s * 2.2, s > 0 ? Math.PI : 0, { block: [0.6, 0.6] })
      }
    }
  }

  // The bar, under its own canopy
  put(box(78, 80.4, 210, 236), 0.04, 1.04, 'marble', { solid: true })
  put(box(77.8, 80.6, 209.8, 236.2), 1.04, 1.1, 'dark')
  put(box(77.93, 78, 210, 236), 0.08, 0.13, 'glow')
  for (let z = 210.5; z < 236; z += 1.1) put(box(77.94, 78, z, z + 0.12), 0.2, 0.98, 'bronze')
  put(box(87, 87.5, 209, 237), 0.04, 2.6, 'wood', { solid: true })
  put(box(76.5, 88, 208.5, 237.5), 2.68, 2.84, 'dark')
  put(box(79, 79.2, 211, 235), 2.63, 2.68, 'glow')
  for (const z of [209, 237]) put(round(77.2, z, 0.2), 0, 2.7, 'dark', { solid: true })
  const tones = ['#5b2f1c', '#20382b', '#c79a4b', '#e9e2d4', '#7c1f22']
  for (const y of [1.15, 1.6, 2.05]) {
    put(box(86, 87, 211, 235), y, y + 0.04, 'bronze')
    put(box(86.9, 86.98, 211, 235), y + 0.05, y + 0.4, 'glow')
    for (let z = 211.4, k = 0; z < 234.6; z += 0.55, k += 1) {
      const tall = 0.17 + ((k * 7 + y * 20) % 5) * 0.03
      const color = tones[Math.floor(k * 3 + y * 11) % tones.length]
      put(box(86.35, 86.62, z, z + 0.27), y + 0.04, y + 0.04 + tall * 0.7, 'paint', { shape: 'cyl', color })
      put(box(86.44, 86.54, z + 0.09, z + 0.18), y + 0.04 + tall * 0.7, y + 0.04 + tall, 'paint', { shape: 'cyl', color })
    }
  }
  for (let z = 213; z < 235; z += 3.5) {
    put(round(75.9, z, 0.55), 0.68, 0.76, 'paint', { shape: 'cyl', color: '#5a3a26' })
    put(round(75.9, z, 0.1), 0.05, 0.68, 'bronze', { shape: 'cyl' })
    put(round(75.9, z, 0.5), 0.04, 0.07, 'bronze', { shape: 'cyl' })
    put(round(75.9, z, 0.45), 0, 0.7, 'paint', { solid: true, hidden: true, layer: 'inside' })
  }

  // Sofas on the left, looking across to the bar
  for (const z of [215, 233]) {
    add('sofa', 7.6, z, Math.PI / 2, { block: [1.6, 4] })
    add('coffeeTable', 11.6, z, 0, { block: [1.2, 1.2] })
  }
  add('plantTall', 7.4, 224, 0, { s: 1.2, block: [0.8, 0.8] })
  for (const [x, z] of [[72.8, 206.6], [72.8, 241.4], [8, 206.6], [8, 241.4]]) add('plantTall', x, z, 0, { s: 1.15, block: [0.8, 0.8] })
}
