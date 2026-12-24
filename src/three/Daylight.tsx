import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { dayOfYear, sunAt, useDaylight } from '../lib/daylight'
import { FRONT_FACE, STACK, STREET_INDEX, TOWER_Z } from '../lib/towerLayout'
import { useProjectStore } from '../store/useProjectStore'
import { onNight, setNight } from './dayNight'

/**
 * Sky, sun, moon, reflections and the lamps that come on after sunset, all
 * driven by the clock in `lib/daylight.ts`. The looks below are keyed to the
 * sun's height, so every season and hour falls somewhere between them.
 */

interface Look {
  /** Sun altitude in degrees. */
  at: number
  top: string
  horizon: string
  ground: string
  glow: string
  fog: string
  sun: string
  sunPower: number
  ambient: number
  sky: number
  mirror: number
}

const LOOKS: Look[] = [
  { at: -14, top: '#060b19', horizon: '#1c2740', ground: '#0d1119', glow: '#1c2740', fog: '#131b2b', sun: '#a9bce6', sunPower: 0.62, ambient: 0.34, sky: 0.52, mirror: 0.24 },
  { at: -7, top: '#101c3c', horizon: '#54587c', ground: '#1a1e29', glow: '#7a5568', fog: '#2b3450', sun: '#a9bce6', sunPower: 0.3, ambient: 0.36, sky: 0.54, mirror: 0.28 },
  { at: -3, top: '#24406f', horizon: '#c98a72', ground: '#3b3a40', glow: '#e08a54', fog: '#6d6a7c', sun: '#ff9a56', sunPower: 0, ambient: 0.4, sky: 0.55, mirror: 0.38 },
  { at: 1.5, top: '#41689c', horizon: '#f0b07c', ground: '#7d7468', glow: '#ff9d58', fog: '#b7a29a', sun: '#ff9f5c', sunPower: 1.3, ambient: 0.44, sky: 0.62, mirror: 0.48 },
  { at: 8, top: '#4d80b6', horizon: '#eed3ae', ground: '#a19a88', glow: '#ffcf96', fog: '#cfc4b4', sun: '#ffd09c', sunPower: 2.7, ambient: 0.48, sky: 0.72, mirror: 0.6 },
  { at: 22, top: '#5d93c4', horizon: '#d3e0e6', ground: '#a9a89b', glow: '#ffe3b4', fog: '#cfdbe0', sun: '#fff0dc', sunPower: 2.8, ambient: 0.5, sky: 0.75, mirror: 0.62 },
  { at: 90, top: '#5490c8', horizon: '#d3e2ea', ground: '#a9a89b', glow: '#fff0d0', fog: '#cfdde4', sun: '#fff8ee', sunPower: 3.2, ambient: 0.52, sky: 0.78, mirror: 0.64 },
]

const COLOURS = ['top', 'horizon', 'ground', 'glow', 'fog', 'sun'] as const
const NUMBERS = ['sunPower', 'ambient', 'sky', 'mirror'] as const
type Mixed = Record<(typeof COLOURS)[number], THREE.Color> & Record<(typeof NUMBERS)[number], number>

const keyed = LOOKS.map((l) => ({ ...l, ...Object.fromEntries(COLOURS.map((c) => [c, new THREE.Color(l[c])])) })) as unknown as Array<Mixed & { at: number }>

function lookAt(altitude: number, out: Mixed): Mixed {
  let i = 0
  while (i < keyed.length - 2 && altitude > keyed[i + 1].at) i += 1
  const a = keyed[i]
  const b = keyed[i + 1]
  const t = THREE.MathUtils.clamp((altitude - a.at) / (b.at - a.at), 0, 1)
  for (const c of COLOURS) out[c].copy(a[c]).lerp(b[c], t)
  for (const n of NUMBERS) out[n] = a[n] + (b[n] - a[n]) * t
  return out
}

const SKY_RADIUS = 2400
/** A moon that lights the boulevard front, since the real one keeps odd hours. */
const MOON = new THREE.Vector3(0.45, 0.62, 0.64).normalize()

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uGlow;
  uniform vec3 uSunDir;
  uniform vec3 uMoon;
  uniform float uNight;
  varying vec3 vDir;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.62, h));
    // Thin high cloud, lit from the sun's side
    if (h > 0.02) {
      vec2 p = d.xz / (h + 0.22) * 2.2;
      float c = noise(p) * 0.5 + noise(p * 2.3 + 4.0) * 0.3 + noise(p * 5.1) * 0.2;
      float veil = smoothstep(0.5, 0.86, c) * smoothstep(0.02, 0.22, h) * 0.5;
      col = mix(col, mix(uHorizon, uGlow, 0.35), veil * (1.0 - uNight * 0.75));
    }
    float sun = max(dot(d, normalize(uSunDir)), 0.0);
    float up = smoothstep(-0.12, 0.02, uSunDir.y);
    col += uGlow * up * (pow(sun, 1400.0) * 3.0 + pow(sun, 240.0) * 0.7 + pow(sun, 10.0) * 0.32 + pow(sun, 2.0) * 0.06);
    vec3 azimuth = normalize(vec3(d.x, 0.0001, d.z));
    vec3 sunAzimuth = normalize(vec3(uSunDir.x, 0.0001, uSunDir.z));
    float haze = pow(max(dot(azimuth, sunAzimuth), 0.0), 3.0);
    col += uGlow * haze * smoothstep(0.34, 0.0, abs(h)) * 0.22 * smoothstep(-0.25, 0.0, uSunDir.y);
    if (uNight > 0.01 && h > 0.0) {
      vec2 g = vec2(atan(d.z, d.x) * 90.0, h * 150.0);
      vec2 cell = floor(g);
      float r = hash(cell);
      float star = step(0.985, r) * smoothstep(0.4, 0.05, length(fract(g) - 0.5));
      col += vec3(0.85, 0.9, 1.0) * star * (0.35 + 0.65 * hash(cell + 7.0)) * uNight * smoothstep(0.04, 0.3, h);
      float m = dot(d, uMoon);
      col += vec3(0.95, 0.96, 1.0) * uNight * (smoothstep(0.99972, 0.9998, m) + pow(max(m, 0.0), 600.0) * 0.16);
    }
    col = mix(uBottom, col, smoothstep(-0.14, 0.015, h));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** What the glass mirrors: this sky, its sun, some cloud, and a city skyline. */
function paintMirror(ctx: CanvasRenderingContext2D, look: Mixed, sun: [number, number, number], night: number): void {
  const { width: w, height: h } = ctx.canvas
  const css = (c: THREE.Color, k = 1) => `#${c.clone().multiplyScalar(k).getHexString()}`
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, css(look.top))
  sky.addColorStop(0.3, css(look.top.clone().lerp(look.horizon, 0.45)))
  sky.addColorStop(0.5, css(look.horizon))
  sky.addColorStop(0.52, css(look.ground))
  sky.addColorStop(1, css(look.ground, 0.6))
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  let seed = 97
  const r = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  ctx.fillStyle = `rgba(255,255,255,${0.1 * (1 - night)})`
  for (let i = 0; i < 46; i += 1) {
    ctx.beginPath()
    ctx.ellipse(r() * w, h * (0.12 + r() * 0.28), 16 + r() * 44, 2 + r() * 6, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const u = (Math.atan2(sun[2], sun[0]) / (2 * Math.PI) + 0.5) * w
  const v = (0.5 - Math.asin(sun[1]) / Math.PI) * h
  if (sun[1] > -0.12) {
    for (const x of [u - w, u, u + w]) {
      const g = ctx.createRadialGradient(x, v, 2, x, v, h * 0.5)
      g.addColorStop(0, 'rgba(255,240,214,1)')
      g.addColorStop(0.1, css(look.glow) + 'cc')
      g.addColorStop(0.5, css(look.glow) + '33')
      g.addColorStop(1, css(look.glow) + '00')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h * 0.52)
    }
  }
  for (let x = 0; x < w; ) {
    const bw = 5 + r() * 15
    const bh = h * (0.015 + r() * r() * 0.11)
    ctx.fillStyle = css(look.ground.clone().lerp(look.horizon, 0.25 + r() * 0.25), 0.75)
    ctx.fillRect(x, h * 0.505 - bh, bw, bh)
    if (night > 0.3) {
      ctx.fillStyle = `rgba(255,208,140,${0.8 * night})`
      for (let k = 0; k < bh / 3; k += 1) if (r() > 0.45) ctx.fillRect(x + 1 + r() * (bw - 3), h * 0.505 - bh + k * 3 + 1, 2, 1.2)
    }
    x += bw + r() * 4
  }
}

export function Daylight() {
  const { gl, scene } = useThree()
  const xray = useProjectStore((state) => state.xray)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const driveMode = useProjectStore((state) => state.driveMode)
  const dome = useRef<THREE.Mesh>(null)
  const light = useRef<THREE.DirectionalLight>(null)
  const fill = useRef<THREE.DirectionalLight>(null)
  const ambient = useRef<THREE.AmbientLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const shadowsUntil = useRef(0)
  const shown = useRef({ hour: -1, day: -1, mirrorAlt: 999, mirrorAz: 999, mirrorAt: 0 })

  const kit = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 256
    return {
      look: Object.fromEntries([...COLOURS.map((c) => [c, new THREE.Color()]), ...NUMBERS.map((n) => [n, 0])]) as unknown as Mixed,
      uniforms: {
        uTop: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uBottom: { value: new THREE.Color() },
        uGlow: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uMoon: { value: MOON },
        uNight: { value: 0 },
      },
      fog: new THREE.Fog('#cfdbe0', 220, 1500),
      dir: new THREE.Vector3(),
      ctx: canvas.getContext('2d'),
    }
  }, [])

  const mirror = useRef<{ target: THREE.WebGLRenderTarget | null }>({ target: null })

  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    scene.fog = kit.fog
    const sun = light.current
    if (sun) {
      sun.target.position.set(0, 30, TOWER_Z + 14)
      scene.add(sun.target)
    }
    const held = mirror.current
    const state = shown.current
    state.hour = -1
    return () => {
      if (sun) scene.remove(sun.target)
      scene.fog = null
      scene.environment = null
      held.target?.dispose()
      held.target = null
      state.mirrorAlt = 999
    }
  }, [gl, scene, kit])

  useEffect(() => {
    // Levels load in and slide for a moment after each of these.
    shadowsUntil.current = performance.now() + 2200
  }, [xray, selectedFloorId, driveMode])

  useFrame(({ camera }, delta) => {
    dome.current?.position.copy(camera.position)
    const clock = useDaylight.getState()
    if (clock.playing) useDaylight.setState({ hour: (clock.hour + (Math.min(delta, 0.1) * 24) / 48) % 24 })
    const hour = useDaylight.getState().hour
    const day = dayOfYear(clock.season)
    const now = performance.now()
    const was = shown.current
    if (was.hour !== hour || was.day !== day) {
      was.hour = hour
      was.day = day
      const sun = sunAt(hour, day)
      const look = lookAt(sun.altitude, kit.look)
      const night = 1 - THREE.MathUtils.smoothstep(sun.altitude, -3.5, 4)
      const u = kit.uniforms
      u.uTop.value.copy(look.top)
      u.uHorizon.value.copy(look.horizon)
      u.uBottom.value.copy(look.ground)
      u.uGlow.value.copy(look.glow)
      u.uSunDir.value.set(...sun.dir)
      u.uNight.value = 1 - THREE.MathUtils.smoothstep(sun.altitude, -11, -3)
      kit.fog.color.copy(look.fog)

      const s = light.current
      if (s) {
        if (sun.altitude > -3) kit.dir.set(sun.dir[0], Math.max(sun.dir[1], 0.05), sun.dir[2]).normalize()
        else kit.dir.copy(MOON)
        s.position.copy(s.target.position).addScaledVector(kit.dir, 215)
        s.color.copy(look.sun)
        s.intensity = look.sunPower
      }
      if (fill.current) {
        // Sky light on the side away from the sun
        fill.current.position.set(-kit.dir.x * 60, 40, -kit.dir.z * 60)
        fill.current.intensity = 0.12 + look.sunPower * 0.16
      }
      if (ambient.current) ambient.current.intensity = look.ambient
      if (hemi.current) {
        hemi.current.color.copy(look.horizon).lerp(look.top, 0.3)
        hemi.current.groundColor.copy(look.ground)
        hemi.current.intensity = look.sky
      }
      scene.environmentIntensity = look.mirror
      setNight(night)
      shadowsUntil.current = Math.max(shadowsUntil.current, now + 60)

      // Repaint reflections only when the sky has visibly moved on.
      const turned = Math.abs(((sun.azimuth - was.mirrorAz + 540) % 360) - 180)
      if (kit.ctx && now - was.mirrorAt > 180 && (Math.abs(sun.altitude - was.mirrorAlt) > 1.5 || (turned > 8 && sun.altitude > -8))) {
        was.mirrorAt = now
        was.mirrorAlt = sun.altitude
        was.mirrorAz = sun.azimuth
        paintMirror(kit.ctx, look, sun.dir, night)
        const texture = new THREE.CanvasTexture(kit.ctx.canvas)
        texture.mapping = THREE.EquirectangularReflectionMapping
        texture.colorSpace = THREE.SRGBColorSpace
        const pmrem = new THREE.PMREMGenerator(gl)
        const target = pmrem.fromEquirectangular(texture)
        scene.environment = target.texture
        mirror.current.target?.dispose()
        mirror.current.target = target
        texture.dispose()
        pmrem.dispose()
      } else if (now - was.mirrorAt <= 180) {
        was.hour = -1 // look again shortly
      }
    }
    if (now < shadowsUntil.current) gl.shadowMap.needsUpdate = true
  })

  return (
    <>
      <mesh ref={dome} renderOrder={-100} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[SKY_RADIUS, 32, 20]} />
        <shaderMaterial
          vertexShader={SKY_VERTEX}
          fragmentShader={SKY_FRAGMENT}
          uniforms={kit.uniforms}
          side={THREE.BackSide}
          depthTest={false}
          depthWrite={false}
          fog={false}
        />
      </mesh>
      <ambientLight ref={ambient} color="#eef1f3" />
      <hemisphereLight ref={hemi} />
      <directionalLight ref={light} castShadow shadow-mapSize={[4096, 4096]} shadow-bias={-0.0006} shadow-normalBias={0.05}>
        <orthographicCamera attach="shadow-camera" args={[-92, 92, 92, -92, 20, 420]} />
      </directionalLight>
      <directionalLight ref={fill} color="#bcd4ea" />
      <Lamps />
    </>
  )
}

/** The few real lamps: inside the glazed corners, the hall and the forecourt. */
const LAMP_AT: Array<{ at: [number, number, number]; power: number; reach: number }> = (() => {
  const g = STACK[STREET_INDEX]
  const up = STACK[STREET_INDEX + 1]
  return [
    { at: [-10.6, g.y + 3.4, FRONT_FACE - 6], power: 34, reach: 17 },
    { at: [10.6, g.y + 3.4, FRONT_FACE - 6], power: 34, reach: 17 },
    { at: [-9.4, up.y + 3.2, FRONT_FACE - 6], power: 30, reach: 17 },
    { at: [9.4, up.y + 3.2, FRONT_FACE - 6], power: 30, reach: 17 },
    { at: [0, g.y + 3.2, FRONT_FACE - 20], power: 40, reach: 26 },
    { at: [0, 6.6, FRONT_FACE + 9], power: 46, reach: 28 },
  ]
})()

function Lamps() {
  const refs = useRef<Array<THREE.PointLight | null>>([])
  useEffect(
    () =>
      onNight((night) => {
        // A little on by day too, so the shops never look shut.
        refs.current.forEach((l, i) => {
          if (l) l.intensity = LAMP_AT[i].power * (0.12 + 0.88 * night)
        })
      }),
    [],
  )
  return (
    <>
      {LAMP_AT.map((l, i) => (
        <pointLight
          key={i}
          ref={(node) => {
            refs.current[i] = node
          }}
          position={l.at}
          distance={l.reach}
          decay={1.5}
          color="#ffd9a3"
        />
      ))}
    </>
  )
}
