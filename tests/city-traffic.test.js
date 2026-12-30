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
  const car=s.traffic.find(t=>t.loop===40&&t.d<50&&t.l>12&&t.l<15)
  assert.ok(car&&car.speed<.1)
  advance(6)
  assert.ok(car.l<0&&car.speed>5)
})
test('Milan streams all avenues and both cross street directions within a bounded fleet',()=>{
  const s=new Drive()
  s.reset(5000)
  const lanes=new Set(),cross=new Set()
  for(let i=0;i<120*96;i++){
    s.tick()
    if(i%120)continue
    assert.ok(s.traffic.length<100)
    for(const t of s.traffic){
      assert.ok(Number.isFinite(t.d+t.l+t.speed))
      if(t.loop==null)lanes.add(t.lane)
      else if(Math.abs(t.l)<80)cross.add(t.sign)
    }
  }
  assert.deepEqual(lanes,new Set([-98,-2,2,98]))
  assert.equal(cross.size,2)
  s.trafficEnabled=false;s.tick()
  assert.equal(s.traffic.length,0)
  s.trafficEnabled=true;s.tick()
  assert.ok(s.traffic.length)
})
