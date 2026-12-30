import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { PlannedLeg } from './routePlan'

export function RoadMap({ legs, expanded = false }: { legs: PlannedLeg[]; expanded?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const signature = JSON.stringify(legs)
  useEffect(() => {
    const node=host.current
    if(!node) return
    const plan=JSON.parse(signature) as PlannedLeg[]
    const map=L.map(node,{attributionControl:true})
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© OpenStreetMap contributors'}).addTo(map)
    const bounds=L.latLngBounds([])
    const points=new Map<string,{name:string; position:L.LatLngTuple; index:number; loaded:boolean; role:string}>()
    const addPoint=(name:string,coords:[number,number],index:number,loaded:boolean,role:string)=>{
      const pos:[number,number]=[coords[1],coords[0]]
      const key=`${pos[0].toFixed(4)}:${pos[1].toFixed(4)}`
      const prior=points.get(key)
      if(!prior) points.set(key,{name,position:pos,index,loaded,role})
      else if(!prior.role.includes(role)) prior.role+=` / ${role}`
    }
    const present=plan.filter(leg=>leg.road?.geometry?.coordinates.length)
    // Draw the wider dashed empty legs first so loaded legs remain legible on overlapping roads.
    for(const leg of [...present].sort((a,b)=>Number(a.loaded)-Number(b.loaded))) {
      const coords=leg.road!.geometry!.coordinates
      const line=L.polyline(coords.map(([lon,lat])=>[lat,lon] as L.LatLngTuple),{color:leg.loaded?'#d65d2e':'#75879a',weight:leg.loaded?5:7,dashArray:leg.loaded?undefined:'9 10',opacity:.93}).addTo(map)
      bounds.extend(line.getBounds())
    }
    for(const leg of present) {
      const coords=leg.road!.geometry!.coordinates
      addPoint(leg.from,coords[0],leg.index+1,leg.loaded,leg.loaded?'Погрузка':leg.index===0?'База / выезд':'Выезд')
      addPoint(leg.to,coords[coords.length-1],leg.index+2,false,leg.loaded?'Выгрузка':leg.index===plan.length-1?'Возврат':'Погрузка')
    }
    for(const point of points.values()) {
      const icon=L.divIcon({className:'route-map-marker',html:`<span>${point.index}</span>`,iconSize:[26,26],iconAnchor:[13,13]})
      const tip=document.createElement('span');tip.textContent=`${point.name} · ${point.role}`
      L.marker(point.position,{icon,title:point.name}).bindTooltip(tip,{direction:'auto',offset:[0,-12],permanent:true}).addTo(map)
    }
    if(bounds.isValid()) map.fitBounds(bounds,{padding:[22,22],maxZoom:12});else map.setView([56.84,60.6],5)
    const timer=window.setTimeout(()=>map.invalidateSize(),70)
    return ()=>{window.clearTimeout(timer);map.remove()}
  },[signature,expanded])
  return <div ref={host} className={expanded?'road-map expanded':'road-map'} role="img" aria-label="Плановая карта всех участков рейса" />
}
