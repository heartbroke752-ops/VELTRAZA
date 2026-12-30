import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.location={search:'?map=milan'}
const {sections,roadPoint,heading,tunnelShade,CHUNK,LENGTH}=await import('../src/route.js')
const {cityBlock}=await import('../src/milan.js')
const {newRoom,roomText,normalizeCode}=await import('../src/private-link.js')
const {lookouts}=await import('../src/lookouts.js')
const {avenueAt,avenue,junction}=await import('../src/city-route.js')
const {Drive}=await import('../src/drive.js')
const {RoadPair,readFrame}=await import('../src/road-pair.js')

test('Milan invites retain their route after formatting and paste',()=>{
  const code=newRoom()
  assert.match(code,/^ML[A-HJ-NP-Z2-9]{10}$/)
  assert.equal(normalizeCode(roomText(code).toLowerCase()),code)
  assert.equal(normalizeCode('https://example.org/?map=milan#join='+code),code)
})

test('Milan streams bounded blocks with clear traffic lanes across all six districts',()=>{
  assert.equal(sections[0].name,'Duomo')
  assert.equal(sections.at(-1).name,'Navigli')
  assert.equal(lookouts.length,8)
  for(let start=0;start<=LENGTH;start+=CHUNK){
    const mesh=cityBlock(start),g=mesh.geometry,a=g.attributes.position.array
    assert.ok(g.index.count/3<12000)
    assert.equal(tunnelShade(start),0)
    for(let i=0;i<a.length;i+=3){
      assert.ok(Number.isFinite(a[i]+a[i+1]+a[i+2]))
      if(a[i+1]<3.25||a[i+1]>7)continue
      let d=start+40
      for(let j=0;j<5;j++){
        const p=roadPoint(d),t=heading(d)
        d+=(a[i]-p.x)*Math.sin(t)-(a[i+2]-p.z)*Math.cos(t)
      }
      const p=roadPoint(d)
      const l=(a[i]-p.x)*Math.cos(heading(d))+(a[i+2]-p.z)*Math.sin(heading(d))
      assert.ok(Math.abs(l-avenueAt(l))>4.48&&(Math.abs(l)>avenue||Math.abs(d-junction(d))>5.95),'Obstruction near '+d)
    }
    g.dispose()
  }
})

test('Steer from the central road across the first intersection onto the east avenue',()=>{
  const s=new Drive()
  s.freeDrive=true;s.trafficEnabled=false;s.reset(20)
  s.vel=6
  for(let k=0;k<2520;k++){
    const turn=s.d>=33&&s.l<10&&s.yaw<1.4?1:s.l>89&&s.yaw>.13?-1:0
    s.tick({turn,throttle:s.vel<6?.19:0,brake:0,hand:0})
  }
  assert.ok(s.d>54&&Math.abs(s.l-avenue)<3&&s.vel>5)
  assert.equal(s.toggleCruise(),false)
  s.recover()
  assert.equal(avenueAt(s.l),avenue)
})

test('Private drive frames permit Milan side streets and bound invalid positions',()=>{
  const s=new Drive()
  s.pair=new RoadPair(0);s.reset(780,'pair')
  const prefs={paints:[0,0,0],designs:[[0,0,0],[0,0,0],[0,0,0]]}
  for(const l of [-96,-50,0,50,96,160]){
    s.l=l
    const frame=s.pair.frame(s,prefs,1000,false)
    if(l>101)assert.equal(readFrame(frame),null)
    else assert.equal(readFrame(frame).l,l)
  }
})

test('main game URL starts in Milan and the mountain link opens Silverlake',async()=>{
  const before=globalThis.location
  try{
    globalThis.location=new URL('https://veltraza-nine.vercel.app/')
    assert.equal((await import('../src/city-route.js?root')).milan,true)
    globalThis.location.search='?map=silverlake'
    assert.equal((await import('../src/city-route.js?mountain')).milan,false)
  }finally{globalThis.location=before}
})

test('continuous Milan map projects every avenue onto the correct route distance',async()=>{
  const {project,nearest}=await import('../src/atlas.js')
  for(let d=0;d<LENGTH-120;d+=137){
    for(const l of [-96,0,96])assert.ok(Math.abs(nearest(...project(d,l))-d)<=4)
  }
})
