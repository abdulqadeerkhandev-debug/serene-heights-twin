/**
 * How dark it is, 0 by day to 1 at night, for anything that lights up. Kept
 * outside React: lamps, windows and headlights just follow the number.
 */
type Listener = (night: number) => void
const listeners = new Set<Listener>()
let current = 0

export function onNight(listener: Listener): () => void {
  listeners.add(listener)
  listener(current)
  return () => {
    listeners.delete(listener)
  }
}

export function setNight(value: number): void {
  if (Math.abs(value - current) < 0.004) return
  current = value
  for (const listener of listeners) listener(value)
}
