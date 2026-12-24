import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** How this visitor likes to look round: kept on their own device only. */
interface Settings {
  sound: boolean
  /** 0..1 */
  volume: number
  /** On-screen stick and pedals. */
  pads: boolean
  /** How solid they look, 0.15..1. */
  padOpacity: number
  /** Top speed on the road, km/h. */
  topSpeed: number
  /** The microphone in recorded videos. */
  recordVoice: boolean
  /** Facade stone hidden on the visitor's floor, to see the whole view. Not the design. */
  fullView: boolean
  roomLights: boolean
  /** Suggested barriers at the two ramps, with the guard and booth. */
  barriers: boolean
  /** People walking about while driving or on foot. */
  people: boolean
  /** Lift, ramp and people's voices. */
  voice: boolean
  /** How fast they speak, 0.5..1.2. */
  voiceRate: number
  /** Lifts and the self-driving car inside, as a share of full speed, 0.3..1.2. */
  rideSpeed: number
}

export const TOP_SPEEDS = [60, 120, 180]

export const useSettings = create<Settings>()(
  persist((): Settings => ({ sound: true, volume: 0.6, pads: true, padOpacity: 0.45, topSpeed: 120, fullView: false, roomLights: true, barriers: true, people: true, voice: true, voiceRate: 0.75, rideSpeed: 0.6, recordVoice: true }), {
    name: 'serene-heights-settings-v1',
    // The design as drawn is always what a new visit starts with.
    partialize: ({ fullView: _view, roomLights: _lights, ...rest }) => rest,
  }),
)
