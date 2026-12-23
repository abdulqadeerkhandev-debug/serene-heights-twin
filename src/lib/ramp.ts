import * as THREE from 'three'
import { DECK_LANDING, LAP, PORTAL, RAMP_BASE_Y, loopPointAt, rampYAt, sAtHeight } from './rampLayout'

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

  // Where the path swings across the portal to leave the ramp and head into
  // the west-wall door. It sits on lane B just north of the door's centre line,
  // so the car crosses the wall at the middle of the opening (the door spans
  // z 5.6 … 10.6; the portal itself is at its north jamb, z 10.5).
  const doorX = PORTAL.x + 0.3
  const doorZ = DECK_LANDING.z + 0.25

  if (ground) {
    // Lead-in across the apron on lane B, the lane the portal opens from.
    // The apron is flat all the way up to the forecourt, so the car simply
    // swings onto the lane line and rolls south into the portal.
    points.push(new THREE.Vector3(start.x, RAMP_BASE_Y, start.z))
    points.push(new THREE.Vector3(PORTAL.x, RAMP_BASE_Y, start.z))
  } else {
    // Out of the landing bay, through the door, onto the portal.
    points.push(new THREE.Vector3(start.x, fromY, start.z))
    points.push(new THREE.Vector3(doorX, fromY, doorZ))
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
    points.push(new THREE.Vector3(PORTAL.x, RAMP_BASE_Y, DECK_LANDING.z + 5.6))
    points.push(new THREE.Vector3(PORTAL.x + 2.6, RAMP_BASE_Y, DECK_LANDING.z + 10.0))
  } else {
    // Off the portal, through the door's centre line, and stop in the landing
    // bay facing east along the deck's drive aisle.
    points.push(new THREE.Vector3(doorX, toY, doorZ))
    points.push(new THREE.Vector3(DECK_LANDING.x - 4.4, toY, DECK_LANDING.z + 0.3))
    points.push(new THREE.Vector3(DECK_LANDING.x - 1.2, toY, DECK_LANDING.z))
  }

  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.5)
  curve.arcLengthDivisions = 720
  return curve
}
