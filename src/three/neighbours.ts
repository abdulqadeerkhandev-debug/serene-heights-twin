import { useCctv } from '../lib/cctv'
import { useShow } from '../lib/showcase'
import { useProjectStore } from '../store/useProjectStore'

/**
 * Whether the buildings around the tower are drawn. The opening view is about
 * this building alone; the city is there to drive through, to see from a
 * window, behind the film's camera poses, and whenever the visitor asks for it.
 */
export function useNeighbours(): boolean {
  const looking = useCctv((state) => state.on)
  const shown = useShow((state) => state.city)
  return useProjectStore((state) => state.surroundings || state.driveMode || state.stageView === 'tour') || looking || shown
}
