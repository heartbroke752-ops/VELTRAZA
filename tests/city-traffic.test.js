import test from 'node:test'
import assert from 'node:assert/strict'
globalThis.location={search:'?map=milan'}
const {Drive}=await import('../src/drive.js')
const {phase,light}=await import('../src/city-traffic.js')
const {firstJunction,lastJunction,blockLength}=await import('../src/city-route.js')

test('all Milan junctions reserve an all-red pedestrian phase',()=>{
  for(let j=firstJunction;j<=lastJunction;j+=blockLength){
    for(let t=0;t<48;t+=.25){
      const a=light(j,t),b=light(j,t,true),p=phase(j,t)
      assert.ok(!a||!b)
      if(p>=36&&p<45)assert.equal(a+b,0)
    }
  }
})
test('cross traffic stops before the zebra crossing and resumes on green',()=>{
  const s=new Drive()
  s.reset(0)
  const advance=n=>{for(let k=0;k<n*120;k++)s.tick()}
  advance(14)
  const car=s.traffic.find(t=>Math.abs(t.d-40)<3&&t.l>12&&t.l<15)
  assert.ok(car&&car.speed<.1)
  advance(6)
  assert.ok(car.l<10&&car.speed>2)
  advance(4)
  assert.ok(Math.hypot(car.d-40,car.l)>10&&car.speed>3)
})
test('Milan streams two-way traffic on neighbourhood streets within a bounded fleet',()=>{
  const s=new Drive()
  s.reset(5000)
  const lanes=new Set(),cross=new Set()
  for(let i=0;i<120*96;i++){
    s.tick()
    if(i%120)continue
    assert.ok(s.traffic.length<100)
    for(const t of s.traffic){
      assert.ok(Number.isFinite(t.d+t.l+t.speed))
      if(t.edge){lanes.add(t.edge.id);cross.add(t.sign);assert.ok(t.q<=t.edge.length)}
    }
  }
  assert.ok(lanes.size>8)
  assert.equal(cross.size,2)
  s.trafficEnabled=false;s.tick()
  assert.equal(s.traffic.length,0)
  s.trafficEnabled=true;s.tick()
  assert.ok(s.traffic.length)
})


test('Traffic keeps continuous positions and headings while turning near the player',async()=>{
  const {roadPoint,heading}=await import('../src/route.js')
  for(const [d,l] of [[2650,0],[4100,-2800],[2300,1400]]){
    const s=new Drive(),last=new Map(),player=roadPoint(d,l)
    s.reset(d);s.l=l;s.cityStream=false
    let turns=0
    for(let frame=0;frame<900;frame++){
      s.time=frame/30
      s.updateTraffic(1/30)
      assert.ok(s.traffic.length<=26)
      for(const t of s.traffic){
        const p=roadPoint(t.d,t.l),yaw=heading(t.d,t.l)+t.yaw+(t.sign<0?Math.PI:0)
        const before=last.get(t)
        assert.ok(p.distanceTo(player)<292)
        if(before){
          assert.ok(p.distanceTo(before.p)<.55)
          assert.ok(Math.cos(yaw-before.yaw)>.998)
          if(before.edge!==t.edge)turns++
        }else if(frame)assert.ok(p.distanceTo(player)>170)
        last.set(t,{p,yaw,edge:t.edge})
      }
    }
    assert.ok(turns>0)
  }
})
