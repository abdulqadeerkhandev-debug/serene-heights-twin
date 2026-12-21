import { useEffect, useRef, useState } from 'react'
import { Film, ImagePlus, Play, Trash2, Upload, X } from 'lucide-react'
import {
  ACCEPTED_IMAGE,
  ACCEPTED_VIDEO,
  addLocalMedia,
  allMedia,
  formatBytes,
  galleryMedia,
  mediaForSlot,
  removeLocalMedia,
  setSelectedMedia,
  useMediaState,
  validateMediaFile,
  type MediaItem,
  type MediaSlot,
} from '../lib/media'
import { useTenant } from '../lib/tenant'

/**
 * Project media: the developer's renders and any video or image the team adds.
 *
 * Baked renders come from the repo. Client uploads stay in this browser
 * (IndexedDB for files up to 64 MB, otherwise the current session only) —
 * a static site cannot write to GitHub from the browser, so the panel tells
 * the team exactly which file to commit to publish an upload for everyone.
 */

function MediaTile({ item, onPlay }: { item: MediaItem; onPlay?: (item: MediaItem) => void }) {
  if (item.kind === 'video') {
    return (
      <button type="button" className="media-tile media-tile--video" onClick={() => onPlay?.(item)}>
        <video src={item.src} poster={item.poster} muted playsInline preload="metadata" />
        <span className="media-tile__play" aria-hidden="true">
          <Play size={18} />
        </span>
        <span className="media-tile__caption">
          <strong>{item.title}</strong>
          {item.note && <em>{item.note}</em>}
        </span>
      </button>
    )
  }
  return (
    <figure className="media-tile">
      <img src={item.src} alt={item.title} loading="lazy" />
      <figcaption className="media-tile__caption">
        <strong>{item.title}</strong>
        {item.note && <em>{item.note}</em>}
      </figcaption>
    </figure>
  )
}

function UploadPanel({ onClose }: { onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [slot, setSlot] = useState<MediaSlot>('gallery')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const state = useMediaState()

  const onPick = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setNote(null)
    const check = validateMediaFile(file)
    if (!check.ok || !check.kind) {
      setError(check.message ?? 'Unsupported file.')
      return
    }
    setBusy(true)
    try {
      const result = await addLocalMedia({
        file,
        title: title.trim() || file.name.replace(/\.[^.]+$/, ''),
        slot,
        kind: check.kind,
        note: `${file.name} · ${formatBytes(file.size)}${check.kind === 'video' ? ' · client video' : ' · client image'}`,
      })
      setTitle('')
      if (inputRef.current) inputRef.current.value = ''
      setNote(
        result.cached
          ? 'Added to this browser. Export it to the repo to publish for every viewer.'
          : 'File is over 64 MB, so it plays for this session only. For every viewer, commit it under public/assets/media/.',
      )
    } catch {
      setError('Could not read that file in this browser.')
    }
    setBusy(false)
  }

  const local = allMedia(state).filter((item) => item.local)

  return (
    <div className="media-upload glass-panel">
      <header className="media-upload__head">
        <div>
          <p className="eyebrow eyebrow--gold">
            <Upload size={12} /> Add project media
          </p>
          <h3>Upload a video or image</h3>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close upload panel">
          <X size={16} />
        </button>
      </header>
      <div className="media-upload__grid">
        <label>
          Title (optional)
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Drone tour of the boulevard" />
        </label>
        <label>
          Show under
          <select value={slot} onChange={(event) => setSlot(event.target.value as MediaSlot)}>
            <option value="gallery">Project gallery</option>
            <option value="tour">3D explorer banner (video)</option>
            <option value="hero">Project page hero</option>
          </select>
        </label>
      </div>
      <div className="media-upload__pick">
        <label className="btn btn--gold btn--sm">
          <ImagePlus size={13} /> {busy ? 'Reading…' : 'Choose video or image'}
          <input
            ref={inputRef}
            type="file"
            accept={[...ACCEPTED_VIDEO, ...ACCEPTED_IMAGE].join(',')}
            onChange={(event) => void onPick(event.target.files?.[0])}
            hidden
          />
        </label>
        <span className="media-upload__hint">MP4, WebM, MOV, JPG, PNG or WebP · up to 600 MB</span>
      </div>
      {error && <p className="media-upload__error">{error}</p>}
      {note && <p className="media-upload__note">{note}</p>}

      {local.length > 0 && (
        <ul className="media-upload__list">
          {local.map((item) => (
            <li key={item.id}>
              <span>
                {item.kind === 'video' ? <Film size={13} /> : <ImagePlus size={13} />}
                <strong>{item.title}</strong>
                <em>{item.slot}</em>
              </span>
              <span className="media-upload__actions">
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSelectedMedia(item.slot, item.id)}>
                  Use for {item.slot}
                </button>
                <button type="button" className="icon-btn" onClick={() => void removeLocalMedia(item.id)} aria-label={`Remove ${item.title}`}>
                  <Trash2 size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <p className="media-upload__foot">
        Nothing is uploaded to a server. To publish a video for every viewer, commit the file as{' '}
        <code>public/assets/media/tour.mp4</code> (or <code>hero.mp4</code>, <code>gallery.mp4</code>) and push to{' '}
        <code>main</code> — the gallery picks it up automatically.
      </p>
    </div>
  )
}

export function MediaGallery() {
  const tenant = useTenant()
  const state = useMediaState()
  const [uploadOpen, setUploadOpen] = useState(false)
  const [playing, setPlaying] = useState<MediaItem | null>(null)

  useEffect(() => {
    if (!playing) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPlaying(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playing])

  const images = galleryMedia(state)
  // Committed client stills (public/assets/media/gallery.jpg) sit with the renders.
  const videos = mediaForSlot('tour', state).concat(mediaForSlot('gallery', state).filter((item) => item.kind === 'video'))
  const hero = mediaForSlot('hero', state)[0]
  const committedCount = state.committed.length
  const seen = new Set<string>()
  const uniqueVideos = videos.filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)))

  return (
    <section className="content-section media-section" aria-label="Project media">
      <div className="section-intro">
        <div>
          <p className="eyebrow eyebrow--gold">
            <Film size={12} /> Gallery
          </p>
          <h2>Renders, video and the view from the boulevard.</h2>
        </div>
        <p>
          Developer renders of the elevation and arrival. Client-supplied video and images can be added here
          without a rebuild — the panel shows how to publish them for every viewer.
        </p>
      </div>

      {tenant.features.media && (
        <div className="media-toolbar">
          <button type="button" className="btn btn--gold btn--sm" onClick={() => setUploadOpen((open) => !open)}>
            <Upload size={13} /> {uploadOpen ? 'Close upload' : 'Upload video / image'}
          </button>
          <span className="media-toolbar__hint">
            {committedCount > 0 && `${committedCount} committed media file${committedCount === 1 ? '' : 's'} live`}
            {committedCount > 0 && state.local.length > 0 && ' · '}
            {state.local.length > 0
              ? `${state.local.length} client item${state.local.length === 1 ? '' : 's'} in this browser`
              : committedCount > 0
                ? ' · add more from this browser'
                : 'Client uploads stay in this browser until committed to the repo'}
          </span>
        </div>
      )}

      {uploadOpen && <UploadPanel onClose={() => setUploadOpen(false)} />}

      {(hero?.kind === 'video' || uniqueVideos.length > 0) && (
        <div className="media-video-row">
          {hero?.kind === 'video' && (
            <figure className="media-video">
              <video src={hero.src} poster={hero.poster} controls playsInline preload="metadata" />
              <figcaption>
                <strong>{hero.title}</strong>
                {hero.note && <em>{hero.note}</em>}
              </figcaption>
            </figure>
          )}
          {uniqueVideos.slice(0, 2).map((item) => (
            <figure className="media-video" key={item.id}>
              <video src={item.src} poster={item.poster} controls playsInline preload="metadata" />
              <figcaption>
                <strong>{item.title}</strong>
                {item.note && <em>{item.note}</em>}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <div className="media-grid">
        {images.map((item) => (
          <MediaTile key={item.id} item={item} onPlay={setPlaying} />
        ))}
      </div>

      {playing && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPlaying(null)
          }}
        >
          <div className="media-lightbox" role="dialog" aria-modal="true" aria-label={playing.title}>
            <button type="button" className="icon-btn media-lightbox__close" onClick={() => setPlaying(null)} aria-label="Close video">
              <X size={18} />
            </button>
            <video src={playing.src} poster={playing.poster} controls autoPlay playsInline />
            <p>
              <strong>{playing.title}</strong>
              {playing.note && <em>{playing.note}</em>}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
