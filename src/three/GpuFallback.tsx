import { Component, type ReactNode } from 'react'
import { Monitor } from 'lucide-react'

/**
 * Some corporate laptops, kiosk browsers and locked-down machines expose no
 * WebGL context at all. Without a guard, three.js throws during render and
 * takes the whole page (including the 2D plan view) down with it. This keeps
 * the sales gallery usable: the 3D stage shows a plain notice while the rest
 * of the app — plan sheets, inventory, lead capture — keeps working.
 */

let cachedSupport: boolean | null = null

export function supportsWebGL(): boolean {
  if (cachedSupport !== null) return cachedSupport
  try {
    const canvas = document.createElement('canvas')
    const gl =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl')
    cachedSupport = Boolean(gl)
  } catch {
    cachedSupport = false
  }
  return cachedSupport
}

interface Props {
  children: ReactNode
}

interface State {
  failed: boolean
}

export class SceneErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    // Keep the console useful without spamming the visitor with a stack trace.
    console.warn('[Serene Heights] 3D stage unavailable:', error)
  }

  render() {
    if (this.state.failed) return <GpuFallback />
    return this.props.children
  }
}

export function GpuFallback() {
  return (
    <div className="gpu-fallback" role="status">
      <div className="gpu-fallback__card">
        <span className="gpu-fallback__icon">
          <Monitor size={22} />
        </span>
        <h2>3D view isn’t available on this device</h2>
        <p>
          This browser has WebGL switched off, so the interactive tower can’t be drawn here. Everything else still
          works — open the <strong>2D plan</strong> to explore every level, read unit areas and send an enquiry.
        </p>
        <p className="gpu-fallback__hint">
          On a desktop, enabling hardware acceleration in the browser settings restores the 3D view.
        </p>
      </div>
    </div>
  )
}
