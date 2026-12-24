/** Which cars stand and drive in the model, and their colours. Files and credits: `public/assets/cars`. */
export type CarName = 'bmw' | 'mercedes' | 'landcruiser' | 'range' | 'ferrari'

export const CAR_COLORS: Record<CarName, string[]> = {
  bmw: ['#101215', '#d9dbdc', '#16294d', '#5b6065'],
  mercedes: ['#a9adb1', '#0f1113', '#e6e6e3', '#2b3440', '#4c1519'],
  landcruiser: ['#efeeea', '#efeeea', '#0f1113', '#8b8f92', '#b9ae98'],
  range: ['#0f1113', '#1d3b38', '#dcdcd8', '#55595d'],
  ferrari: ['#b3121d', '#b3121d', '#e0b400'],
}

/** The visitor's own car. */
export const MY_CAR: CarName = 'bmw'
export const MY_COLOR = '#16294d'

/** A repeatable pick, so a bay always holds the same car. */
export function carFor(tone: number, big: boolean): { name: CarName; color: string } {
  const name: CarName = big ? (tone % 5 < 3 ? 'landcruiser' : 'range') : tone % 7 === 0 ? 'ferrari' : tone % 2 ? 'mercedes' : 'bmw'
  const colors = CAR_COLORS[name]
  return { name, color: colors[(tone >> 1) % colors.length] }
}
