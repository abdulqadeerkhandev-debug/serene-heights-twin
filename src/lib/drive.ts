import { useSyncExternalStore } from 'react'

/**
 * HUD state for driving and walking.
 *
 * The 3D loop runs at 60 fps; the overlay only needs a handful of values a few
 * times a second, so they live in this tiny external store instead of the main
 * project store (which would re-render the whole app every frame).
 */

export interface DriveHudState {
  mode: 'drive' | 'walk' | 'fly'
  /** km/h, absolute value. */
  speed: number
  /** Floor id the visitor is on, or null outside the tower. */
  levelId: string | null
  /** What can be done here, or what just happened. */
  prompt: string | null
  camera: 'chase' | 'bonnet'
  /** The car is driving itself to a deck. */
  auto: boolean
  /** Headlights are on. */
  lights: boolean
  /** Beside a lift, or inside one. */
  lift: { name: string; inside: boolean; moving: boolean; stops: number[]; level: number } | null
  /** On foot and close enough to get into the car. */
  nearCar: boolean
  /** On foot beside the helicopter. */
  nearHeli: boolean
  /** Flying: metres above the road, and whether it stands on the pad. */
  height: number
  landed: boolean
  /** The unit alongside or around the visitor. */
  unitId: string | null
  /** In a sample home with a television. */
  tv: boolean
  /** Where the car stands: a floor id, 'road', or null when it has not been driven. */
  carAt: string | null
}

const INITIAL: DriveHudState = {
  mode: 'drive',
  speed: 0,
  levelId: null,
  prompt: null,
  camera: 'chase',
  auto: false,
  lights: false,
  lift: null,
  nearCar: false,
  nearHeli: false,
  height: 0,
  landed: true,
  unitId: null,
  tv: false,
  carAt: null,
}

let state: DriveHudState = INITIAL
const listeners = new Set<() => void>()

export function getDriveHud(): DriveHudState {
  return state
}

const same = (a: unknown, b: unknown): boolean => a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b))

export function setDriveHud(patch: Partial<DriveHudState>): void {
  const changed = (Object.keys(patch) as Array<keyof DriveHudState>).some((key) => !same(state[key], patch[key]))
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

/** Keyboard and on-screen button input, read by the movement loop. */
export const driveInput = {
  forward: false,
  back: false,
  left: false,
  right: false,
  brake: false,
  run: false,
  /** On foot: turn instead of side-step. */
  turnLeft: false,
  turnRight: false,
  /** On-screen stick, -1..1: right and forward are positive. */
  stickX: 0,
  stickY: 0,
}

export function releaseDriveInput(): void {
  for (const key of Object.keys(driveInput) as Array<keyof typeof driveInput>) {
    if (key === 'stickX' || key === 'stickY') driveInput[key] = 0
    else driveInput[key] = false
  }
}

/** What the next session should start as: in the car, or on foot at a level. */
export const playRequest: { mode: 'drive' | 'walk' | 'resume' | 'fly'; levelIndex: number | null; unitId: string | null } = {
  mode: 'drive',
  levelIndex: null,
  unitId: null,
}

/** One-shot commands from the HUD and the keyboard. */
export type DriveCommand = 'lift' | 'liftDown' | 'camera' | 'reset' | 'seat' | 'restart' | 'exit' | 'toLifts' | 'toWindow' | 'lights' | 'tv' | 'resume' | { ride: number }

type CommandHandler = (command: DriveCommand) => void
let handler: CommandHandler | null = null

/** The movement loop registers itself as the single command consumer. */
export function setDriveCommandHandler(next: CommandHandler | null): void {
  handler = next
}

/** False when no drive is running to take the command. */
export function sendDriveCommand(command: DriveCommand): boolean {
  handler?.(command)
  return handler !== null
}

export const DRIVE_KEYS: Array<{ keys: string[]; label: string }> = [
  { keys: ['W', '↑'], label: 'Accelerate' },
  { keys: ['S', '↓'], label: 'Brake / reverse' },
  { keys: ['A', 'D', '←', '→'], label: 'Steer' },
  { keys: ['Space'], label: 'Handbrake' },
  { keys: ['F'], label: 'Get out and walk' },
  { keys: ['E'], label: 'Drive me up to the next deck' },
  { keys: ['Q'], label: 'Drive me down' },
  { keys: ['B'], label: 'Horn' },
  { keys: ['Mouse'], label: 'Drag to look round, wheel to zoom' },
  { keys: ['L'], label: 'Headlights on or off' },
  { keys: ['C'], label: 'Chase / bonnet camera' },
  { keys: ['R'], label: 'Move car to a clear spot' },
  { keys: ['Esc'], label: 'Get out (inside), or end the drive' },
]

export const FLY_KEYS: Array<{ keys: string[]; label: string }> = [
  { keys: ['Space'], label: 'Up, and take off' },
  { keys: ['Shift'], label: 'Down, and land on the helipad' },
  { keys: ['W', 'S'], label: 'Forward and back' },
  { keys: ['A', 'D', '←', '→'], label: 'Turn' },
  { keys: ['R'], label: 'Fly me back to the helipad' },
  { keys: ['F'], label: 'Get out, once landed' },
  { keys: ['C'], label: 'Outside / nose camera' },
  { keys: ['L'], label: 'Landing light on or off' },
  { keys: ['Mouse'], label: 'Drag to look round, wheel to zoom' },
  { keys: ['Esc'], label: 'Get out (landed), or end the flight' },
]

export const WALK_KEYS: Array<{ keys: string[]; label: string }> = [
  { keys: ['W', 'S'], label: 'Walk' },
  { keys: ['A', 'D'], label: 'Side-step' },
  { keys: ['←', '→'], label: 'Turn (or drag the view)' },
  { keys: ['Shift'], label: 'Walk faster' },
  { keys: ['Mouse'], label: 'Drag to look, wheel to zoom' },
  { keys: ['E'], label: 'Call the lift' },
  { keys: ['T'], label: 'Television on or off, in a home' },
  { keys: ['F'], label: 'Get into your car, or the helicopter on the roof' },
  { keys: ['V'], label: 'Continue the drive from any floor' },
  { keys: ['Esc'], label: 'Exit' },
]
