// Intake, reconstruction and shift ownership are three different operations.
// Minutes are local offsets within one hour in the log, not device timestamps.
export const states=Object.freeze(['review','visit','refresh','watch','clear'])
const actionOrder=new Map(states.map((s,i)=>[s,i]))
const validMinute=x=>Number.isInteger(x)&&x>=0&&x<60
const unitOK=x=>typeof x==='string'&&/^[A-Z][0-9]$/.test(x)
const idOK=x=>typeof x==='string'&&/^E[0-9]{2,4}$/.test(x)
const validChannel=x=>x==='ROLL'||x==='LINK'
const validValue=x=>x==='ALERT'||x==='UP'
const signature=({at,unit,line,value})=>JSON.stringify([at,unit,line,value])
const byMoment=(a,b)=>a.at-b.at||a.id.localeCompare(b.id)||a.rx-b.rx
const byReceipt=(a,b)=>a.rx-b.rx||a.pos-b.pos
const byKey=(a,b)=>actionOrder.get(a.state)-actionOrder.get(b.state)||a.key.localeCompare(b.key)
const distinct=arr=>[...new Set(arr)]

export const clock=m=>{
  if(!validMinute(m))throw new RangeError('clock')
  return '19:'+String(m).padStart(2,'0')
}

function classify(records,minute){
  const sorted=[...records].sort(byMoment)
  if(sorted.some(r=>r.flag==='collision')){
    return {state:'review',why:'collision',support:sorted.filter(r=>r.flag==='collision'),run:[]}
  }
  const valid=sorted.filter(r=>r.flag==='ok')
  const times=distinct(valid.map(r=>r.at))
  const conflict=times.filter(t=>distinct(valid.filter(r=>r.at===t).map(r=>r.value)).length>1)
  if(conflict.length)return {state:'review',why:'conflict',support:valid.filter(r=>conflict.includes(r.at)),run:[]}
  const last=valid.at(-1)
  if(!last)throw Error('No observation')
  if(last.value==='UP'){
    return {state:'clear',why:'up',support:[last],run:[]}
  }
  const edge=valid.findLast(r=>r.value==='UP')
  const tail=valid.filter(r=>r.at>(edge?.at??-1)&&r.value==='ALERT')
  const run=distinct(tail.map(r=>r.at))
  const support=(edge?[edge]:[]).concat(tail)
  // A new piece of evidence in an open run always invalidates an old offer.
  if(minute-last.at>6)return {state:'refresh',why:'stale',support,run}
  if(run.at(-1)-run[0]>=3)return {state:'visit',why:'persistent',support,run}
  return {state:'watch',why:run.length===1?'one':'short',support,run}
}

function group(key,records,minute){
  const sorted=[...records].sort(byReceipt)
  const result=classify(sorted,minute)
  const latest=sorted.at(-1)
  const naive=latest.value==='UP'?'clear':'open'
  const stamp=JSON.stringify([key,result.state,result.why,result.support.map(r=>[r.id,signature(r)])])
  return {key,events:sorted,naive,stamp,...result}
}

export function replay(input,minute){
  if(!Array.isArray(input)||!validMinute(minute))throw new TypeError('timeline')
  // If a receipt time is unknown the cutoff cannot be applied reliably.
  const arrived=input.map((r,pos)=>{
    if(!r||!validMinute(r.rx))throw new RangeError('receipt')
    return {...r,pos}
  }).filter(r=>r.rx<=minute).sort(byReceipt)
  const ids=new Map()
  for(const r of arrived){
    if(!idOK(r.id)||!unitOK(r.unit)||!validMinute(r.at)||r.at>r.rx||!validChannel(r.line)||!validValue(r.value)){
      r.flag='invalid'
      continue
    }
    if(!ids.has(r.id))ids.set(r.id,[])
    ids.get(r.id).push(r)
  }
  const groups=new Map()
  for(const versions of ids.values()){
    const seen=new Set()
    const ambiguous=distinct(versions.map(signature)).length>1
    for(const r of versions){
      const sig=signature(r)
      r.flag=ambiguous?'collision':seen.has(sig)?'repeat':'ok'
      seen.add(sig)
      const k=r.unit+'/'+r.line
      if(!groups.has(k))groups.set(k,[])
      groups.get(k).push(r)
    }
  }
  const tickets=Array.from(groups,([k,rs])=>group(k,rs,minute)).sort(byKey)
  const stats=Object.fromEntries(['ok','collision','invalid','repeat'].map(f=>[f,arrived.filter(r=>r.flag===f).length]))
  return {minute,tickets,arrived,stats,quarantine:arrived.filter(r=>r.flag==='invalid')}
}

export function advance(previous,view){
  if(!view||!validMinute(view.minute)||!Array.isArray(view.tickets))throw Error('view')
  if(previous&&previous.minute>view.minute)throw Error('Use a new session for an earlier cutoff')
  const owners=Object.create(null),history=previous?.history.slice()??[]
  for(const ticket of view.tickets){
    const prior=previous?.owners[ticket.key]
    const changed=prior&&prior.stamp!==ticket.stamp
    const pending=prior?.stage==='offered'
    const stage=changed&&pending?'open':prior?.stage??'open'
    const version=(prior?.version??0)+Number(!prior||changed)
    if(changed&&pending)history.push({minute:view.minute,key:ticket.key,version,kind:'void',state:ticket.state})
    owners[ticket.key]={stage,version,stamp:ticket.stamp,state:ticket.state}
  }
  return {minute:view.minute,history,owners}
}

// The outgoing and incoming desks act in separate steps. This shift log never
// grants device access, opens a real ticket or contacts any technician.
export function move(session,key,expected,kind){
  const old=session?.owners[key]
  if(!old||!Object.hasOwn(session.owners,key))throw Error('ticket')
  if(expected!==old.version)throw Error('revision')
  const next={offer:['open','offered'],withdraw:['offered','open'],accept:['offered','accepted']}
  if(!Object.hasOwn(next,kind)||old.stage!==next[kind][0])throw Error('transition')
  if(old.state==='clear')throw Error('closed')
  const version=old.version+1
  const owners=Object.assign(Object.create(null),session.owners,{[key]:{...old,stage:next[kind][1],version}})
  return {...session,owners,history:[...session.history,{minute:session.minute,key,version,kind,state:old.state}]}
}
export const desk=record=>record.stage==='accepted'?'B':'A'
export function note(ticket,record,minute,en=false){
  if(record.stamp!==ticket.stamp)throw Error('stale note')
  const [key,line]=ticket.key.split('/')
  const t=(a,b)=>en?b:a
  const label=line==='ROLL'?t('rollo','roll'):t('enlace','connection')
  const recommendation={
    visit:t('Pasar a una persona para evaluar una visita.','Ask a person to assess a visit.'),
    review:t('Resolver el conflicto de datos antes de decidir.','Resolve the evidence conflict before deciding.'),
    refresh:t('Pedir una lectura reciente.','Request a fresh reading.'),
    watch:t('Esperar otra observación independiente.','Wait for another independent observation.'),
    clear:t('Registrar la recuperación.','Record the recovery.')
  }[ticket.state]
  const refs=ticket.support.map(r=>r.id+' '+clock(r.at)+' '+r.value).join(' · ')
  const owner=desk(record)
  const stage=record.stage==='offered'?t('Cambio pendiente.','Transfer pending.'):record.stage==='accepted'?t('Cambio aceptado.','Transfer accepted.'):t('Sin solicitud.','No transfer requested.')
  return [`${clock(minute)} | ${key} · ${label} | ${t('Turno','Desk')} ${owner} | v${record.version}`,refs,recommendation,stage].join('\n')
}

// The shift spans 19:00 through 19:20 inclusive. Count every arrival,
// including duplicate or disputed messages. Event time is a separate axis.
export function arrivalsByMinute(received){
  const bins=Array(21).fill(0)
  for(const {rx} of received){
    if(!Number.isInteger(rx)||rx<0||rx>=bins.length)throw RangeError('receipt outside chart range')
    bins[rx]++
  }
  return bins
}
