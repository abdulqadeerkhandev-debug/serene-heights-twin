import { create } from 'zustand'
import { FLOORS } from '../data/project'
import { useProjectStore } from '../store/useProjectStore'
import { floorAvailability, unitTone } from './availability'
import { useDaylight } from './daylight'
import { driveInput, sendDriveCommand } from './drive'
import { play } from './playSim'
import { useTv } from './tv'

/**
 * The guided tour: the gallery shows itself, one place after another, with a
 * line or two about each. It uses the same actions as the buttons do, so
 * whatever it shows, the visitor can go on and do by hand.
 */

export interface TourStep {
  title: string
  text: string | (() => string)
  seconds: number
  enter: () => void
  /** Things that happen part-way through: seconds in, and what to do. */
  later?: Array<[number, () => void]>
  /** Ends if the visitor leaves the walk or the drive. */
  playing?: boolean
  /** Look slowly round, radians a second, or sway from side to side. */
  pan?: number
  sway?: number
}

const store = () => useProjectStore.getState()
const count = (zone: string): number => FLOORS.filter((f) => f.zone === zone).reduce((n, f) => n + f.unitIds.length, 0)
const orbit = (then: () => void) => {
  if (store().driveMode) store().stopDrive()
  then()
}

/** A home the public may see as available, high up and with a good view. */
function sampleHome(): { floorId: string; unitId: string } | null {
  const { units } = store()
  const free = (id: string): boolean => Boolean(units[id]) && unitTone(units[id], false).label === 'Available'
  const homes = FLOORS.filter((f) => f.zone === 'residence').reverse()
  for (const only of [true, false]) {
    for (const floor of homes) {
      const unitId = floor.unitIds.find((id) => units[id] && (!only || free(id)))
      if (unitId) return { floorId: floor.id, unitId }
    }
  }
  return null
}

export const TOUR: TourStep[] = [
  {
    title: 'Serene Heights, Main Boulevard, Gulberg III',
    text: () => `${FLOORS.length} levels on the supplied drawings: ${count('shop')} shops at the bottom, parking in the middle and ${count('residence')} homes at the top.`,
    seconds: 10,
    enter: () => orbit(() => store().showWhole()),
  },
  {
    title: 'The front',
    text: 'The entrance faces the boulevard, between Liberty Roundabout and the CBD underpass.',
    seconds: 9,
    enter: () => orbit(() => store().focusFront()),
  },
  {
    title: 'Driving in',
    text: 'From the service road, up the right-hand ramp past the suggested barrier and guard. Cars leave on the left.',
    seconds: 22,
    playing: true,
    enter: () => store().startDrive(),
    later: [[1.6, () => sendDriveCommand('lift')]],
  },
  {
    title: 'The shops',
    text: () => {
      const { units } = store()
      const free = FLOORS.filter((f) => f.zone === 'shop').reduce((n, f) => n + floorAvailability(f, units, false).available, 0)
      return `Seven shopping floors, joined by lifts and stairs. ${free} of ${count('shop')} shops show as available in this demo.`
    },
    seconds: 12,
    playing: true,
    pan: 0.2,
    enter: () => store().startWalk('l02'),
  },
  {
    title: 'Parking inside the building',
    text: 'Five parking decks, reached by the ramp. The lifts are beside every deck.',
    seconds: 10,
    playing: true,
    pan: 0.17,
    enter: () => store().startWalk('l10'),
  },
  {
    title: 'A home at sunset',
    text: 'The view from a sample home. Change the time of day and the light changes with the real sun over Lahore.',
    seconds: 13,
    playing: true,
    sway: 0.14,
    enter: () => {
      const home = sampleHome()
      if (home) store().startWalk(home.floorId, home.unitId)
      useDaylight.getState().setHour(17)
    },
    later: [[0.3, () => sendDriveCommand('toWindow')]],
  },
  {
    title: 'Turn on the television',
    text: 'Every sample home has one. It plays a short cut of the launch film, and Full screen fills your display.',
    seconds: 17,
    playing: true,
    enter: () => {
      if (store().driveMode && FLOORS[play.place().index ?? 0].zone === 'residence') return
      const home = sampleHome()
      if (home) store().startWalk(home.floorId, home.unitId)
    },
    later: [
      [1.2, () => {
        if (!useTv.getState().home) sendDriveCommand('tv')
      }],
    ],
  },
  {
    title: 'The roof',
    text: 'The helipad and rooftop, as the drawings and the launch film show them. Press Fly later to take the helicopter up yourself.',
    seconds: 10,
    enter: () => orbit(() => store().viewFloor('l24')),
  },
  {
    title: 'Now it is your turn',
    text: 'Click any floor to open it, walk into any shop or home, or leave your number and the sales team will call.',
    seconds: 14,
    enter: () => orbit(() => store().showWhole()),
  },
]

interface TourState {
  /** Null when no tour is running. */
  step: number | null
  /** Seconds into the step. */
  at: number
  paused: boolean
}
export const useTour = create<TourState>(() => ({ step: null, at: 0, paused: false }))

let before: { hour: number; pure: boolean } | null = null

export function goTo(step: number): void {
  if (step < 0) return
  if (step >= TOUR.length) {
    endTour()
    return
  }
  useTour.setState({ step, at: 0, paused: false })
  if (store().selectedFloorId) store().clearFloor()
  if (before && step !== 5 && step !== 6) useDaylight.getState().setHour(before.hour)
  TOUR[step].enter()
}

export function startTour(): void {
  before = { hour: useDaylight.getState().hour, pure: store().pureView }
  store().clearFloor()
  store().clearReveal()
  useProjectStore.setState({ stageView: '3d', availabilityOpen: false, revealOpen: false })
  store().setPureView(true)
  goTo(0)
}

/** Stops where it is: somebody who wants to look round a home stays in it. */
export function endTour(): void {
  if (useTour.getState().step === null) return
  useTour.setState({ step: null, at: 0, paused: false })
  if (before) {
    store().setPureView(before.pure)
    if (!store().driveMode) useDaylight.getState().setHour(before.hour)
  }
  before = null
}

/** One frame of the tour. */
export function tickTour(dt: number): void {
  const { step, at, paused } = useTour.getState()
  if (step === null || paused) return
  const s = TOUR[step]
  const now = at + dt
  if (s.playing && now > 1 && !store().driveMode) {
    endTour()
    return
  }
  const { stickX, stickY, ...keys } = driveInput
  if (s.playing && (stickX || stickY || Object.values(keys).some(Boolean))) {
    // The visitor has taken over; the tour waits.
    useTour.setState({ paused: true })
    return
  }
  // The film holds the tour while it fills the screen.
  if (useTv.getState().full) return
  for (const [when, act] of s.later ?? []) if (at < when && now >= when) act()
  if (s.playing && play.mode === 'walk' && now > 1.4) {
    if (s.pan) play.person.yaw += s.pan * dt
    if (s.sway) play.person.yaw += Math.cos((now - 1.4) * 0.6) * s.sway * 0.6 * dt
  }
  if (now >= s.seconds) goTo(step + 1)
  else useTour.setState({ at: now })
}
