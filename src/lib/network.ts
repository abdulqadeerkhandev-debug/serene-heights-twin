import { INITIAL_UNITS } from '../data/project'
import { CONTROL_ROOM, RISER, camerasOf, useCctv, type Camera } from './cctv'
import { ROOF_INDEX, STACK, layoutBays, wx, wz } from './towerLayout'

/**
 * The building's network, in the same terms as the owner's office network
 * viewer: every device has its own cable, each service has its own colour and
 * VLAN, and everything ends at one control room.
 *
 * One thing differs because this is a tower. Copper cable is limited to 90 m,
 * so devices run to a cabinet on their own floor beside the lifts, and fibre
 * carries each floor down to the control room. All of it is a proposal.
 */

export type Service = 'cctv' | 'data' | 'wifi' | 'access' | 'internet'
export type P3 = [number, number, number]

export const SERVICES: Record<Service, { label: string; color: string; note: string }> = {
  cctv: { label: 'CCTV cameras', color: '#38bdf8', note: 'VLAN 10' },
  data: { label: 'Shops & homes data', color: '#a78bfa', note: 'VLAN 20' },
  wifi: { label: 'Wi-Fi & phones', color: '#34d399', note: 'VLAN 30 / 40' },
  access: { label: 'Doors & lifts', color: '#f87171', note: 'VLAN 50' },
  internet: { label: 'Internet line', color: '#fbbf24', note: 'Fibre' },
}
export const SERVICE_IDS = Object.keys(SERVICES) as Service[]

export interface Run {
  index: number
  service: Service
  /** From the device to the cabinet on its floor. */
  points: P3[]
}
export interface Device {
  index: number
  service: Service
  kind: 'socket' | 'ap' | 'reader'
  at: P3
}

const cabinet = (index: number): P3 => [RISER.x, STACK[index].y + 1.2, RISER.z]
/** Cables run in a tray under each ceiling, a little apart per service. */
const trayY = (index: number, service: Service): number => {
  const item = STACK[index]
  const under = item.index === ROOF_INDEX ? 0.9 : item.h - 0.45
  return item.y + under - SERVICE_IDS.indexOf(service) * 0.09
}

export interface Net {
  runs: Run[]
  devices: Device[]
}

function build(cameras: Camera[]): Net {
  const runs: Run[] = []
  const devices: Device[] = []
  const add = (index: number, service: Service, from: P3, via: Array<[number, number]>) => {
    const y = trayY(index, service)
    const end = cabinet(index)
    const points: P3[] = [from, [from[0], y, from[2]], ...via.map(([x, z]): P3 => [x, y, z]), [RISER.x, y, RISER.z], end]
    // Drop repeated corners, so the dots never pause
    runs.push({ index, service, points: points.filter((p, i) => i === 0 || Math.hypot(...p.map((v, k) => v - points[i - 1][k])) > 0.02) })
  }

  for (const cam of cameras) {
    const from: P3 = [cam.x, cam.y, cam.z]
    if (cam.place === 'inside') add(cam.index, 'cctv', from, [[cam.x, RISER.z]])
    else {
      // Round the outside in a conduit, in through the left wall at the lifts
      const left = wx(0)
      const inX = cam.x - Math.sign(cam.x) * 0.6
      add(cam.index, 'cctv', from, cam.x < 0 ? [[left, cam.z], [left, RISER.z]] : [[inX, cam.z], [left, cam.z], [left, RISER.z]])
    }
  }

  for (const { floor, index, y, h } of STACK) {
    if (index === ROOF_INDEX) continue
    for (const bay of layoutBays(floor, INITIAL_UNITS)) {
      const at: P3 = [bay.x, y + 0.45, bay.z]
      devices.push({ index, service: 'data', kind: 'socket', at })
      add(index, 'data', at, [[wx(47), bay.z], [wx(47), RISER.z]])
    }
    for (const fz of [104, 214]) {
      const at: P3 = [wx(47), y + Math.min(h - 0.4, 3.1), wz(fz)]
      devices.push({ index, service: 'wifi', kind: 'ap', at })
      add(index, 'wifi', at, [[wx(47), RISER.z]])
    }
    for (const [fx, fz] of [[24.4, 199], [69.6, 81]] as const) {
      const at: P3 = [wx(fx), y + 1.25, wz(fz)]
      devices.push({ index, service: 'access', kind: 'reader', at })
      add(index, 'access', at, [[wx(fx), RISER.z]])
    }
  }
  // The incoming line from the boulevard
  runs.push({ index: 0, service: 'internet', points: [[wx(12), STACK[0].y + 1.6, 23.5], [wx(12), STACK[0].y + 1.6, wz(250)], [wx(12), STACK[0].y + 2.9, wz(250)], [RISER.x, STACK[0].y + 2.9, RISER.z], cabinet(0)] })
  return { runs, devices }
}

const nets = new WeakMap<Camera[], Net>()
/** The network for the cameras as they now stand. */
export function networkOf(cameras: Camera[]): Net {
  let net = nets.get(cameras)
  if (!net) {
    net = build(cameras)
    nets.set(cameras, net)
  }
  return net
}
export const useNetwork = (): Net => networkOf(camerasOf(useCctv((state) => state.edits)))
/** Fibre: down the riser beside the lifts to the control room. */
export const FIBRE: P3[] = [[RISER.x, STACK[ROOF_INDEX].y + 1, RISER.z], [RISER.x, CONTROL_ROOM.y, RISER.z], [CONTROL_ROOM.x, CONTROL_ROOM.y, CONTROL_ROOM.z]]

export const countOf = (net: Net, service: Service): number => net.runs.filter((run) => run.service === service).length

/** What a control room of this kind holds, top to bottom. */
export const RACK: Array<{ id: string; label: string; service: Service | null }> = [
  { id: 'ODF-01', label: 'Fibre patch panel, one pair per floor', service: 'internet' },
  { id: 'FW-01', label: 'Firewall and VPN', service: 'internet' },
  { id: 'SW-CORE-01', label: 'Core switch, keeps the services apart', service: 'data' },
  { id: 'SW-POE-01', label: 'PoE switch for L01 and street cameras', service: 'cctv' },
  { id: 'NVR-01', label: 'Video recorders', service: 'cctv' },
  { id: 'PBX-01', label: 'IP phone system', service: 'wifi' },
  { id: 'ACS-01', label: 'Door and lift access controller', service: 'access' },
  { id: 'UPS-01', label: 'Battery backup', service: null },
]

export interface Step {
  title: string
  points: string[]
  services: Service[]
  /** Level to pick out, if the step is about one floor. */
  index?: number
  room?: boolean
  from: P3
  at: P3
}

const floorY = (i: number) => STACK[i].y + STACK[i].h / 2
const R = CONTROL_ROOM
const middle: P3 = [0, STACK[12].y, -20]
const close = (i: number): Pick<Step, 'from' | 'at' | 'index'> => ({ index: i, from: [40, floorY(i) + 24, 30], at: [0, floorY(i), -16] })

export const STEPS: Step[] = [
  {
    title: 'One network, five separate services',
    points: ['Every camera, shop, home, Wi-Fi point and door has its own cable.', 'Each service travels on its own VLAN, so a shop’s Wi-Fi can never reach the cameras.', 'Moving dots show the direction the data travels.'],
    services: SERVICE_IDS, from: [118, 78, 128], at: middle,
  },
  {
    title: 'A camera needs only one cable',
    points: ['One Cat6 cable carries both the video and the camera’s power (PoE).', 'Four cameras watch the outside of every upper storey; more cover the lifts, halls, parking and the ground outside.'],
    services: ['cctv'], ...close(4),
  },
  {
    title: 'Every floor has its own cabinet',
    points: ['Cat6 works up to 90 metres, so each floor’s cables end at a cabinet beside the lifts.', 'A fault on one floor stays on that floor.'],
    services: ['cctv', 'data', 'wifi', 'access'], index: 9, from: [16, floorY(9) + 9, 16], at: [RISER.x, floorY(9), RISER.z],
  },
  {
    title: 'Fibre carries each floor down',
    points: ['From every cabinet, fibre runs down one riser next to the lifts.', 'All 24 levels meet in the control room on the lower ground.'],
    services: SERVICE_IDS, from: [62, 40, 78], at: [RISER.x, 34, RISER.z],
  },
  {
    title: 'The control room',
    points: ['The rack holds the switches, recorders, firewall and battery backup.', 'Operators watch the video wall and can find a recording by camera and time.'],
    services: SERVICE_IDS, room: true, from: [R.x + 4.6, R.y + 2.6, R.z + 6.6], at: [R.x + 2.2, R.y - 0.3, R.z - 0.6],
  },
  {
    title: 'Data for every shop and home',
    points: ['Each of the 146 units has its own line to its floor’s cabinet.', 'A tenant’s traffic stays private from the unit next door.'],
    services: ['data'], ...close(18),
  },
  {
    title: 'Wi-Fi and phones',
    points: ['Access points hang from the ceiling of every level.', 'Staff, guests and phones each use a separate network.'],
    services: ['wifi'], ...close(3),
  },
  {
    title: 'Doors and lifts',
    points: ['Card readers at the lift lobby and stairs report to one controller.', 'Locks release by themselves when the fire alarm sounds.'],
    services: ['access'], ...close(14),
  },
  {
    title: 'The street and the internet',
    points: ['Cameras at the two barriers read number plates on the way in and out.', 'The internet line enters from the boulevard and passes the firewall first.'],
    services: ['internet', 'cctv'], index: 1, from: [22, 15, 42], at: [-2, 1, 4],
  },
  {
    title: 'Watching from anywhere, safely',
    points: ['Management can open the cameras on a phone through an encrypted VPN.', 'The cameras are never open to the public internet.'],
    services: ['cctv', 'internet'], from: [-104, 64, 122], at: middle,
  },
]
