import { create } from 'zustand'
import { FLOORS } from '../data/project'
import { PEOPLE, type PersonName, type Walker } from './crowd'
import { insideTower } from './ground'
import { liftDoorOpen, liftNear, type LiftState } from './lifts'
import { play } from './playSim'
import { useSettings } from './settings'
import { chime } from './sound'

/**
 * What the lifts, the ramps and the people say. The browser's own voices read
 * it, so there is no recording to load and nothing is sent anywhere by us. What
 * people say also shows over their heads, for a visitor with the sound off.
 */

type Speaker = 'lift' | PersonName | 'guard'
const WOMEN: Speaker[] = ['lift', 'hijab', 'cardigan', 'jacket']
const FEMALE = /samantha|karen|moira|tessa|veena|fiona|victoria|serena|kate|susan|zira|hazel|heera|aria|jenny|female|google uk english female/i
const MALE = /daniel|rishi|alex|oliver|thomas|arthur|aaron|david|mark|george|ravi|guy|(^|\s)male/i

const can = typeof window !== 'undefined' && 'speechSynthesis' in window

function voiceFor(who: Speaker): SpeechSynthesisVoice | null {
  const all = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
  // Voices on the visitor's own machine first: they need no connection.
  const near = all.filter((v) => v.localService)
  const pool = near.length > 0 ? near : all
  const want = WOMEN.includes(who) ? FEMALE : MALE
  const fit = pool.filter((v) => want.test(v.name))
  const regional = who === 'lift' ? undefined : fit.find((v) => /IN|PK/.test(v.lang))
  return regional ?? fit[0] ?? pool[0] ?? null
}

/** Say it aloud; a new line from anybody replaces the one being spoken. */
export function speak(text: string, who: Speaker = 'lift', wait = false): void {
  const { sound, voice, volume, voiceRate } = useSettings.getState()
  if (!can || !sound || !voice || document.hidden) return
  const line = new SpeechSynthesisUtterance(text)
  line.voice = voiceFor(who)
  line.lang = line.voice?.lang ?? 'en-GB'
  line.rate = voiceRate
  line.volume = Math.min(1, volume * 1.3)
  // The same few voices serve everybody, so pitch tells them apart.
  const i = PEOPLE.indexOf(who as PersonName)
  line.pitch = who === 'lift' ? 1.05 : who === 'guard' ? 0.8 : 0.88 + (i % 4) * 0.09
  if (!wait) window.speechSynthesis.cancel()
  window.speechSynthesis.speak(line)
}

export function hush(): void {
  if (can) window.speechSynthesis.cancel()
  useTalk.setState({ who: null, text: null })
  ride = null
  slope = { y: 0, clock: 0, way: 0, quiet: 0 }
}

export const tryVoice = (): void => speak('Going up. Level twelve.')

/* ---- Lifts and ramps ------------------------------------------------- */

const PLACE: Record<string, string> = { shop: 'Shops', hall: 'Open hall', parking: 'Parking', residence: 'Homes', roof: 'Roof and helipad' }

export function levelName(index: number): string {
  const extra = index === 0 ? 'Lower ground. ' : index === 1 ? 'Ground floor. ' : ''
  return `Level ${index + 1}. ${extra}${PLACE[FLOORS[index].zone]}.`
}

export function announceCall(): void {
  chime(true)
  speak('Please wait. The lift is coming.')
}

/** The lift being listened to: the one ridden, or the one called and waited for. */
let ride: { lift: LiftState; target: number | null; inside: boolean } | null = null
let slope = { y: 0, clock: 0, way: 0, quiet: 0 }

/** Listen to the lifts and the ramps; called every frame while driving or walking. */
export function announce(dt: number): void {
  if (play.mode === 'fly') {
    ride = null
    slope.clock = 0
    slope.way = 0
    return
  }
  if (play.mode === 'walk') {
    slope.clock = 0
    slope.way = 0
    const { index, x, z } = play.place()
    const inside = play.ridingLift()
    const lift = inside ?? (index === null ? null : liftNear(x, z, index))
    if (!lift) {
      ride = null
      return
    }
    if (ride?.lift !== lift) {
      ride = { lift, target: lift.target, inside: inside !== null }
      return
    }
    if (inside && lift.target !== null && ride.target === null) {
      const up = lift.target > lift.level
      chime(up)
      speak(`Doors closing. Going ${up ? 'up' : 'down'}.`)
    } else if (lift.target === null && ride.target !== null) {
      chime(true)
      speak(inside ? `${levelName(lift.level)} Doors opening.` : 'The lift is here. Doors opening.')
    }
    ride.target = lift.target
    ride.inside = inside !== null
    return
  }
  ride = null
  const { y, x, z, speed } = play.car
  slope.quiet = Math.max(0, slope.quiet - dt)
  slope.clock += dt
  if (slope.clock < 0.5) return
  const rate = (y - slope.y) / slope.clock
  const fresh = slope.clock > 0.7
  slope.clock = 0
  slope.y = y
  // Only the ramps of the building, not the underpass.
  const way = fresh || Math.abs(rate) < 0.2 || Math.abs(rate) > 6 || Math.abs(speed) < 0.4 || !insideTower(x, z) ? 0 : Math.sign(rate)
  if (way !== 0 && (way !== slope.way || slope.quiet === 0)) {
    speak(way > 0 ? 'Going up the ramp. Please drive slowly.' : 'Going down the ramp. Please drive slowly.', 'lift', useTalk.getState().who === 'guard')
    slope.way = way
    slope.quiet = 25
  } else if (way !== 0) slope.quiet = Math.max(slope.quiet, 6)
  else if (slope.quiet === 0) slope.way = 0
}

/* ---- People ---------------------------------------------------------- */

export const useTalk = create<{ who: Speaker | null; text: string | null }>(() => ({ who: null, text: null }))
let clear = 0
const turns = new Map<Speaker, number>()

function tell(who: Speaker, lines: string[]): number {
  const n = turns.get(who) ?? PEOPLE.indexOf(who as PersonName) + 1
  turns.set(who, n + 1)
  const text = lines[n % lines.length]
  speak(text, who)
  // Long enough to read, and to be said at the chosen speed.
  const seconds = 2.2 + text.length / (15 * useSettings.getState().voiceRate)
  useTalk.setState({ who, text })
  window.clearTimeout(clear)
  clear = window.setTimeout(() => useTalk.setState({ who: null, text: null }), seconds * 1000)
  return seconds
}

const SAY: Record<string, string[]> = {
  road: ['Hi! How are you?', 'Assalam o alaikum!', 'Hello! Are you here to see the building?', 'Hi! The entrance is just there.'],
  shop: ['Hi! Just looking at the shops.', 'Assalam o alaikum!', 'Hello! The lifts are that way. Follow the green signs.', 'Hi! Nice to meet you.'],
  parking: ['Hi! I am going to my car.', 'Hello! The lifts are by the green sign.', 'Assalam o alaikum! Drive slowly, please.'],
  hall: ['Hi! It is a big floor.', 'Hello! How are you?', 'Assalam o alaikum!'],
  residence: ['Hi! Are you looking at a home here?', 'Assalam o alaikum!', 'Hello! Look out of a window, the view is lovely.'],
  roof: ['Hi! What a view!', 'Assalam o alaikum!', 'Hello! It is breezy up here.'],
}

/** Somebody was clicked: they stop, turn round and answer. */
export function talkTo(w: Walker, outside = false): void {
  const index = outside ? null : play.place().index
  let lines = SAY[index === null ? 'road' : FLOORS[index].zone]
  if (!outside && play.mode === 'drive') lines = ['Hi! After you.', 'Hello! Nice car.', 'Assalam o alaikum! Drive slowly, please.']
  if (w.waiting && index !== null) {
    const lift = liftNear(w.x, w.z, index)
    lines = lift && liftDoorOpen(lift, index) ? ['Hi! The lift is here. After you.'] : lift && lift.target !== null ? ['Hi! The lift is coming.'] : ['Hi! I am waiting for the lift. It is coming.', 'Hello! Press the button, the lift will come.']
  }
  w.talk = tell(w.name, lines)
}

/** Said once, unasked, when the visitor comes up to the entrance. */
export function guardGreets(inCar: boolean): void {
  tell('guard', [inCar ? 'Hello sir! Welcome to Serene Heights. Please go in.' : 'Hello sir! Welcome to Serene Heights.'])
}

export function talkToGuard(): void {
  tell('guard', ['Assalam o alaikum. Cars go in on the right, and out on the left.', 'Hello. Welcome to Serene Heights.', 'Please drive slowly on the ramp.'])
}
