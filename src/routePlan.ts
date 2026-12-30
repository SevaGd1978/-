import { legKey, type RoadLeg } from './roads'
import { tripRoadPairs } from './tripRoute.ts'
import type { Trip } from './types'

/** A direct trip is loaded; in a circle, each loading → unloading leg is loaded. */
export function routePlan(trip: Trip, routes: Record<string, RoadLeg>) {
  return tripRoadPairs(trip).map((pair, index) => ({
    ...pair,
    index,
    loaded: (trip.routeKind ?? 'direct') === 'direct' || index % 2 === 1,
    road: routes[legKey(pair.from, pair.to)],
  }))
}
export type PlannedLeg = ReturnType<typeof routePlan>[number]

export function planDistance(legs: PlannedLeg[]) {
  if (!legs.length) return 0
  if (legs.some(leg => leg.road?.km == null)) return null
  return Math.round(legs.reduce((sum,leg) => sum + (leg.road?.km ?? 0), 0))
}
