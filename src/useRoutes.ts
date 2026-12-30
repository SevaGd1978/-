import { useEffect, useMemo, useState } from 'react'
import { legKey, type RoadLeg } from './roads'

export function useRoadRoutes(pairs: { from: string; to: string }[]) {
  const signature = useMemo(() => JSON.stringify([...new Set(pairs.map(p => legKey(p.from,p.to)))].sort()), [pairs])
  const [routes, setRoutes] = useState<Record<string, RoadLeg>>({})
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const keys = JSON.parse(signature) as string[]
    const list = keys.map(key => { const [from,to] = key.split('\n'); return {from,to} })
    const controller = new AbortController()
    setRoutes({})
    setReady(list.length === 0)
    if (!list.length) return () => controller.abort()
    void (async () => {
      const next: Record<string,RoadLeg> = {}
      // API accepts up to 40 pairs. Process batches in order rather than overload routing servers.
      for (let i=0;i<list.length;i+=40) {
        if(controller.signal.aborted) return
        try {
          const response=await fetch('/api/routes',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pairs:list.slice(i,i+40)}),signal:controller.signal})
          if(response.ok) {
            const body=await response.json() as {routes?:RoadLeg[]}
            for(const leg of body.routes??[]) next[legKey(leg.from,leg.to)]=leg
          }
        } catch { if(controller.signal.aborted) return }
        if(!controller.signal.aborted) setRoutes({...next})
      }
      if(!controller.signal.aborted) setReady(true)
    })()
    return ()=>controller.abort()
  },[signature])
  return {routes,ready}
}
