import { useSyncExternalStore } from 'react'
import { asset } from './assets'

/**
 * Media library.
 *
 * Two kinds of media ship with the gallery:
 *
 *  · **Baked** — files committed under `public/assets/` (or in `src` for the
 *    hero renders). They are part of the build and work for every viewer.
 *  · **Client-supplied** — a video or image the team drops in from the Admin
 *    panel. A `File` is kept in memory and, when it is small enough, in
 *    IndexedDB so it survives a reload on that machine. Nothing is uploaded:
 *    a browser cannot write to the repo, so the admin panel also produces the
 *    exact file name to commit for the change to reach all viewers.
 *
 * A `blob:` URL is page-scoped and dies on reload, which is why the bytes are
 * cached in IndexedDB and re-created on boot.
 */

export type MediaKind = 'video' | 'image'

export interface MediaItem {
  id: string
  title: string
  kind: MediaKind
  /** Resolved URL, or a blob URL for client-supplied media. */
  src: string
  /** Poster frame for video. */
  poster?: string
  /** Where it belongs: hero banner, project page gallery, unit card. */
  slot: MediaSlot
  /** Attribution / provenance line shown under the media. */
  note?: string
  /** True when the file is a client upload held only in this browser. */
  local?: boolean
  /** Natural size once known, for layout stability. */
  width?: number
  height?: number
  /** Optional caption for the gallery. */
  caption?: string
}

export type MediaSlot = 'hero' | 'gallery' | 'tour' | 'unit'

export const MEDIA_STORAGE_KEY = 'serene-heights-media-v1'
const DB_NAME = 'serene-heights-media'
const DB_STORE = 'files'
const MAX_CACHE_BYTES = 64 * 1024 * 1024

/**
 * Committed media. The four renders are the developer's own elevations; the
 * boulevard clip is the drone-style fly-through supplied with them.
 */
export const BAKED_MEDIA: MediaItem[] = [
  {
    id: 'hero-front',
    title: 'Boulevard elevation at dusk',
    kind: 'image',
    src: asset('/assets/home/hero-front.jpg'),
    slot: 'hero',
    note: 'Developer render · boulevard elevation',
  },
  {
    id: 'hero-perspective',
    title: 'Main Boulevard perspective',
    kind: 'image',
    src: asset('/assets/home/hero-perspective.jpg'),
    slot: 'gallery',
    note: 'Developer render · boulevard context',
    caption: 'The 256′ frontage on Gulberg Main Boulevard, with the CBD skyline behind.',
  },
  {
    id: 'hero-brand',
    title: 'Arrival and signage',
    kind: 'image',
    src: asset('/assets/home/hero-brand.jpg'),
    slot: 'gallery',
    note: 'Developer render · entrance',
    caption: 'Level 01 shopfronts, the double-height lobby and the illuminated fascia.',
  },
  {
    id: 'hero-close',
    title: 'Shopfront detail',
    kind: 'image',
    src: asset('/assets/home/hero-close.jpg'),
    slot: 'gallery',
    note: 'Developer render · retail frontage',
    caption: 'Bronze mullions, full-height glazing and the cantilevered retail canopy.',
  },
  {
    id: 'hero-prime',
    title: 'Corner perspective',
    kind: 'image',
    src: asset('/assets/home/hero-prime.jpg'),
    slot: 'gallery',
    note: 'Developer render · corner view',
  },
]

export const VIDEO_TARGETS: Record<MediaSlot, string> = {
  hero: 'public/assets/media/hero.mp4',
  tour: 'public/assets/media/tour.mp4',
  gallery: 'public/assets/media/gallery.mp4',
  unit: 'public/assets/media/unit.mp4',
}

/**
 * Files the team can commit to publish a clip or still for every viewer.
 * On boot each slot is probed once; a file that is present is listed in the
 * gallery like any other render. Missing files are ignored (a static host may
 * answer with an HTML fallback, so the content type is checked, not just 200).
 */
const COMMITTED_CANDIDATES: Array<{ slot: MediaSlot; kind: MediaKind; title: string; note: string }> = [
  { slot: 'hero', kind: 'video', title: 'Hero film', note: 'Client video · committed under public/assets/media/hero.mp4' },
  { slot: 'tour', kind: 'video', title: 'Drone tour of the boulevard', note: 'Client video · committed under public/assets/media/tour.mp4' },
  { slot: 'gallery', kind: 'video', title: 'Project film', note: 'Client video · committed under public/assets/media/gallery.mp4' },
  { slot: 'hero', kind: 'image', title: 'Hero still', note: 'Client image · committed under public/assets/media/hero.jpg' },
  { slot: 'gallery', kind: 'image', title: 'Gallery still', note: 'Client image · committed under public/assets/media/gallery.jpg' },
]

async function probeCommitted(): Promise<MediaItem[]> {
  const found: MediaItem[] = []
  await Promise.all(
    COMMITTED_CANDIDATES.map(async (candidate) => {
      const ext = candidate.kind === 'video' ? 'mp4' : 'jpg'
      const path = `assets/media/${candidate.slot}.${ext}`
      const src = asset(`/${path}`)
      try {
        const response = await fetch(src, { method: 'HEAD', cache: 'no-store' })
        const type = (response.headers.get('content-type') ?? '').toLowerCase()
        if (!response.ok || !type.startsWith(`${candidate.kind}/`)) return
        found.push({
          id: `committed-${candidate.slot}-${candidate.kind}`,
          title: candidate.title,
          kind: candidate.kind,
          src,
          slot: candidate.slot,
          note: candidate.note,
        })
      } catch {
        // Offline or blocked: the baked renders still show.
      }
    }),
  )
  // Keep a stable order regardless of which probe answered first.
  return COMMITTED_CANDIDATES.map((candidate) =>
    found.find((item) => item.id === `committed-${candidate.slot}-${candidate.kind}`),
  ).filter(Boolean) as MediaItem[]
}

interface LocalMediaRecord {
  id: string
  title: string
  kind: MediaKind
  slot: MediaSlot
  blob: Blob
  posterBlob?: Blob
  note?: string
  addedAt: number
}

/* ------------------------------------------------------------------ */
/* Tiny external store so the header, hero and admin all stay in sync  */
/* ------------------------------------------------------------------ */

interface MediaState {
  local: LocalMediaRecord[]
  /** Files found at the documented commit paths under public/assets/media/. */
  committed: MediaItem[]
  /** Resolved blob URLs, keyed by record id. */
  urls: Record<string, string>
  ready: boolean
}

let state: MediaState = { local: [], committed: [], urls: {}, ready: false }
const listeners = new Set<() => void>()

function emit(next: Partial<MediaState>) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

export function subscribeMedia(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getMediaState(): MediaState {
  return state
}

export function useMediaState(): MediaState {
  return useSyncExternalStore(subscribeMedia, getMediaState, getMediaState)
}

/* ------------------------------------------------------------------ */
/* IndexedDB cache                                                     */
/* ------------------------------------------------------------------ */

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null)
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
  })
}

async function putRecord(record: LocalMediaRecord): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(DB_STORE, 'readwrite')
    tx.objectStore(DB_STORE).put(record)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
    tx.onabort = () => resolve()
  })
  db.close()
}

async function allRecords(): Promise<LocalMediaRecord[]> {
  const db = await openDb()
  if (!db) return []
  const records = await new Promise<LocalMediaRecord[]>((resolve) => {
    const tx = db.transaction(DB_STORE, 'readonly')
    const request = tx.objectStore(DB_STORE).getAll()
    request.onsuccess = () => resolve((request.result as LocalMediaRecord[]) ?? [])
    request.onerror = () => resolve([])
  })
  db.close()
  return records
}

async function deleteRecord(id: string): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    const tx = db.transaction(DB_STORE, 'readwrite')
    tx.objectStore(DB_STORE).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => resolve()
  })
  db.close()
}

/** Load cached client media on boot and re-create blob URLs. */
export async function initMedia(): Promise<void> {
  const records = await allRecords()
  const urls: Record<string, string> = {}
  for (const record of records) {
    urls[record.id] = URL.createObjectURL(record.blob)
    if (record.posterBlob) urls[`${record.id}:poster`] = URL.createObjectURL(record.posterBlob)
  }
  emit({ local: records.sort((a, b) => b.addedAt - a.addedAt), urls, ready: true })
  // Committed media is probed after the local cache is live so the gallery
  // never waits on the network to show what the browser already holds.
  const committed = await probeCommitted()
  emit({ committed })
}

export interface AddMediaInput {
  file: File
  title: string
  slot: MediaSlot
  kind: MediaKind
  note?: string
}

/**
 * Add a client-supplied video or image. Oversized files are accepted for this
 * session only (blob URL in memory) with a clear warning, because caching a
 * multi-gigabyte film in IndexedDB would freeze the browser.
 */
export async function addLocalMedia(input: AddMediaInput): Promise<{ item: MediaItem; cached: boolean }> {
  const id = `local-${Date.now().toString(36)}`
  const src = URL.createObjectURL(input.file)
  const record: LocalMediaRecord = {
    id,
    title: input.title.trim() || input.file.name,
    kind: input.kind,
    slot: input.slot,
    blob: input.file,
    note: input.note,
    addedAt: Date.now(),
  }
  const urls = { ...state.urls, [id]: src }
  const cached = input.file.size <= MAX_CACHE_BYTES
  if (cached) {
    await putRecord(record)
  }
  emit({ local: cacheIfSmall(cached, record, state.local), urls })
  return {
    item: {
      id,
      title: record.title,
      kind: record.kind,
      slot: record.slot,
      src,
      note: record.note,
      local: true,
    },
    cached,
  }
}

function cacheIfSmall(cached: boolean, record: LocalMediaRecord, list: LocalMediaRecord[]): LocalMediaRecord[] {
  if (!cached) return list
  return [record, ...list.filter((item) => item.id !== record.id)]
}

export async function removeLocalMedia(id: string): Promise<void> {
  const url = state.urls[id]
  if (url) URL.revokeObjectURL(url)
  const poster = state.urls[`${id}:poster`]
  if (poster) URL.revokeObjectURL(poster)
  const urls = { ...state.urls }
  delete urls[id]
  delete urls[`${id}:poster`]
  emit({ local: state.local.filter((item) => item.id !== id), urls })
  await deleteRecord(id)
}

/**
 * Persisted pointer so a chosen hero video is remembered per browser even when
 * the file itself is too large to cache. Matches `local:<id>` entries.
 */
export const SELECTED_MEDIA_KEY = 'serene-heights-media-selected-v1'

function readSelected(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(SELECTED_MEDIA_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function selectedMedia(): Record<string, string> {
  return readSelected()
}

export function setSelectedMedia(slot: MediaSlot, id: string | null): void {
  const current = readSelected()
  if (id) current[slot] = id
  else delete current[slot]
  try {
    window.localStorage.setItem(SELECTED_MEDIA_KEY, JSON.stringify(current))
  } catch {
    // Private mode: selection stays for this session only.
  }
  listeners.forEach((listener) => listener())
}

/* ------------------------------------------------------------------ */
/* Resolution helpers                                                  */
/* ------------------------------------------------------------------ */

/** Every item, committed first, then client media newest-first. */
export function allMedia(mediaState: MediaState = state): MediaItem[] {
  const local: MediaItem[] = mediaState.local
    .map((record) => ({
      id: record.id,
      title: record.title,
      kind: record.kind,
      slot: record.slot,
      src: mediaState.urls[record.id] ?? '',
      poster: mediaState.urls[`${record.id}:poster`],
      note: record.note,
      local: true,
    }))
    .filter((item) => item.src)
  return [...local, ...mediaState.committed, ...BAKED_MEDIA]
}

/** Media for a slot, honouring an explicit selection, else the first committed item. */
export function mediaForSlot(slot: MediaSlot, mediaState: MediaState = state): MediaItem[] {
  const selected = readSelected()[slot]
  const pool = allMedia(mediaState).filter((item) => item.slot === slot)
  if (selected) {
    const chosen = pool.find((item) => item.id === selected)
    if (chosen) return [chosen, ...pool.filter((item) => item.id !== selected)]
  }
  return pool
}

export function heroMedia(mediaState: MediaState = state): MediaItem | undefined {
  return mediaForSlot('hero', mediaState)[0]
}

/** Gallery images for the project page; excludes the hero to avoid repetition. */
export function galleryMedia(mediaState: MediaState = state): MediaItem[] {
  const hero = heroMedia(mediaState)
  return allMedia(mediaState).filter(
    (item) => item.kind === 'image' && item.slot !== 'hero' && item.id !== hero?.id,
  )
}

/* ------------------------------------------------------------------ */
/* Upload validation                                                   */
/* ------------------------------------------------------------------ */

export const ACCEPTED_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v']
export const ACCEPTED_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
export const MAX_SESSION_BYTES = 600 * 1024 * 1024

export interface MediaValidation {
  ok: boolean
  kind?: MediaKind
  message?: string
}

export function validateMediaFile(file: File): MediaValidation {
  const type = file.type.toLowerCase()
  const isVideo = ACCEPTED_VIDEO.includes(type) || /\.(mp4|webm|mov|m4v)$/i.test(file.name)
  const isImage = ACCEPTED_IMAGE.includes(type) || /\.(jpe?g|png|webp|avif)$/i.test(file.name)
  if (!isVideo && !isImage) {
    return { ok: false, message: 'Use an MP4/WebM/MOV video or a JPG/PNG/WebP image.' }
  }
  if (file.size > MAX_SESSION_BYTES) {
    return { ok: false, message: `That file is ${(file.size / 1024 / 1024).toFixed(0)} MB — the browser can play it, but pick one under 600 MB.` }
  }
  return { ok: true, kind: isVideo ? 'video' : 'image' }
}

/** Human-readable size for the admin list. */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

/**
 * Where a committed copy must live for every viewer to get it. The admin panel
 * shows this so a client upload can be handed to whoever maintains the repo.
 */
export function commitPathFor(slot: MediaSlot, kind: MediaKind): string {
  const ext = kind === 'video' ? 'mp4' : 'jpg'
  return `public/assets/media/${slot}.${ext}`
}

/** Announce a media change on the Nexora event bus (no-op if bridge is absent). */
export function announceMediaChange(item: MediaItem, action: 'added' | 'removed' | 'selected') {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(
      new CustomEvent('serene:media', {
        detail: { action, id: item.id, kind: item.kind, slot: item.slot, local: Boolean(item.local) },
      }),
    )
  } catch {
    // Non-fatal.
  }
}

/** Convenience: is any tour video available for the "drive" button. */
export function hasTourVideo(): boolean {
  return mediaForSlot('tour').some((item) => item.kind === 'video')
}
