import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Drive,TICK} from '../src/drive.js'
import {bikeSpec} from '../src/bike.js'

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
