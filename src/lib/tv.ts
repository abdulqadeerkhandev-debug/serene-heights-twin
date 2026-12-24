import { create } from 'zustand'
import { asset } from './assets'
import { TV_SET } from './tvSet'
import { FLOORS, INITIAL_UNITS } from '../data/project'
import { STACK, layoutBays, sheetX, sheetZ, wx, wz } from './towerLayout'

/**
 * The television in every sample home. It plays a 34-second cut of the
 * developer's launch film; one video element serves whichever set is on.
 */

export interface TvSpot {
  unitId: string
  x: number
  y: number
  z: number
  w: number
  h: number
}

/** The screen of the home that this place is in, if any. It faces +z. */
export function tvAt(index: number | null, x: number, z: number): TvSpot | null {
  if (index === null || FLOORS[index].zone !== 'residence') return null
  const fx = sheetX(x)
  const fz = sheetZ(z)
  const bay = layoutBays(STACK[index].floor, INITIAL_UNITS).find(({ rect: r }) => fx > r.x0 && fx < r.x1 && fz > r.z0 && fz < r.z1)
  if (!bay) return null
  const v = (TV_SET.v0 + TV_SET.v1) / 2
  const h = TV_SET.y1 - TV_SET.y0 - 0.05
  return {
    unitId: bay.unit.id,
    x: wx(bay.side === -1 ? bay.rect.x1 - v : bay.rect.x0 + v),
    y: STACK[index].y + (TV_SET.y0 + TV_SET.y1) / 2,
    z: wz(bay.rect.z0 + TV_SET.face) + 0.012,
    w: (h * 16) / 9,
    h,
  }
}

interface TvState {
  /** The home whose set is on. */
  home: string | null
  full: boolean
  /** The browser refused to start with sound. */
  muted: boolean
  failed: boolean
}
export const useTv = create<TvState>(() => ({ home: null, full: false, muted: false, failed: false }))

let video: HTMLVideoElement | null = null

export function tvVideo(): HTMLVideoElement {
  if (video) return video
  video = document.createElement('video')
  video.src = asset('/assets/tv/highlight.mp4')
  video.loop = true
  video.playsInline = true
  video.preload = 'auto'
  parkTv()
  video.addEventListener('error', () => useTv.setState({ failed: true, home: null, full: false }))
  return video
}

/** Out of sight but on the page: a video taken off the page stops playing. */
export function parkTv(): void {
  if (!video) return
  video.className = 'tv-parked'
  document.body.append(video)
}

export function playTv(): void {
  const v = tvVideo()
  v.play().catch((error: unknown) => {
    // Some browsers only start a film silently; the picture matters more.
    if (error instanceof DOMException && error.name === 'NotAllowedError' && !v.muted) {
      v.muted = true
      useTv.setState({ muted: true })
      v.play().catch(() => useTv.setState({ home: null, full: false }))
    }
  })
}

export function tvOn(unitId: string): void {
  const v = tvVideo()
  if (useTv.getState().failed) {
    useTv.setState({ failed: false })
    v.load()
  }
  v.muted = false
  v.currentTime = 0
  useTv.setState({ home: unitId, muted: false })
  playTv()
}

export function tvOff(): void {
  if (!useTv.getState().home) return
  video?.pause()
  useTv.setState({ home: null, full: false })
}
