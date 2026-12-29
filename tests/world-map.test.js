import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive,TICK} from '../src/drive.js'
import {LENGTH} from '../src/route.js'
import {MAP_W,MAP_H,mapPoint,pickDistance,clampMark} from '../src/world-map.js'

test('Every part of the route lands on the map and can be picked again',()=>{
  for(let d=0;d<=LENGTH-500;d+=500){
    const p=mapPoint(d)
    assert.ok(p.x>=0&&p.x<=MAP_W&&p.y>=0&&p.y<=MAP_H,`${d}`)
    const found=mapPoint(pickDistance(p.x,p.y))
    assert.ok(Math.hypot(found.x-p.x,found.y-p.y)<8,`${d}`)
  }
  assert.ok(clampMark(LENGTH)<LENGTH)
})

test('Reaching the flag announces arrival and clears it',()=>{
  const events=[]
  const s=new Drive(type=>events.push(type))
  s.trafficEnabled=false
  s.reset(1000)
  s.destination=1060
  for(let i=0;i<600;i++)s.tick({throttle:.6,brake:0,turn:0,hand:0},TICK)
  assert.equal(s.destination,null)
  assert.equal(events.filter(e=>e==='arrive').length,1)
})
