import * as THREE from 'three'
import { DECK_LANDING, LAP, PORTAL, RAMP, RAMP_BASE_Y, loopPointAt, rampYAt, sAtHeight } from './rampLayout'

export * from './rampLayout'

/**
 * The driven ramp curve.
 *
 * Everything static — the layout, the deck heights, the loop — lives in
 * `lib/rampLayout.ts`, which is free of three.js so the 2D massing illustration
 * can share exactly the same numbers without pulling the engine into the main
 * bundle. This file adds only the Catmull-Rom curve the car follows, which needs
 * `THREE.Vector3`.
 *
 * The curve samples the same `loopPointAt` the ribbon mesh is swept from, so the
 * car is always on the surface you can see.
 */

/**
 * The drive the walkthrough follows: from the car's position on the forecourt,
 * in through the portal, up (or down) the loop to the target deck, and out onto
 * that deck's aisle — or back onto the forecourt when `toY` is ground level.
 */
export function climbPath(
  start: { x: number; z: number },
  fromY: number,
  toY: number,
): THREE.CatmullRomCurve3 {
  const points: THREE.Vector3[] = []
  const sFrom = Math.max(0, sAtHeight(fromY))
  const sTo = Math.max(0, sAtHeight(toY))
  const ground = fromY < 1

  if (ground) {
    // Lead-in across the apron, in through the portal at grade.
    points.push(new THREE.Vector3(start.x, RAMP_BASE_Y, Math.max(start.z, RAMP.zFront + 3.2)))
    points.push(new THREE.Vector3(PORTAL.x, RAMP_BASE_Y, Math.max(start.z, RAMP.zFront + 3.2)))
  } else {
    // Out of the deck's landing bay, back onto the loop.
    points.push(new THREE.Vector3(start.x, fromY, start.z))
    points.push(new THREE.Vector3(DECK_LANDING.x + 1.6, fromY, RAMP.zFront))
  }

  const span = Math.abs(sTo - sFrom)
  const steps = Math.max(24, Math.ceil((span / LAP) * 34))
  for (let i = 0; i <= steps; i += 1) {
    const k = i / steps
    const s = sFrom + (sTo - sFrom) * k
    const p = loopPointAt(s)
    points.push(new THREE.Vector3(p.x, rampYAt(s), p.z))
  }

  if (toY < 1) {
    // Out of the portal, back onto the forecourt apron.
    points.push(new THREE.Vector3(PORTAL.x, RAMP_BASE_Y, RAMP.zFront + 3.8))
    points.push(new THREE.Vector3(PORTAL.x + 2.8, RAMP_BASE_Y, RAMP.zFront + 7.0))
  } else {
    // East onto the deck's drive aisle.
    points.push(new THREE.Vector3(DECK_LANDING.x + 2.2, toY, DECK_LANDING.z - 0.4))
    points.push(new THREE.Vector3(DECK_LANDING.x - 1.2, toY, DECK_LANDING.z))
  }

  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5)
  curve.arcLengthDivisions = 720
  return curve
}
