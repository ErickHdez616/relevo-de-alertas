import test from 'node:test'
import assert from 'node:assert/strict'
import {replay,advance,move,note,desk,clock} from '../docs/engine.js'
import {packets,primary,stops} from '../docs/data.js'

const view=m=>replay(packets,m)
const get=(m,key=primary)=>view(m).tickets.find(t=>t.key===key)
const init=(m=10)=>advance(null,view(m))
const next=(s,kind,key=primary,v=s.owners[key]?.version)=>move(s,key,v,kind)
const packet=(n,at,rx=at,value='ALERT')=>({id:'E0'+n,unit:'X1',line:'ROLL',value,at,rx})
const one=(data,clock=10)=>replay(data,clock).tickets[0]

test('cortes con hora local sin fechas externas',()=>{
  assert.equal(clock(0),'19:00')
  assert.equal(clock(59),'19:59')
  for(const time of [null,undefined,NaN,-1,60,1.2,'15'])assert.throws(()=>clock(time))
})

test('no leer el futuro ni mutar los paquetes',()=>{
  const before=structuredClone(packets)
  for(const m of stops){
    const x=view(m)
    assert.equal(x.arrived.length,packets.filter(r=>r.rx<=m).length)
    assert.ok(x.arrived.every(r=>r.rx<=m))
  }
  assert.deepEqual(packets,before)
})

test('los totales explican los recibos de cada corte',()=>{
  for(const m of stops){
    const x=view(m)
    assert.equal(Object.values(x.stats).reduce((a,b)=>a+b,0),x.arrived.length)
    assert.equal(x.quarantine.length+x.tickets.reduce((n,t)=>n+t.events.length,0),x.arrived.length)
  }
  assert.deepEqual(view(20).stats,{ok:30,repeat:3,invalid:1,collision:2})
})

test('datos vacíos no inventan un incidente',()=>{
  assert.deepEqual(replay([],0).tickets,[])
  assert.deepEqual(replay([packet(1,1)],0).tickets,[])
})

test('sin hora de llegada fiable se rechaza el lote',()=>{
  for(const val of [null,false,-1,60,undefined,Infinity,'0'])assert.throws(()=>replay([{...packet(1,3),rx:val}],10))
  assert.throws(()=>replay({},8))
  assert.throws(()=>replay([],70))
})

test('sin unidad no se asigna el aviso a nadie',()=>{
  assert.equal(view(10).quarantine[0].id,'E17')
  assert.ok(view(10).tickets.every(t=>t.events.every(r=>r.id!=='E17')))
})

test('no se heredan unidades o categorías de registros parecidos',()=>{
  for(const change of [{at:11},{at:null},{id:''},{unit:'X1 '},{line:'roll'},{value:'RESET'},{unit:'__proto__'}]){
    const state=replay([{...packet(1,3),...change}],10)
    assert.equal(state.stats.invalid,1)
    assert.equal(state.tickets.length,0)
  }
})

test('dos categorías de la misma unidad permanecen separadas',()=>{
  assert.equal(get(10,'A1/LINK').state,'clear')
  assert.equal(get(10).state,'visit')
})

test('una repetición con el mismo contenido no mueve la evidencia',()=>{
  assert.equal(get(10).stamp,get(11).stamp)
  assert.equal(get(11).events.at(-1).flag,'repeat')
  assert.equal(get(11).support.length,3)
})

test('un identificador con dos equipos bloquea ambos casos',()=>{
  for(const key of ['G7/LINK','H8/LINK']){
    assert.equal(get(11,key).state,'review')
    assert.equal(get(11,key).why,'collision')
  }
})

test('si un id cambia de contenido se retiran sus dos versiones',()=>{
  const a=packet(1,3),b=packet(1,5)
  const x=replay([a,b],10)
  assert.equal(x.stats.collision,2)
  assert.equal(x.stats.ok,0)
  assert.equal(x.tickets[0].state,'review')
})

test('dos valores contrarios del mismo minuto se envían a revisión',()=>{
  assert.equal(get(10,'F6/LINK').why,'conflict')
  assert.equal(get(20,'E5/ROLL').state,'review')
})

test('dos avisos con distinto id en el mismo instante no confirman persistencia',()=>{
  const t=one([packet(1,10),packet(2,10)])
  assert.equal(t.state,'watch')
  assert.deepEqual(t.run,[10])
})

test('una sola lectura da lugar a espera, aunque el reloj avance',()=>{
  assert.equal(one([packet(1,4)]).state,'watch')
  assert.equal(one([packet(1,3)]).state,'refresh')
})

test('umbral de tres minutos entre observaciones',()=>{
  assert.equal(one([packet(1,6),packet(2,8)]).why,'short')
  assert.equal(one([packet(1,6),packet(2,9)]).why,'persistent')
})

test('lectura con seis minutos sigue vigente y con siete requiere actualización',()=>{
  assert.equal(get(10,'B2/ROLL').state,'visit')
  assert.equal(get(11,'B2/ROLL').state,'refresh')
})

test('el último mensaje recibido daría un cierre falso',()=>{
  const t=get(10)
  assert.equal(t.naive,'clear')
  assert.equal(t.state,'visit')
  assert.deepEqual(t.run,[3,8])
  assert.deepEqual(t.support.map(r=>r.id),['E15','E05','E12'])
})

test('una recuperación intermedia reduce la racha a un solo minuto distinto',()=>{
  assert.deepEqual(get(12).run,[8])
  assert.equal(get(12).state,'watch')
  assert.deepEqual(get(13).run,[8,13])
  assert.equal(get(13).state,'visit')
})

test('la recuperación final da paso a una nueva serie independiente',()=>{
  assert.equal(get(15).state,'clear')
  assert.deepEqual(get(18).run,[17])
  assert.deepEqual(get(20).run,[17,20])
})

test('una alerta antigua tampoco reabre por sí sola un caso resuelto',()=>{
  const t=get(16,'D4/LINK')
  assert.equal(t.naive,'open')
  assert.equal(t.state,'clear')
})

test('el resultado técnico no depende del orden del archivo',()=>{
  for(const m of stops){
    const fields=t=>[t.key,t.state,t.run,t.stamp]
    assert.deepEqual(view(m).tickets.map(fields),replay([...packets].reverse(),m).tickets.map(fields))
  }
})

test('empezar un traspaso no cambia de responsable',()=>{
  const s=init()
  const offered=next(s,'offer')
  assert.equal(s.history.length,0)
  assert.equal(desk(offered.owners[primary]),'A')
  assert.equal(desk(next(offered,'accept').owners[primary]),'B')
})

test('la repetición preserva una solicitud pendiente',()=>{
  const offered=next(init(),'offer')
  const after=advance(offered,view(11))
  assert.equal(after.owners[primary].stage,'offered')
  assert.equal(after.owners[primary].version,offered.owners[primary].version)
})

test('al llegar otro dato relevante se cancela solo el traspaso pendiente',()=>{
  const a=next(init(),'offer')
  const b=advance(a,view(12))
  assert.equal(b.owners[primary].stage,'open')
  assert.equal(b.history.at(-1).kind,'void')
  assert.equal(desk(b.owners[primary]),'A')
  assert.throws(()=>next(b,'accept',primary,a.owners[primary].version),/revision/)
})

test('si ya aceptó el segundo turno, conserva el equipo al cambiar el estado',()=>{
  const s=next(next(init(),'offer'),'accept')
  const end=advance(s,view(20))
  assert.equal(desk(end.owners[primary]),'B')
  assert.equal(end.history.length,2)
})

test('un cambio de vigencia sin nuevos avisos invalida una solicitud',()=>{
  const k='B2/ROLL'
  const pending=next(init(),'offer',k)
  assert.equal(advance(pending,view(11)).owners[k].stage,'open')
})

test('una aceptación repetida o atrasada no surte efecto',()=>{
  const s=next(init(),'offer')
  const accepted=next(s,'accept')
  assert.throws(()=>next(accepted,'accept',primary,s.owners[primary].version),/revision/)
  assert.throws(()=>next(accepted,'accept'),/transition/)
  assert.throws(()=>next(accepted,'offer'),/transition/)
})

test('se puede retirar y volver a ofrecer sin reutilizar una versión',()=>{
  const s=next(init(),'offer')
  const u=next(next(s,'withdraw'),'offer')
  assert.notEqual(u.owners[primary].version,s.owners[primary].version)
  assert.throws(()=>next(u,'accept',primary,s.owners[primary].version),/revision/)
})

test('no se puede transferir un caso resuelto ni volver al pasado',()=>{
  assert.throws(()=>next(init(15),'offer'),/closed/)
  assert.throws(()=>advance(init(),view(9)),/earlier/)
})

test('no se permite saltar un paso o insertar una acción ajena',()=>{
  const s=init()
  for(const a of ['accept','withdraw','then','__proto__','send','dispatch'])assert.throws(()=>next(s,a))
  assert.throws(()=>next(s,'offer','constructor'))
})

test('la nota conserva el responsable y el momento observado',()=>{
  const s=next(init(),'offer')
  const n=note(get(10),s.owners[primary],10,true)
  assert.match(n,/Desk A/)
  assert.match(n,/E15 19:01 UP/)
  assert.match(n,/Transfer pending/)
  assert.match(note(get(10),s.owners[primary],10),/Turno A/)
  assert.throws(()=>note(get(12),s.owners[primary],12),/stale/)
})

test('simular el relevo completo deja un historial verificable',()=>{
  let s=next(init(),'offer')
  for(const m of [11,12,13])s=advance(s,view(m))
  s=next(next(s,'offer'),'accept')
  assert.deepEqual(s.history.map(r=>[r.minute,r.kind]),[[10,'offer'],[12,'void'],[13,'offer'],[13,'accept']])
  assert.equal(desk(s.owners[primary]),'B')
})

import { arrivalsByMinute as histogram, replay as snapshot } from '../docs/engine.js'
import {packets as messages,stops as cutoffs} from '../docs/data.js'
import {test as checkBins} from 'node:test'
import * as binsAssert from 'node:assert/strict'
checkBins('timeline bins match all arrivals and exclude future receipts at every cutoff',()=>{
  for(const minute of cutoffs){
    const bins=histogram(snapshot(messages,minute).arrived)
    binsAssert.equal(bins.length,21)
    binsAssert.equal(bins.reduce((a,b)=>a+b,0),messages.filter(m=>m.rx<=minute).length)
    bins.forEach((n,i)=>binsAssert.equal(n,i<=minute?messages.filter(m=>m.rx===i).length:0))
  }
})
checkBins('late arrival stays in its receipt bin even when a different observation led to closure',()=>{
  const delay=messages.find(m=>m.id==='E15'),bins=histogram([delay])
  binsAssert.equal(bins[1],0)
  binsAssert.equal(bins[10],1)
  for(const rx of [-1,21,1.4,null,'10'])binsAssert.throws(()=>histogram([{rx}]),RangeError)
})
