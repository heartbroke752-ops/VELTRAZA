import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive,TICK} from '../src/drive.js'
import {heading} from '../src/route.js'

function car(){
  const s=new Drive()
  s.freeDrive=true
  s.trafficEnabled=false
  s.reset(1200)
  s.traffic=[];s.nearby=[];s.updateTraffic=()=>{}
  return s
}
function run(s,input,seconds){
  for(let i=0;i<seconds/TICK;i++)s.tick({throttle:0,brake:0,turn:0,hand:0,...input},TICK)
}

test('Holding the throttle alone never steers the car with the road',()=>{
  const s=car();s.reset(3000);s.traffic=[];s.nearby=[]
  const before=heading(s.d)+s.yaw
  run(s,{throttle:1},4)
  assert.ok(Math.abs(heading(s.d)+s.yaw-before)<.06,'heading drifted')
  assert.ok(Math.abs(s.steer)<.01)
})

test('A three point turn faces the car back down the road and it drives there',()=>{
  const s=car()
  // Forward on left lock, back on right lock, until the nose points home.
  for(let leg=0;leg<8&&Math.cos(s.yaw)>-.9;leg++){
    const back=leg%2===1
    const turn=back?1:-1
    for(let i=0;i<600&&Math.cos(s.yaw)>-.95;i++){
      const edge=Math.abs(s.l)>2.6&&Math.sign(s.l)===Math.sign(s.lat)
      if(edge&&i>30)break
      const fast=Math.abs(s.vel)>2.5
      s.tick({throttle:back||fast?0:.5,brake:back&&!fast?.6:0,turn,hand:0},TICK)
    }
    for(let i=0;i<600&&Math.abs(s.vel)>.05;i++)s.tick({throttle:back?.7:0,brake:back?0:.7,turn:0,hand:0},TICK)
    run(s,{},.6)
  }
  assert.ok(Math.cos(s.yaw)<-.8,`yaw ${s.yaw}`)
  const d=s.d
  for(let i=0;i<360;i++)s.tick({throttle:.5,brake:0,turn:Math.max(-1,Math.min(1,-Math.sin(s.yaw)*-2)),hand:0},TICK)
  assert.ok(s.d<d-5,`moved ${s.d-d}`)
  assert.ok(s.yaw>=-Math.PI-1e-9&&s.yaw<=Math.PI+1e-9)
  assert.equal(s.toggleCruise(),false)
  s.recover()
  assert.ok(Math.cos(s.yaw)<-.99&&s.l<0)
})
