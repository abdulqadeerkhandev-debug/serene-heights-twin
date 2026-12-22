import * as THREE from 'three'
import { asset } from '../lib/assets'

/**
 * Facade materials for the Serene Heights envelope.
 *
 * The reference is the developer's launch film: a dark bronze frame with pale
 * stone piers, tall window slots rather than a checkerboard of squares, a
 * projecting planted terrace band where the podium meets the tower, and a deep
 * charcoal crown that oversails the top floor. Nothing here is a picture of the
 * building — every texture is drawn procedurally at load time (no network, no
 * binary assets) and tiles along the 256′ frontage without a visible seam.
 *
 * Two rules keep the lit windows from turning into "light bulbs" at distance:
 *
 *   1. The window pattern is drawn *tall and narrow* with a continuous dark
 *      mullion between slots, so the mip chain averages to a soft warm-grey
 *      wall instead of a grid of bright blobs.
 *   2. Emissive comes from an `emissiveMap` on the same texture at low
 *      intensity, never from a bright `emissive` colour on a large plane. A
 *      big flat emissive face is what aliases into hard rectangles when the
 *      camera orbits.
 */

const cache = new Map<string, THREE.CanvasTexture>()

function canvasTexture(
  key: string,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  width = 512,
  height = 512,
): THREE.CanvasTexture {
  const hit = cache.get(key)
  if (hit) return hit
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) draw(ctx, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 16
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.colorSpace = THREE.SRGBColorSpace
  cache.set(key, texture)
  return texture
}

/** Deterministic noise so the same wall looks the same on every reload. */
function makeRandom(seed: number) {
  let value = seed
  return () => {
    value = (value * 16807) % 2147483647
    return (value - 1) / 2147483646
  }
}

/* ------------------------------------------------------------------ */
/* Pale stone cladding with vertical joints                            */
/* ------------------------------------------------------------------ */

export function stoneCladding(kind: 'smooth' | 'fluted' = 'smooth'): THREE.CanvasTexture {
  return canvasTexture(`stone-${kind}`, (ctx, w, h) => {
    const random = makeRandom(kind === 'smooth' ? 4411 : 9127)
    // Warm limestone, a shade off white so the bronze frames read against it.
    ctx.fillStyle = kind === 'smooth' ? '#c6c5c0' : '#bdbcb6'
    ctx.fillRect(0, 0, w, h)

    // Subtle horizontal grain in the stone.
    for (let y = 0; y < h; y += 2) {
      const shade = 0.94 + random() * 0.1
      ctx.fillStyle = `rgba(92, 96, 100, ${(1 - shade) * 0.45})`
      ctx.fillRect(0, y, w, 1)
    }

    // Vertical panel joints every 128 px, with a bright arris on one side.
    for (let x = 0; x < w; x += 128) {
      ctx.fillStyle = 'rgba(58, 62, 66, 0.4)'
      ctx.fillRect(x, 0, 2, h)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)'
      ctx.fillRect(x + 2, 0, 1, h)
    }

    if (kind === 'fluted') {
      // Cast-concrete flutes: a vertical light/shadow cycle inside each panel.
      for (let x = 0; x < w; x += 8) {
        const phase = (x % 128) / 128
        const lit = Math.sin(phase * Math.PI * 8)
        ctx.fillStyle = lit > 0 ? `rgba(255, 255, 255, ${lit * 0.14})` : `rgba(38, 44, 50, ${-lit * 0.2})`
        ctx.fillRect(x, 0, 4, h)
      }
    }

    // Horizontal floor joints, faint: the slab bands are real geometry.
    for (let y = 0; y < h; y += 256) {
      ctx.fillStyle = 'rgba(52, 58, 62, 0.3)'
      ctx.fillRect(0, y, w, 2)
    }
  })
}

/* ------------------------------------------------------------------ */
/* Bronze fins                                                        */
/* ------------------------------------------------------------------ */

export function bronzeFinish(): THREE.CanvasTexture {
  return canvasTexture(
    'bronze',
    (ctx, w, h) => {
      const gradient = ctx.createLinearGradient(0, 0, w, 0)
      gradient.addColorStop(0, '#4d3c25')
      gradient.addColorStop(0.18, '#8a6c41')
      gradient.addColorStop(0.4, '#c7a471')
      gradient.addColorStop(0.55, '#77582f')
      gradient.addColorStop(0.78, '#b28c53')
      gradient.addColorStop(1, '#45331f')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, w, h)
      // Brushed-metal streaks.
      const random = makeRandom(3311)
      for (let i = 0; i < 260; i += 1) {
        const y = random() * h
        ctx.strokeStyle = `rgba(255, 236, 199, ${random() * 0.12})`
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y + (random() - 0.5) * 2)
        ctx.stroke()
      }
    },
    256,
    256,
  )
}

/* ------------------------------------------------------------------ */
/* Retail glazing: lit shopfronts and interior depth                   */
/* ------------------------------------------------------------------ */

export function retailGlazing(): THREE.CanvasTexture {
  return canvasTexture('retail', (ctx, w, h) => {
    const random = makeRandom(7723)
    // Interior behind the glass: warm, deep, slightly varied per bay.
    ctx.fillStyle = '#14232b'
    ctx.fillRect(0, 0, w, h)

    const bays = 3
    const bayW = w / bays
    for (let bay = 0; bay < bays; bay += 1) {
      const x = bay * bayW
      const warm = random()
      const glow = ctx.createLinearGradient(x, h, x, 0)
      const top = warm > 0.5 ? 'rgba(255, 214, 156, 0.8)' : 'rgba(226, 238, 246, 0.66)'
      glow.addColorStop(0, 'rgba(255, 226, 178, 0.92)')
      glow.addColorStop(0.55, top)
      glow.addColorStop(1, 'rgba(22, 36, 44, 0.92)')
      ctx.fillStyle = glow
      ctx.fillRect(x + 8, 0, bayW - 16, h)

      // Silhouettes of fittings and people so the glass is not a flat gradient.
      for (let i = 0; i < 4; i += 1) {
        const bw = 14 + random() * 26
        const bh = 20 + random() * 70
        ctx.fillStyle = `rgba(18, 28, 34, ${0.22 + random() * 0.4})`
        ctx.fillRect(x + 16 + random() * (bayW - 46), h - bh - random() * 30, bw, bh)
      }
      // Warm ceiling strip.
      ctx.fillStyle = 'rgba(255, 232, 190, 0.85)'
      ctx.fillRect(x + 12, 10, bayW - 24, 4)
    }

    // Bronze mullions between bays and a dark transom line.
    ctx.fillStyle = '#241b10'
    for (let bay = 0; bay <= bays; bay += 1) {
      ctx.fillRect(bay * bayW - 4, 0, 8, h)
    }
    ctx.fillStyle = 'rgba(36, 27, 16, 0.9)'
    ctx.fillRect(0, h * 0.26, w, 5)
    ctx.fillRect(0, h * 0.74, w, 4)
  })
}

/* ------------------------------------------------------------------ */
/* Curtain wall for the residential stack                              */
/* ------------------------------------------------------------------ */

/**
 * Tall window slots, not squares.
 *
 * The tile is one storey high and four slots wide. Each slot is a narrow pane
 * sitting inside a wide dark reveal, which is what the film's upper block
 * shows: vertical glazing behind deep bronze fins. Because the dark reveal
 * occupies most of the tile, the averaged colour at a distance is a dark
 * bronze-grey wall with a warm glow — never isolated bright rectangles.
 */
export function curtainGlass(variant = 0): THREE.CanvasTexture {
  return canvasTexture(`curtain-${variant}`, (ctx, w, h) => {
    const random = makeRandom(1291 + variant * 977)
    ctx.fillStyle = '#1a262e'
    ctx.fillRect(0, 0, w, h)

    const slots = 4
    const slotW = w / slots
    for (let s = 0; s < slots; s += 1) {
      const x = s * slotW
      const roll = random()
      // A third of the slots are lit; the rest read as dark glass with a faint
      // sky reflection at the top.
      const lit = roll > 0.66
      const paneX = x + slotW * 0.22
      const paneW = slotW * 0.46

      const glass = ctx.createLinearGradient(paneX, 0, paneX, h)
      if (lit) {
        glass.addColorStop(0, 'rgba(255, 226, 178, 0.95)')
        glass.addColorStop(0.42, 'rgba(255, 203, 141, 0.72)')
        glass.addColorStop(1, 'rgba(150, 108, 64, 0.5)')
      } else {
        glass.addColorStop(0, 'rgba(150, 190, 214, 0.5)')
        glass.addColorStop(0.3, 'rgba(58, 92, 112, 0.55)')
        glass.addColorStop(1, 'rgba(22, 38, 48, 0.8)')
      }
      ctx.fillStyle = glass
      ctx.fillRect(paneX, h * 0.06, paneW, h * 0.82)

      // Ceiling wash inside the lit slots so they read as rooms, not lamps.
      if (lit) {
        ctx.fillStyle = 'rgba(255, 236, 198, 0.5)'
        ctx.fillRect(paneX, h * 0.06, paneW, h * 0.07)
      }

      // Reveal shadow on one side of the slot.
      ctx.fillStyle = 'rgba(8, 12, 16, 0.55)'
      ctx.fillRect(paneX + paneW, h * 0.06, slotW * 0.1, h * 0.82)
    }

    // Head and sill lines: a thin bronze transom top and bottom of the tile.
    ctx.fillStyle = 'rgba(70, 54, 34, 0.95)'
    ctx.fillRect(0, 0, w, h * 0.055)
    ctx.fillRect(0, h * 0.885, w, h * 0.05)
    ctx.fillStyle = 'rgba(12, 16, 20, 0.6)'
    ctx.fillRect(0, h * 0.885, w, 2)
  })
}

/* ------------------------------------------------------------------ */
/* LED strip emissive map (the vertical light lines on the elevations) */
/* ------------------------------------------------------------------ */

export function ledStripes(): THREE.CanvasTexture {
  return canvasTexture('led', (ctx, w, h) => {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, w, h)
    for (let x = 64; x < w; x += 128) {
      const gradient = ctx.createLinearGradient(x - 4, 0, x + 4, 0)
      gradient.addColorStop(0, 'rgba(255, 214, 150, 0)')
      gradient.addColorStop(0.5, 'rgba(255, 236, 196, 1)')
      gradient.addColorStop(1, 'rgba(255, 214, 150, 0)')
      ctx.fillStyle = gradient
      ctx.fillRect(x - 4, 0, 8, h)
    }
  })
}

/* ------------------------------------------------------------------ */
/* Horizontal louvre screen for the parking decks                      */
/* ------------------------------------------------------------------ */

/**
 * The decks are open on the boulevard face so the cars and the X-ray read stay
 * visible, and screened with horizontal bronze louvres on the end walls. This
 * is the "garage band" of the film's elevation: dark, horizontal, tight.
 */
export function louvreScreen(): THREE.CanvasTexture {
  return canvasTexture('louvre', (ctx, w, h) => {
    ctx.fillStyle = '#10171c'
    ctx.fillRect(0, 0, w, h)
    const pitch = h / 16
    for (let i = 0; i < 16; i += 1) {
      const y = i * pitch
      // Slat face: catches a little warm light from the deck lighting.
      const slat = ctx.createLinearGradient(0, y, 0, y + pitch)
      slat.addColorStop(0, '#3a3a36')
      slat.addColorStop(0.45, '#565248')
      slat.addColorStop(0.75, '#2a2c2c')
      slat.addColorStop(1, '#0c1114')
      ctx.fillStyle = slat
      ctx.fillRect(0, y + pitch * 0.18, w, pitch * 0.52)
      // Gap between slats: the warm interior showing through.
      ctx.fillStyle = 'rgba(255, 205, 148, 0.28)'
      ctx.fillRect(0, y + pitch * 0.72, w, pitch * 0.1)
    }
    // Vertical mullions holding the screen.
    ctx.fillStyle = '#20211d'
    for (let x = 0; x < w; x += 128) ctx.fillRect(x, 0, 6, h)
  })
}

/* ------------------------------------------------------------------ */
/* Shop signage bands                                                  */
/* ------------------------------------------------------------------ */

export function signageBand(): THREE.CanvasTexture {
  return canvasTexture('signage', (ctx, w, h) => {
    ctx.fillStyle = '#0b1418'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(240, 205, 145, 0.9)'
    ctx.font = '600 42px "Manrope", sans-serif'
    ctx.textBaseline = 'middle'
    const names = ['CAFÉ', 'ATELIER', 'STUDIO', 'GALLERY', 'BOUTIQUE']
    const step = w / names.length
    names.forEach((name, i) => {
      ctx.fillText(name, i * step + 22, h / 2)
    })
  }, 1024, 128)
}

/* ------------------------------------------------------------------ */
/* Continuous vertical light slot (the film's elevation signature)     */
/* ------------------------------------------------------------------ */

/**
 * The elevational move that makes the film's tower look designed: continuous
 * glowing vertical slots running many storeys behind deep metal piers, not a
 * window per floor. This bakes one whole bay — four slots and the stone piers
 * between them — into a single tile, so a showroom bay is one plane instead of
 * a hundred small ones.
 *
 * Two properties matter for the "light bulb" artefact:
 *
 *   - The tile is symmetric top to bottom, so stacking it floor over floor
 *     produces a continuous slot with a panel joint, not a repeating bright band.
 *   - Most of the tile is dark pier and reveal, so when the mip chain averages
 *     it at a distance the wall reads stone-grey with a warm vertical grain,
 *     never isolated bright rectangles.
 */
export function slotBay(variant = 0): THREE.CanvasTexture {
  return canvasTexture(
    `slotbay-${variant}`,
    (ctx, w, h) => {
      const random = makeRandom(5309 + variant * 613)
      // Stone pier field.
      const stone = ctx.createLinearGradient(0, 0, w, 0)
      stone.addColorStop(0, '#b9b8b2')
      stone.addColorStop(0.5, '#c8c7c1')
      stone.addColorStop(1, '#b2b1ab')
      ctx.fillStyle = stone
      ctx.fillRect(0, 0, w, h)

      // Fine vertical fluting across the piers.
      for (let x = 0; x < w; x += 6) {
        ctx.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(70,76,80,0.10)'
        ctx.fillRect(x, 0, 3, h)
      }

      const slots = 4
      const pitch = w / slots
      for (let i = 0; i < slots; i += 1) {
        const x = i * pitch + pitch * 0.26
        const gw = pitch * 0.48

        // The reveal: dark, so the glass reads as set back in the wall.
        ctx.fillStyle = '#0c1418'
        ctx.fillRect(x - 5, 0, gw + 10, h)

        // Glass: symmetric warm gradient, brightest at mid-height.
        const glass = ctx.createLinearGradient(0, 0, 0, h)
        glass.addColorStop(0, 'rgba(150, 176, 192, 0.62)')
        glass.addColorStop(0.22, 'rgba(226, 232, 232, 0.72)')
        glass.addColorStop(0.5, 'rgba(255, 238, 208, 0.94)')
        glass.addColorStop(0.78, 'rgba(226, 232, 232, 0.72)')
        glass.addColorStop(1, 'rgba(150, 176, 192, 0.62)')
        ctx.fillStyle = glass
        ctx.fillRect(x, 0, gw, h)

        // Brighter luminaire core, off-centre so the slots are not identical.
        const coreX = x + gw * (0.3 + (i % 3) * 0.15)
        const core = ctx.createLinearGradient(coreX, 0, coreX + gw * 0.22, 0)
        core.addColorStop(0, 'rgba(255, 248, 230, 0)')
        core.addColorStop(0.5, 'rgba(255, 250, 236, 0.55)')
        core.addColorStop(1, 'rgba(255, 248, 230, 0)')
        ctx.fillStyle = core
        ctx.fillRect(coreX, 0, gw * 0.22, h)

        // A couple of dark floors: not every level is lit in the film either.
        for (let d = 0; d < 2; d += 1) {
          if (random() > 0.55) continue
          const dy = random() * h
          ctx.fillStyle = `rgba(10, 18, 24, ${0.2 + random() * 0.28})`
          ctx.fillRect(x, dy, gw, 14 + random() * 34)
        }

        // Bronze transom top and bottom of the slot.
        ctx.fillStyle = 'rgba(92, 71, 44, 0.95)'
        ctx.fillRect(x - 5, 0, gw + 10, 7)
        ctx.fillRect(x - 5, h - 7, gw + 10, 7)

        // Blade shadow on the pier beside each slot.
        ctx.fillStyle = 'rgba(28, 34, 38, 0.32)'
        ctx.fillRect(x - 11, 0, 6, h)
      }

      // Slab band across the floor line: the horizontal rhythm over the vertical.
      const band = ctx.createLinearGradient(0, h - 30, 0, h)
      band.addColorStop(0, 'rgba(206, 205, 198, 0.0)')
      band.addColorStop(0.55, 'rgba(214, 213, 206, 0.9)')
      band.addColorStop(1, 'rgba(248, 247, 240, 0.95)')
      ctx.fillStyle = band
      ctx.fillRect(0, h - 30, w, 30)
      ctx.fillStyle = 'rgba(58, 64, 68, 0.5)'
      ctx.fillRect(0, h - 32, w, 3)
    },
    512,
    512,
  )
}

/**
 * One bay's worth of the slot rhythm, repeated `repeat` times across the bay.
 * Clones come from a small cache so each (variant, repeat) pair uploads once.
 */
export function slotBayTiled(variant: number, repeat: number): THREE.CanvasTexture {
  const base = slotBay(variant)
  const key = `slotbay-tile-${variant}-${repeat}`
  const hit = cache.get(key)
  if (hit) return hit
  const clone = base.clone()
  clone.needsUpdate = true
  clone.wrapS = THREE.RepeatWrapping
  clone.wrapT = THREE.ClampToEdgeWrapping
  clone.repeat.set(repeat, 1)
  clone.anisotropy = 16
  cache.set(key, clone)
  return clone
}

/** Resolve a committed media file, used by the hero and project pages. */
export function mediaAsset(path: string): string {
  return asset(path)
}
