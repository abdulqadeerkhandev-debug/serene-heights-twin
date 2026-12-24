import { create } from 'zustand'

/**
 * Time of day on the plot.
 *
 * The sun is placed by the usual solar-position formulas for the site's own
 * latitude and longitude, then turned into the scene's axes with the same
 * rotation `scripts/fetch-osm.mjs` uses for the map. So the side that is lit in
 * the model at 5 pm is the side that is lit in Gulberg at 5 pm. Accurate to
 * about a degree, which is far finer than the shading needs.
 */

const RAD = Math.PI / 180
const LATITUDE = 31.5072619
const LONGITUDE = 74.3382573
/** Pakistan Standard Time, hours ahead of UTC. There is no summer time. */
const ZONE = 5
/** Scene rotation about the plot; keep equal to `theta` in fetch-osm.mjs. */
const THETA = -142.4 * RAD

export type Season = 'today' | 'summer' | 'winter'

export function dayOfYear(season: Season, now = new Date()): number {
  if (season === 'summer') return 172
  if (season === 'winter') return 355
  return Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 86400000)
}

/** Declination in radians and the equation of time in minutes. */
function solar(day: number): { decl: number; eot: number } {
  const g = ((2 * Math.PI) / 365) * (day - 1)
  return {
    decl:
      0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) -
      0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g),
    eot:
      229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)),
  }
}

/** Clock hour at which the sun is highest. */
const noonHour = (eot: number): number => 12 - (4 * (LONGITUDE - ZONE * 15) + eot) / 60

export interface SunPosition {
  /** Degrees above the horizon. */
  altitude: number
  /** Degrees clockwise from north. */
  azimuth: number
  /** Unit vector towards the sun in the scene's axes. */
  dir: [number, number, number]
}

export function sunAt(hour: number, day: number): SunPosition {
  const { decl, eot } = solar(day)
  const h = (hour - noonHour(eot)) * 15 * RAD
  const lat = LATITUDE * RAD
  const up = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(h)
  const east = -Math.cos(decl) * Math.sin(h)
  const north = Math.cos(lat) * Math.sin(decl) - Math.sin(lat) * Math.cos(decl) * Math.cos(h)
  return {
    altitude: Math.asin(up) / RAD,
    azimuth: (Math.atan2(east, north) / RAD + 360) % 360,
    dir: [north * Math.sin(THETA) + east * Math.cos(THETA), up, -(north * Math.cos(THETA) - east * Math.sin(THETA))],
  }
}

/** Sunrise and sunset on the clock, with the usual allowance for refraction. */
export function sunTimes(day: number): { rise: number; set: number } {
  const { decl, eot } = solar(day)
  const lat = LATITUDE * RAD
  const half = Math.acos((Math.sin(-0.833 * RAD) - Math.sin(lat) * Math.sin(decl)) / (Math.cos(lat) * Math.cos(decl))) / RAD / 15
  const noon = noonHour(eot)
  return { rise: noon - half, set: noon + half }
}

export function clock(hour: number): string {
  const m = ((Math.round(hour * 60) % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
export const compass = (azimuth: number): string => POINTS[Math.round(azimuth / 45) % 8]

interface DaylightState {
  hour: number
  season: Season
  playing: boolean
  open: boolean
  setHour: (hour: number) => void
  setSeason: (season: Season) => void
  setPlaying: (playing: boolean) => void
  toggleOpen: () => void
}

/** Held apart from the project store: it is a view setting and is not saved. */
export const useDaylight = create<DaylightState>()((set) => ({
  hour: 15.25,
  season: 'today',
  playing: false,
  open: false,
  setHour: (hour) => set({ hour: ((hour % 24) + 24) % 24, playing: false }),
  setSeason: (season) => set({ season }),
  setPlaying: (playing) => set({ playing }),
  toggleOpen: () => set((state) => ({ open: !state.open })),
}))
