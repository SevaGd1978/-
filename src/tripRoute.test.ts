import assert from 'node:assert/strict'
import {
  finalizeTripRoute,
  tripOdometerKm,
  tripRoadPairs,
  tripRouteLabel,
  validateTripRoute,
} from './tripRoute.ts'
import type { Trip } from './types.ts'
import { routePlan, planDistance } from './routePlan'
import { legKey, type RoadLeg } from './roads'

const round1: Trip = {
  id: 't1',
  number: 'Р-1',
  date: '2026-11-01',
  from: 'Казань',
  to: '',
  routeKind: 'round1',
  load1: 'Нижний Новгород',
  unload1: 'Самара',
  load2: '',
  unload2: '',
  returnCity: '',
  odometerLoad1: 100_000,
  odometerUnload1: 100_400,
  odometerLoad2: null,
  odometerUnload2: null,
  vehicleId: 'v1',
  driverId: 'd1',
  customer: 'Заказчик',
  cargo: 'Груз',
  weightTons: 10,
  rate: 50_000,
  payDue: '',
  status: 'planned',
  note: '',
}

assert.equal(validateTripRoute(round1), null)
const done = finalizeTripRoute(round1)
assert.equal(done.to, 'Казань')
assert.equal(tripRoadPairs(done).length, 3)
assert.match(tripRouteLabel(done), /погр\. Нижний Новгород/)
assert.equal(tripOdometerKm(done), 400)

const round2 = finalizeTripRoute({
  ...round1,
  routeKind: 'round2',
  load2: 'Уфа',
  unload2: 'Челябинск',
  odometerLoad2: 100_500,
  odometerUnload2: 100_900,
})
assert.equal(tripRoadPairs(round2).length, 5)
assert.equal(tripOdometerKm(round2), 900)

const plan=routePlan(round2,{})
assert.deepEqual(plan.map(leg=>leg.loaded),[false,true,false,true,false])
assert.equal(planDistance(plan),null)
const roads:Record<string,RoadLeg>={}
plan.forEach((leg,i)=>{roads[legKey(leg.from,leg.to)]={...leg,km:(i+1)*100,minutes:null,federalKm:null,geometry:null}})
const complete=routePlan(round2,roads)
assert.equal(planDistance(complete),1500)
assert.equal(planDistance(complete.filter(l=>l.loaded)),600)
assert.equal(planDistance(complete.filter(l=>!l.loaded)),900)
assert.equal(planDistance([]),0)
const direct=finalizeTripRoute({...round1,routeKind:'direct',to:'Самара'})
assert.equal(routePlan(direct,{}).length,1)
assert.equal(routePlan(direct,{})[0].loaded,true)
console.log('tripRoute and route-plan tests ok')
