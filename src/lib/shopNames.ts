import type { UnitBay } from './towerLayout'
import { SHOP_PAIRS } from './towerLayout'

/**
 * Names on the shop fronts. Only the ones lettered on the developer's own
 * renders are used, as dressing: they are not confirmed tenants, and the
 * interface says so.
 */
const FROM_RENDERS = ['CROSS STITCH', 'SAPPHIRE', 'COFFEE ABODE', 'IMAGE', 'HOT']

export function shopName(bay: UnitBay, order: number): string {
  const pair = SHOP_PAIRS.find((p) => p.lower === bay.unit.id || p.upper === bay.unit.id)
  if (pair) return pair.side === 1 ? 'CROSS STITCH' : 'COFFEE ABODE'
  return FROM_RENDERS[(order * 2 + (bay.side === 1 ? 1 : 0)) % FROM_RENDERS.length]
}
