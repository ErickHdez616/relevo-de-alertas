import {arrivalsByMinute,advance,clock,desk,move,note,replay,states} from './engine.js'
import {packets,primary,stops} from './data.js'

const $=selector=>document.querySelector(selector)
const args=new URL(location.href).searchParams
let en=args.get('lang')==='en'
const t=(es,english)=>en?english:es
let minute=stops.find(x=>String(x)===args.get('minute'))??10
let view=replay(packets,minute)
let session=advance(null,view)
let selected=view.tickets.find(x=>x.key===args.get('case'))?.key??primary
let order='receipt'
let explanation=''
let shown=0
const safe=text=>String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const labels=()=>({
  watch:t('Observar','Observe'),visit:t('Evaluar visita','Assess a visit'),
  clear:t('Recuperación','Recovered'),refresh:t('Actualizar','Refresh'),
  review:t('Revisar datos','Check data')
})
const stream=k=>k==='ROLL'?t('Rollo','Roll'):t('Conexión','Connection')
const caseName=k=>k.split('/')[0]+' · '+stream(k.split('/')[1])
const word=v=>v==='UP'?t('Normal','Normal'):t('Alerta','Alert')
const stat=s=>`<span class="tag ${s}"><i></i>${labels()[s]}</span>`

function why(row){
  const times=row.run
  const span=times.at(-1)-times[0]
  const code=row.support[0].id
  const other=view.arrived.filter(r=>r.id===code&&r.flag==='collision')
  return ({
    persistent:t(`Hay ${times.length} minutos distintos con alerta en una racha de ${span} min. Una persona debe evaluar la visita.`,
      `Alerts appear in ${times.length} distinct minutes across a ${span}-minute span. A person should assess the need for a visit.`),
    one:t('Solo hay un minuto con alerta en la racha actual. Dos avisos simultáneos cuentan una vez.',
      'Only one distinct minute of alert readings in the current run. Simultaneous alerts count once.'),
    short:t('La racha aún no abarca tres minutos. Hace falta otra observación.',
      'The current run spans less than three minutes. Another observation is needed.'),
    up:t('La observación más reciente muestra un estado normal. Conservo el historial para justificar el cierre.',
      'The newest observation is normal. The record retains the evidence behind the recovery.'),
    stale:t('La última alerta tiene más de seis minutos. Pide una lectura actual antes de evaluar una visita.',
      'The newest alert is more than six minutes old. Ask for a current reading before assessing a visit.'),
    conflict:t('Dos lecturas del mismo minuto se contradicen. El caso queda en revisión hasta aclarar la fuente.',
      'Two readings for the same minute disagree. Check the source before making a decision.'),
    collision:t(`El identificador ${code} aparece con datos distintos (${other.map(r=>r.unit).join(', ')}). Revisar ambos antes de actuar.`,
      `ID ${code} appears with different data (${other.map(r=>r.unit).join(', ')}). Check both before acting.`)
  })[row.why]
}

// Bin only events received at or before the selected cutoff.
// The large display and the handoff log share one cut of the original data.
const opening=!args.has('minute')&&!args.has('case')
function segments(){
 const active=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgcde','abc','abcdefg','abcdfg']
 const parts={
 a:'15,1 90,1 100,11 85,27 21,27 5,12',
 b:'102,14 106,19 106,79 95,90 80,76 80,34',
 c:'95,95 106,106 106,166 102,171 80,151 80,109',
 d:'20,158 85,158 100,174 90,184 15,184 5,173',
 e:'3,171 0,167 0,106 11,95 26,109 26,149',
 f:'3,14 26,34 26,76 11,90 0,79 0,19',
 g:'13,92.5 26,80 80,80 93,92.5 80,105 26,105'
 }
 let x=0,els=''
 for(const ch of clock(minute)){
   if(ch===':'){
     els+='<g fill="url(#amber)"><rect x="'+(x+3)+'" y="48" width="24" height="25" rx="4"/><rect x="'+(x+3)+'" y="113" width="24" height="25" rx="4"/></g>'
     x+=40
   }else{
     const mask=active[Number(ch)]
     els+='<g transform="translate('+x+' 0)">'+Object.keys(parts).map(k=>'<polygon class="'+(mask.includes(k)?'burn':'dim')+'" points="'+parts[k]+'"/>').join('')+'</g>'
     x+=115
   }
 }
 return '<svg class="digital" viewBox="0 0 494 185" role="img" aria-label="'+t('Corte a las ','Review time ')+clock(minute)+'"><defs><linearGradient id="amber" x1=".04" y1="0" x2=".1" y2="1"><stop stop-color="#ff8534"/><stop offset="1" stop-color="#ff3b18"/></linearGradient><pattern id="fins" width="1" height="3" patternUnits="userSpaceOnUse"><path d="M0 .49H1" stroke="#160000" opacity=".25" stroke-width=".54"/></pattern></defs>'+els+'<rect width="494" height="185" fill="url(#fins)"/></svg>'
}
function measureLabel(i,n){
 return clock(i)+' · '+n+(n===1?t(' aviso',' alert'):t(' avisos',' alerts'))
}
function signal(){
 const counts=arrivalsByMinute(view.arrived).slice(0,minute+1)
 const mx=Math.max(4,...counts)
 const nx=1200/(counts.length*5),bw=nx*.727
 let lamps=''
 for(let i=0;i<counts.length;i++){
   const n=counts[i]
   const label=measureLabel(i,n)
   lamps+='<g><title>'+label+'</title>'
   for(let j=0;j<5;j++){
     const height=n?Math.round(160*n/mx):1.8
     const x=(i*5+j*.866+.268)*nx+(nx-bw)/2
     const top=90-height/2
     lamps+='<rect fill="'+(n?'url(#hotline)':'#774335')+'" x="'+x.toFixed(1)+'" y="'+top+'" width="'+bw.toFixed(1)+'" height="'+height+'" rx="'+Math.min(height/2,bw/2).toFixed(1)+'"/>'
   }
   lamps+='</g>'
 }
 const desc=t('Avisos recibidos por minuto','Alerts received per minute')
 const legend=counts.map((n,m)=>clock(m)+' · '+n).join(' / ')
 const current=measureLabel(minute,counts[minute])
 const scrub='<input id="listen" type="range" min="0" max="'+minute+'" step="1" value="'+minute+'" aria-label="'+desc+'" aria-valuetext="'+current+'" style="--endcap:'+(50/counts.length)+'%">'
 return '<figure class="radio-wave"><div class="levels"><svg viewBox="0 0 1200 180" preserveAspectRatio="none" role="img" aria-label="'+desc+'. '+legend+'"><defs><linearGradient id="hotline" x1="0" y1="0" x2="1200" y2="10" gradientUnits="userSpaceOnUse"><stop stop-color="#ed341d"/><stop offset=".23" stop-color="#fb601d"/><stop offset=".51" stop-color="#ffac39"/><stop offset=".75" stop-color="#ff5d1a"/><stop offset="1" stop-color="#fa3611"/></linearGradient></defs>'+lamps+'</svg>'+scrub+'</div><figcaption><span>19:00</span><output for="listen">'+current+'</output><span>'+clock(minute)+'</span></figcaption></figure>'
}
function updateRadio(){
 const radio=$('#radio')
 if(!opening)return
 radio.hidden=false
 const heading=t('Cambio de turno','Shift change')
 radio.innerHTML='<div class="deck"><div class="clockface">'+segments()+'</div><div class="headunit"><h1>'+heading+'</h1><p>'+view.arrived.length+t(' avisos de las impresoras.',' printer alerts.')+'</p><a href="#desk">'+t('Abrir bitácora','View shift log')+'<svg aria-hidden="true" width="24" height="20" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M0 10h22M13 1l9 9-9 9"/></svg></a></div>'+signal()+'<div class="dial"><button id="backstep" aria-label="'+t('Un minuto antes','One minute earlier')+'" data-time="'+(minute-1)+'" '+(minute===8?'disabled':'')+'>−</button><span>'+t('Minuto de corte','Cutoff minute')+'</span><button id="frontstep" aria-label="'+t('Un minuto después','One minute later')+'" data-time="'+(minute+1)+'" '+(minute===20?'disabled':'')+'>+</button></div>'+(session.history.length?'<small class="caution">'+t('Retroceder reinicia los traspasos.','Going back resets all transfers.')+'</small>':'')+'</div>'
 const slider=$('#listen')
 const counts=arrivalsByMinute(view.arrived)
 const tracks=radio.querySelectorAll('.levels svg g')
 const readAt=i=>{
   const text=measureLabel(i,counts[i])
   slider.setAttribute('aria-valuetext',text)
   radio.querySelector('output').value=text
   tracks.forEach((el,pos)=>el.classList.toggle('heard',pos===i))
 }
 slider.addEventListener('input',()=>readAt(slider.valueAsNumber))
 readAt(minute)
}
function volume(){
  const totals=arrivalsByMinute(view.arrived)
  const top=Math.max(4,...totals)
  const bars=totals.map((n,m)=>{
    const h=m>minute?0:Math.round(n*60/top)
    const info=m>minute?t('Después del corte','After cutoff'):t(n+' mensajes',n+' messages')
    return `<g class="${m===minute?'now':m>minute?'future':'past'}"><title>${clock(m)} · ${info}</title>
      <rect x="${m*12+2}" y="5" width="8" height="67" rx="1" class="line-bg"/>
      <rect x="${m*12+2}" y="${72-h}" width="8" height="${h}" rx="1" class="line-n"/>
    </g>`
  }).join('')
  const desc=t('Mensajes por minuto','Messages per minute')
  const text=totals.slice(0,minute+1).map((n,i)=>clock(i)+', '+n).join(' · ')
  return `<figure class="volume">
    <figcaption>${desc}<strong>${view.arrived.length} ${t('en total','total')}</strong></figcaption>
    <svg viewBox="0 0 252 80" aria-label="${desc}: ${text}" role="img">
      ${bars}<path d="M${minute*12+1} 76h10" stroke="#ffc373" stroke-width="2.2" />
    </svg>
    <div class="scale" aria-hidden="true"><span>19:00</span><span>19:10</span><span>19:20</span></div></figure>`
}
function mast(){
  return `<section class="mast">
    <div class="title">
      <div class="kicker"><i></i>${t('Bitácora','Shift log')} <b>/</b> ${t('Impresoras de etiquetas','Label printers')}</div>
      <${opening?'h2':'h1'}>${t('Relevo de turno','Shift handoff')}</${opening?'h2':'h1'}>
      <p>${t('El aviso de las 19:01 llegó nueve minutos tarde. La hora de lectura cambia qué casos siguen abiertos.',
      'A 19:01 reading arrived nine minutes late. Event time changes which tickets stay open.')}</p>
    </div>
    ${volume()}
    <div class="timer">
      <div class="sub">${t('Hora de corte','Review time')}</div>
      <div class="when"><button id="prev" aria-label="${t('Minuto anterior','Previous minute')}" ${minute===8?'disabled':''}>−</button>
      <strong>${clock(minute)}</strong><button id="next" aria-label="${t('Siguiente minuto','Next minute')}" ${minute===20?'disabled':''}>+</button></div>
      <div class="times">${[8,10,12,13,15,20].map(m=>`<button class="time" id="time-${m}" data-time="${m}" aria-pressed="${minute===m}">${clock(m)}</button>`).join('')}</div>
      <small>${t('Retroceder reinicia los traspasos.','Going back resets all transfers.')}</small>
    </div>
  </section>`
}

function queue(){
  return `<aside class="queue">
    <div class="sectionhead"><h2>${t('Casos','Tickets')}</h2><span class="count">${view.tickets.length}</span></div>
    <div class="items">${view.tickets.map(({key,state},i)=>`<button class="item" id="case-${i}" data-key="${key}" aria-pressed="${selected===key}">
      <span>${caseName(key)}</span>${stat(state)}
    </button>`).join('')}</div>
    <div class="asidefoot">
      <div><span>${t('Mensajes recibidos','Messages received')}</span><b>${view.arrived.length}</b></div>
      <div><span>${t('Observaciones válidas','Valid observations')}</span><b>${view.stats.ok}</b></div>
      <div><span>${t('Repetidos','Replays')}</span><b>${view.stats.repeat}</b></div>
      <div><span>${t('ID en conflicto','Conflicting ID rows')}</span><b>${view.stats.collision}</b></div>
      <div><span>${t('Sin asignar','Unassigned')}</span><b>${view.stats.invalid}</b></div>
      ${view.quarantine.map(r=>`<p>${r.id} · ${t('Falta el equipo. Investigar por separado.','Device missing. Check separately.')}</p>`).join('')}
    </div>
  </aside>`
}

function chart(row){
  let lines=[...row.events]
  if(order==='observed')lines.sort((a,b)=>a.at-b.at||a.rx-b.rx)
  const cells=lines.map(r=>{
    const counted=row.support.includes(r)
    const delay=r.rx-r.at
    const clue=r.flag==='repeat'?t('Repetido','Replay'):r.flag==='collision'?t('ID en duda','ID conflict'):
      delay>0?'+'+delay+' min':t('Al instante','On time')
    return `<div class="stripe ${counted?'used':''} ${r.value==='UP'?'up':'alert'}">
      <span class="ref">${r.id}</span>
      <strong>${word(r.value)}</strong>
      <span>${clock(r.at)}</span>
      <span class="track" aria-hidden="true"><i style="left:${r.at*5}%;width:${delay*5}%"></i></span>
      <span>${clock(r.rx)}</span><span>${clue}</span>
      <span class="sr">${counted?t('Base del resultado','Used for this result'):t('Contexto','Context only')}</span>
    </div>`
  }).join('')
  return `<div class="chart" role="group" aria-label="${t('Cronología del caso','Ticket timeline')}">
    <div class="chart-top">
      <h3>${t('Dos relojes','Two clocks')}</h3>
      <div class="switch"><button id="receipt" aria-pressed="${order==='receipt'}">${t('Por llegada','By receipt')}</button><button id="observed" aria-pressed="${order==='observed'}">${t('Por lectura','By reading')}</button></div>
    </div>
    <div class="stripe guide"><span>ID</span><span>${t('Señal','Signal')}</span><span>${t('Lectura','Reading')}</span><span class="ruler"><b>:00</b><b>:10</b><b>:20</b></span><span>${t('Llegó','Received')}</span><span>${t('Detalle','Detail')}</span></div>
    ${cells}
    <div class="legend"><span><i></i>${t('Sustenta el estado','Current evidence')}</span><span>${t('La línea mide la demora, de 19:00 a 19:20.','The line shows delay on a 19:00 to 19:20 scale.')}</span></div>
  </div>`
}
function compare(row){
  const waiting=row.naive==='open'
  const disagree=waiting===(row.state==='clear')
  const diff=row.state==='review'?t('Datos en conflicto','Conflicting data'):disagree?
    waiting?t('Reapertura falsa','False reopening'):t('Cierre falso','False closure'):
    t('Misma condición de apertura','Same open or closed status')
  const ref=row.events.at(-1)
  return `<div class="comparison">
    <div class="last">
      <div class="sub">${t('Solo por llegada','Last receipt only')}</div>
      <div class="result">${waiting?t('Abierto','Open'):t('Cerrado','Closed')}</div>
      <p>${ref.id} · ${word(ref.value)} · ${clock(ref.rx)}</p>
      <span class="verdict ${disagree||row.state==='review'?'bad':''}">${diff}</span>
    </div>
    <div class="finding">
      <div class="sub">${t('Por hora de lectura','By observation time')}</div>
      <div class="result">${labels()[row.state]}</div>
      <p>${why(row)}</p>
    </div>
  </div>`
}
const kindLabel=k=>({
 offer:t('Solicitud a B','Request to B'),withdraw:t('Solicitud retirada','Request withdrawn'),void:t('La evidencia cambió. Traspaso anulado.','Evidence changed. Transfer cancelled.'),accept:t('El turno B aceptó.','Desk B accepted.')
})[k]
function handoff(row,record){
  const sent=record.stage==='offered'
  const received=record.stage==='accepted'
  const act=(kind,label)=>`<button data-version="${record.version}" data-action="${kind}" id="${kind}" class="${kind==='withdraw'?'outline':'cta'}">${label}</button>`
  const actions=sent?act('withdraw',t('Retirar','Withdraw'))+act('accept',t('Aceptar como B','Accept as B')):received?'':row.state==='clear'?'':act('offer',t('Proponer relevo','Request handoff'))
  const pending=sent?t('A conserva el caso hasta que B acepte.','A keeps the ticket until B accepts.'):received?t('B aceptó el caso. El historial sigue activo.','B accepted the ticket. The log stays active.'):
    row.state==='clear'?t('Caso recuperado. No necesita relevo.','Recovered. No transfer needed.'):t('El responsable actual conserva el caso hasta que acepte el siguiente turno.','The current owner keeps the ticket until the next desk accepts it.')
  const changes=session.history.filter(r=>r.key===row.key)
  return `<section class="handoff" id="relevo">
    <div class="handline"><div><div class="sub">${t('Responsable','Owner')} · v${record.version}</div><h3>${t('Turno','Desk')} ${desk(record)}</h3><p>${pending}</p></div>
      <div class="actions">${actions}</div></div>
    ${changes.length?`<ol>${changes.map(e=>`<li><time>${clock(e.minute)}</time><span>v${e.version}</span>${kindLabel(e.kind)}</li>`).join('')}</ol>`:''}
    <details id="notas" ${shown?'open':''}>
      <summary>${t('Nota para el siguiente turno','Handoff note')}</summary>
      <pre>${safe(note(row,record,minute,en))}</pre>
      <button id="download" class="outline">${t('Guardar nota y registro','Save note and log')}</button>
    </details>
  </section>`
}
function instructions(){
  const cards=[
    [t('Comprueba la hora','Check the time'),t('Cada impresora tiene dos señales independientes. Agrupa por equipo y tipo. Una recuperación interrumpe la serie. Dos alertas separadas por tres minutos o más permiten evaluar una visita si la última tiene seis minutos o menos.',
      'Each printer has two independent signals. Group by unit and signal. A recovery breaks a run. Two alerts spaced at least three minutes apart warrant a review if the latest is at most six minutes old.')],
    [t('El relevo de las 19:12','The 19:12 handoff'),t('A las 19:10, propón el relevo del rollo A1. Avanza a las 19:11 y a las 19:12. Un duplicado deja la solicitud intacta. La señal tardía cambia la evidencia y la anula. A las 19:13 puedes volver a proponer y aceptar.',
      'At 19:10 request a handoff for the A1 roll. Go to 19:11, then 19:12. A replay leaves the request intact. A late reading changes the evidence and cancels the request. At 19:13 request again and accept.')],
    [t('La alerta anterior','The earlier alert'),t('A las 19:16 revisa D4. Una alerta vieja llega después de la recuperación. En F6 dos lecturas incompatibles del mismo minuto exigen revisión. No se descartan alertas por su antigüedad sin dejar registro.',
      'At 19:16 check D4. An older alert arrives after recovery. In F6 two conflicting readings for the same minute require manual review. Old alerts remain in the log.')]
  ]
  return `<section id="procedimiento" class="guidebox">
    <h2>${t('Un relevo en tres pasos','A handoff in three steps')}</h2>
    <div class="cards">${cards.map(([title,copy],i)=>`<article><b>0${i+1}</b><h3>${title}</h3><p>${copy}</p></article>`).join('')}</div>
    <div class="bench">
      <span>${t('Efecto del orden de llegada','Impact of arrival order')}</span>
      <p>${t('Enumeré 15,360 combinaciones de tiempos y estados. Usar el último aviso recibido como criterio de cierre produjo 3,072 falsos cierres y 3,072 falsas aperturas. La reconstrucción coincidió con el cálculo independiente. Cada permutación tiene el mismo peso en el recuento.', 'I enumerated 15,360 time and status combinations. Using the last arrival alone led to 3,072 false closures and 3,072 false openings. Reconstruction matched an independent calculation. I weighted each arrival sequence equally.')}</p>
      <a href="https://github.com/ErickHdez616/relevo-de-alertas/blob/main/RULES.md">${t('Ver método y límites','See method and limits')}</a>
    </div>
  </section>
  <footer><span>${t('Escribí esta bitácora con apoyo de IA. Los relevos modifican el registro de la sesión. Erick Hernández.','I authored this log with AI assistance. Handoffs update this session’s record. Erick Hernández.')}</span><a href="https://github.com/ErickHdez616/relevo-de-alertas">${t('Código y documentación','Code and documentation')}</a></footer>`
}

function render(focus=''){
  updateRadio()
  const row=view.tickets.find(x=>x.key===selected)
  const record=session.owners[selected]
  document.documentElement.lang=en?'en':'es-MX'
  $('#lang').textContent=t('EN','ES')
  $('#lang').lang=t('en','es')
  $('#rules').textContent=t('Procedimiento','Method')
  $('#code').textContent=t('Código','Code')
  $('#mark').textContent=t('Relevo de alertas','Alert handoff')
  document.title=t('Relevo de alertas · Bitácora de turno','Alert handoff · Shift log')
  $('#desk').innerHTML=`${mast()}
    <div class="work">
      ${queue()}
      <section class="ticket">
        <div class="sectionhead">
          <h2>${caseName(selected)}</h2>
          <button class="reset" id="reset">${t('Reiniciar','Reset')}</button>
        </div>
        ${compare(row)}
        ${chart(row)}
        ${handoff(row,record)}
      </section>
    </div>
    ${instructions()}`
  $('#notas').addEventListener('toggle',e=>{shown=Number(e.target.open)})
  const current=`${clock(minute)}. ${caseName(selected)}. ${labels()[row.state]}. ${t('Turno','Desk')} ${desk(record)}. ${explanation}`
  $('#announce').textContent=current
  if(focus)document.getElementById(focus)?.focus({preventScroll:true})
}
function download(){
  const row=view.tickets.find(t=>t.key===selected)
  const report={source:"authored-shift-log",minute,selected,note:note(row,session.owners[selected],minute,en),ticket:row,history:session.history.filter(e=>e.key===selected),owner:desk(session.owners[selected])}
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download='handoff-'+selected.replace('/','-')+'-'+clock(minute).replace(':','')+'.json'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b||b.disabled)return
  let focus=b.id
  explanation=''
  if(focus==='lang')en=!en
  else if(focus==='receipt'||focus==='observed')order=focus
  else if(focus==='reset'){
    minute=10;view=replay(packets,minute);session=advance(null,view)
    selected=primary;order='receipt';shown=0
  }else if(focus==='download'){download();return}
  else if(b.dataset.key){
    selected=b.dataset.key
    if(matchMedia('(max-width: 760px)').matches)focus='reset'
  }
  else if(b.dataset.action){
    const kind=b.dataset.action
    session=move(session,selected,Number(b.dataset.version),kind)
    focus=kind==='offer'?'accept':kind==='accept'?'notas':'offer'
    explanation=kindLabel(kind)
  }else if(b.dataset.time||focus==='next'||focus==='prev'){
    const to=Number(b.dataset.time)||(minute+(focus==='next'?1:-1))
    if(!stops.includes(to))return
    const before=session
    if(to<minute){
      view=replay(packets,to);session=advance(null,view)
      explanation=t('Traspasos reiniciados.','Transfers reset.')
    }else{
      for(let m=minute+1;m<=to;m++){
        view=replay(packets,m)
        session=advance(session,view)
      }
      if(session.history.length>before.history.length)explanation=kindLabel('void')
    }
    minute=to
    if(minute===8&&focus==='backstep')focus='frontstep'
    if(minute===20&&focus==='frontstep')focus='backstep'
    if(!session.owners[selected])selected=primary
    if((minute===8&&focus==='prev')||(minute===20&&focus==='next'))focus='time-'+minute
  }else return
  if(location.protocol!=='file:'){
    const url=new URL(location.href)
    for(const [k,v] of Object.entries({lang:en?'en':'es',minute,case:selected}))url.searchParams.set(k,v)
    history.replaceState(null,'',url)
  }
  render(focus)
  if(focus==='notas')$('#notas summary').focus({preventScroll:true})
  if(b.dataset.key&&matchMedia('(max-width: 760px)').matches)$('.ticket').scrollIntoView({block:'start'})
})
render()
