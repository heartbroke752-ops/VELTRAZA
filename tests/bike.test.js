import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Drive,TICK} from '../src/drive.js'
import {bikeSpec} from '../src/bike.js'
import {vehicleContact} from '../src/contact.js'
import {Scene} from 'three'
import {ContactTrails} from '../src/contact-trails.js'

test('The bike drives with its own figures, and only in free driving',()=>{
  const s=new Drive()
  s.trafficEnabled=false
  s.bike=true
  assert.equal(s.car,bikeSpec)
  s.reset(1000)
  for(let i=0;i<360;i++)s.tick({throttle:1,brake:0,turn:0,hand:0},TICK)
  assert.ok(s.kmh>60)
  s.reset(0,'trial')
  assert.notEqual(s.car,bikeSpec)
})

test('The converted model is complete and every texture is present',async()=>{
  const buf=await readFile(new URL('../public/models/bike.bin',import.meta.url))
  const size=buf.readUInt32LE(0),head=JSON.parse(buf.subarray(4,4+size))
  assert.equal(4+size+head.parts.reduce((n,p)=>n+p.n*32+p.i*4,0),buf.length)
  for(const group of ['body','front','rear'])assert.ok(head.parts.some(p=>p.group===group))
  for(const {tex} of head.parts)if(tex)await readFile(new URL('../public/models/'+tex,import.meta.url))
})

test('Traffic meets the bike as a narrow body',()=>{
  const gap=riding=>{
    const s=new Drive()
    s.bike=riding
    s.reset(1000)
    const car=s.traffic[0]
    s.traffic=[car]
    Object.assign(car,{d:s.d,l:s.l+1.55,speed:0,cruise:0,sideVel:0,yaw:0,rot:0,sign:1,ride:null})
    vehicleContact(s,car)
    return Math.abs(car.l-s.l)
  }
  assert.ok(gap(true)<1.6,'the bike passes where a car would touch')
  assert.ok(gap(false)>1.6)
})

test('The bike lays two tyre tracks on one line, the car four',()=>{
  const marks=riding=>{
    const s=new Drive()
    s.trafficEnabled=false
    s.bike=riding
    s.reset(1000)
    const t=new ContactTrails(new Scene(),{damp:{value:1},rain:{value:0}})
    const seen=[]
    t.mark=(time,old,p)=>seen.push(p.clone())
    const data={offset:.842,front:-1.202,rear:1.338}
    for(let i=0;i<40;i++){
      Object.assign(s,{time:i*.05,vel:20,d:1000+i,l:0,yaw:0,wetness:1})
      t.update(s,{data},new Map())
    }
    return new Set(t.prints.filter(f=>f.valid).map(f=>f.p.x.toFixed(2)+','+f.p.z.toFixed(2))).size
  }
  assert.equal(marks(true),2)
  assert.equal(marks(false),4)
})
