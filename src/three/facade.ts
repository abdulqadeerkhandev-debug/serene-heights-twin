import * as THREE from 'three'
import { asset } from '../lib/assets'

/**
 * Facade materials for the Serene Heights envelope.
 *
 * The developer's elevations are not a generic glass box: the base is
 * full-height glazing with bronze mullions, the mass above it is pale stone
 * cladding with vertical LED lines, the upper stack is fluted stone with
 * bronze fins, and every slab edge is a light stone band. These textures are
 * generated procedurally at load time (no network, no binary assets) so the
 * tower reads as the rendered building from any distance, and they tile along
 * the 256′ frontage without visible seams.
 */

const cache = new Map<string, THREE.CanvasTexture>()

function canvasTexture(key: string, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, width = 512, height = 512): THREE.CanvasTexture {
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
  texture.anisotropy = 8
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
    ctx.fillStyle = kind === 'smooth' ? '#b9bec1' : '#adb2b6'
    ctx.fillRect(0, 0, w, h)

    // Subtle horizontal grain in the stone.
    for (let y = 0; y < h; y += 2) {
      const shade = 0.94 + random() * 0.1
      ctx.fillStyle = `rgba(90, 98, 104, ${(1 - shade) * 0.5})`
      ctx.fillRect(0, y, w, 1)
    }

    // Vertical panel joints every 128 px, with a bright arris on one side.
    for (let x = 0; x < w; x += 128) {
      ctx.fillStyle = 'rgba(60, 68, 74, 0.45)'
      ctx.fillRect(x, 0, 2, h)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'
      ctx.fillRect(x + 2, 0, 1, h)
    }

    if (kind === 'fluted') {
      // Cast-concrete flutes: a vertical light/shadow cycle inside each panel.
      for (let x = 0; x < w; x += 8) {
        const phase = (x % 128) / 128
        const lit = Math.sin(phase * Math.PI * 8)
        ctx.fillStyle = lit > 0 ? `rgba(255, 255, 255, ${lit * 0.16})` : `rgba(38, 46, 52, ${-lit * 0.22})`
        ctx.fillRect(x, 0, 4, h)
      }
    }

    // Horizontal floor joints.
    for (let y = 0; y < h; y += 256) {
      ctx.fillStyle = 'rgba(48, 56, 62, 0.4)'
      ctx.fillRect(0, y, w, 3)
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
      gradient.addColorStop(0, '#6b4f2f')
      gradient.addColorStop(0.18, '#a27c47')
      gradient.addColorStop(0.4, '#d8b47a')
      gradient.addColorStop(0.55, '#8d6a3c')
      gradient.addColorStop(0.78, '#c39a5d')
      gradient.addColorStop(1, '#5e4529')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, w, h)
      // Brushed-metal streaks.
      const random = makeRandom(3311)
      for (let i = 0; i < 260; i += 1) {
        const y = random() * h
        ctx.strokeStyle = `rgba(255, 236, 199, ${random() * 0.14})`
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
    ctx.fillStyle = '#16262e'
    ctx.fillRect(0, 0, w, h)

    const bays = 4
    const bayW = w / bays
    for (let bay = 0; bay < bays; bay += 1) {
      const x = bay * bayW
      const warm = random()
      const glow = ctx.createLinearGradient(x, h, x, 0)
      const top = warm > 0.5 ? 'rgba(255, 214, 156, 0.85)' : 'rgba(226, 238, 246, 0.7)'
      glow.addColorStop(0, 'rgba(255, 226, 178, 0.95)')
      glow.addColorStop(0.55, top)
      glow.addColorStop(1, 'rgba(24, 38, 46, 0.9)')
      ctx.fillStyle = glow
      ctx.fillRect(x + 6, 0, bayW - 12, h)

      // Silhouettes of fittings and people so the glass is not a flat gradient.
      for (let i = 0; i < 5; i += 1) {
        const bw = 14 + random() * 26
        const bh = 20 + random() * 70
        ctx.fillStyle = `rgba(20, 30, 36, ${0.25 + random() * 0.45})`
        ctx.fillRect(x + 12 + random() * (bayW - 40), h - bh - random() * 30, bw, bh)
      }
      // Warm ceiling strip.
      ctx.fillStyle = 'rgba(255, 232, 190, 0.9)'
      ctx.fillRect(x + 10, 12, bayW - 20, 5)
    }

    // Bronze mullions between bays and a dark transom line.
    ctx.fillStyle = '#3a2c1c'
    for (let bay = 0; bay <= bays; bay += 1) {
      ctx.fillRect(bay * bayW - 3, 0, 6, h)
    }
    ctx.fillStyle = 'rgba(58, 44, 28, 0.85)'
    ctx.fillRect(0, h * 0.3, w, 4)
    ctx.fillRect(0, h * 0.72, w, 3)
  })
}

/* ------------------------------------------------------------------ */
/* Glass curtain wall for the upper residential stack                  */
/* ------------------------------------------------------------------ */

export function curtainGlass(): THREE.CanvasTexture {
  return canvasTexture('curtain', (ctx, w, h) => {
    const random = makeRandom(1291)
    ctx.fillStyle = '#1b303c'
    ctx.fillRect(0, 0, w, h)
    const cols = 6
    const rows = 3
    const cellW = w / cols
    const cellH = h / rows
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const lit = random()
        const color =
          lit > 0.7 ? 'rgba(255, 216, 166, 0.9)' : lit > 0.45 ? 'rgba(214, 233, 245, 0.55)' : 'rgba(38, 62, 78, 0.75)'
        ctx.fillStyle = color
        ctx.fillRect(c * cellW + 5, r * cellH + 6, cellW - 10, cellH - 14)
        // Sky reflection diagonal.
        ctx.fillStyle = 'rgba(190, 224, 246, 0.18)'
        ctx.beginPath()
        ctx.moveTo(c * cellW + 6, r * cellH + cellH - 12)
        ctx.lineTo(c * cellW + cellW * 0.5, r * cellH + 8)
        ctx.lineTo(c * cellW + cellW * 0.72, r * cellH + 8)
        ctx.lineTo(c * cellW + 12, r * cellH + cellH - 12)
        ctx.closePath()
        ctx.fill()
      }
    }
    // Mullion grid.
    ctx.strokeStyle = 'rgba(20, 32, 40, 0.9)'
    ctx.lineWidth = 4
    for (let c = 0; c <= cols; c += 1) {
      ctx.beginPath()
      ctx.moveTo(c * cellW, 0)
      ctx.lineTo(c * cellW, h)
      ctx.stroke()
    }
    for (let r = 0; r <= rows; r += 1) {
      ctx.beginPath()
      ctx.moveTo(0, r * cellH)
      ctx.lineTo(w, r * cellH)
      ctx.stroke()
    }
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
      const gradient = ctx.createLinearGradient(x - 6, 0, x + 6, 0)
      gradient.addColorStop(0, 'rgba(255, 214, 150, 0)')
      gradient.addColorStop(0.5, 'rgba(255, 236, 196, 1)')
      gradient.addColorStop(1, 'rgba(255, 214, 150, 0)')
      ctx.fillStyle = gradient
      ctx.fillRect(x - 6, 0, 12, h)
    }
  })
}

/* ------------------------------------------------------------------ */
/* Shop signage bands                                                  */
/* ------------------------------------------------------------------ */

export function signageBand(): THREE.CanvasTexture {
  return canvasTexture('signage', (ctx, w, h) => {
    ctx.fillStyle = '#0d1a21'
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

/** Resolve a committed media file, used by the hero and project pages. */
export function mediaAsset(path: string): string {
  return asset(path)
}
