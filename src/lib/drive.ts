import { useSyncExternalStore } from 'react'

/**
 * HUD state for the vehicle walkthrough.
 *
 * The 3D loop runs at 60 fps; the overlay only needs a handful of values a few
 * times a second, so they live in this tiny external store instead of the main
 * project store (which would re-render the whole app every frame).
 */

export interface DriveHudState {
  /** km/h, absolute value. */
  speed: number
  /** Floor id the car is on, or null while on the boulevard. */
  levelId: string | null
  /** Contextual prompt, e.g. "Press E — take the lift to L08". */
  prompt: string | null
  /** Camera: behind the car, or from the bonnet. */
  camera: 'chase' | 'bonnet'
  /** True while the lift is moving between levels. */
  lifting: boolean
  /** True when the car is in the lift zone and the lift can be called. */
  inLift: boolean
  /** Heading in degrees, 0 = towards the Kalma Chowk end (+x). */
  heading: number
}

const INITIAL: DriveHudState = {
  speed: 0,
  levelId: null,
  prompt: null,
  camera: 'chase',
  lifting: false,
  inLift: false,
  heading: 0,
}

let state: DriveHudState = INITIAL
const listeners = new Set<() => void>()

export function getDriveHud(): DriveHudState {
  return state
}

export function setDriveHud(patch: Partial<DriveHudState>): void {
  let changed = false
  for (const key of Object.keys(patch) as Array<keyof DriveHudState>) {
    if (state[key] !== patch[key]) {
      changed = true
      break
    }
  }
  if (!changed) return
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

export function resetDriveHud(): void {
  state = INITIAL
  listeners.forEach((listener) => listener())
}

export function subscribeDriveHud(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useDriveHud(): DriveHudState {
  return useSyncExternalStore(subscribeDriveHud, getDriveHud, getDriveHud)
}

/** Touch / on-screen button input, read by the physics loop. */
export const driveInput = {
  forward: false,
  back: false,
  left: false,
  right: false,
  brake: false,
}

/** One-shot commands from the HUD (lift call, camera toggle, reset). */
export type DriveCommand = 'lift' | 'liftDown' | 'camera' | 'reset'

type CommandHandler = (command: DriveCommand) => void
let handler: CommandHandler | null = null

/** The vehicle loop registers itself as the single command consumer. */
export function setDriveCommandHandler(next: CommandHandler | null): void {
  handler = next
}

export function sendDriveCommand(command: DriveCommand): void {
  handler?.(command)
}

/** Keyboard help shown in the HUD. */
export const DRIVE_KEYS: Array<{ keys: string[]; label: string }> = [
  { keys: ['W', '↑'], label: 'Accelerate' },
  { keys: ['S', '↓'], label: 'Brake / reverse' },
  { keys: ['A', 'D', '←', '→'], label: 'Steer' },
  { keys: ['Space'], label: 'Handbrake' },
  { keys: ['E'], label: 'Ramp up one deck' },
  { keys: ['Q'], label: 'Ramp down one deck' },
  { keys: ['C'], label: 'Chase / bonnet camera' },
  { keys: ['Esc'], label: 'Exit drive' },
]
