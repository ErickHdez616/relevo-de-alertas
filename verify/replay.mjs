import { replay,advance,move,desk } from '../docs/engine.js'
import { packets,primary,stops } from '../docs/data.js'
import { createInterface } from 'node:readline'
import { stdin as input } from 'node:process'

// A separate implementation produces the fixtures, including observed truth.
const rl=createInterface({input,crlfDelay:Infinity})
for await (const line of rl){
  const cases=JSON.parse(line)
  const result=cases.map(([obs,order,clock])=>{
    const feed=order.map((i,p)=>({
      rx:8+p,at:[0,1,3,4,8][i],id:'E0'+i,unit:'A1',line:'ROLL',value:obs[i]?'ALERT':'UP'
    }))
    const base=replay(feed,clock).tickets[0]
    const copy=replay([...feed,{...feed[0],rx:clock}],clock)
    return [base.state,base.naive,base.run,base.stamp===copy.tickets[0].stamp,copy.stats.repeat]
  })
  process.stdout.write(JSON.stringify(result)+'\n')
}

const trace=[]
for(const t of stops){
  const {arrived,tickets,stats}=replay(packets,t)
  trace.push([t,arrived.length,stats,tickets.map(x=>[x.key,x.state,x.naive]).sort()])
}
let at=advance(null,replay(packets,10))
const v=s=>s.owners[primary].version
at=move(at,primary,v(at),'offer')
at=advance(at,replay(packets,11))
at=advance(at,replay(packets,12))
at=advance(at,replay(packets,13))
at=move(at,primary,v(at),'offer')
at=move(at,primary,v(at),'accept')
process.stdout.write(JSON.stringify({trace,history:at.history,owner:desk(at.owners[primary])})+'\n')
