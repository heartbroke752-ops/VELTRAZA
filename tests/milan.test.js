import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.location={search:'?map=milan'}
const {surveyAt,axes}=await import('../src/lagoon.js')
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
  assert.equal(lookouts.length,12)
  for(let start=0;start<=LENGTH;start+=CHUNK){
    const mesh=cityBlock(start),g=mesh.geometry,a=g.attributes.position.array
    assert.ok(g.index.count/3<12000)
    assert.equal(tunnelShade(start),0)
    for(let i=0;i<a.length;i+=3){
      assert.ok(Number.isFinite(a[i]+a[i+1]+a[i+2]))
      if(a[i+1]<3.25||a[i+1]>7)continue
      const {d,l}=surveyAt(a[i],a[i+2])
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
  for(const l of [-618,-96,-50,0,50,96,160,570,624,1400,3426]){
    s.l=l
    const frame=s.pair.frame(s,prefs,1000,false)
    if(l>3425)assert.equal(readFrame(frame),null)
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

test('nine avenues and both shorelines span 30 square kilometres without folded bends',async()=>{
  const {shore,avenues,islands}=await import('../src/city-route.js')

  const {project,nearest}=await import('../src/atlas.js')
  const {parkLink,spacing}=await import('../src/city-route.js')
  // Integrate the surveyed footprint including the connected parkland.
  // The northward shear at each world x preserves area.
  let area=0
  for(const {from,to,x} of islands)for(let d=from+4;d<to;d+=8){
    const east=x+(parkLink(d,x)?spacing-shore:shore)
    area+=8*(roadPoint(d,east).x-roadPoint(d,x-shore).x)
  }
  assert.ok(Math.abs(area-30e6)<.25e6)
  assert.equal(avenues.length,9)
  for(const {from,to,x} of islands){
    for(let d=from;d<to;d+=79)for(let l=x-shore;l<=x+shore;l+=19){
      const point=roadPoint(d,l),back=surveyAt(point.x,point.z)
      assert.ok(axes(d,l).b>0&&Math.abs(back.d-d)<.01&&Math.abs(back.l-l)<.01)
    }
  }
  for(let d=0;d<LENGTH-120;d+=173)for(const l of [-shore,shore])assert.ok(Math.abs(nearest(...project(d,l))-d)<4)
})

test('free drives turn inland at either end while timed events still finish',()=>{
  for(const end of [true,false]){
    const s=new Drive()
    s.freeDrive=true;s.trafficEnabled=false;s.reset(end?LENGTH-.1:.1)
    s.l=570;s.vel=12;s.yaw=s.camYaw=end?0:Math.PI
    for(let i=0;i<75;i++)s.tick()
    assert.ok(!s.finished&&s.d>9&&s.d<LENGTH-9)
    assert.equal(Math.cos(s.yaw)<0,end)
  }
  const t=new Drive()
  t.reset(LENGTH-.05,'trial');t.vel=15;t.tick()
  assert.ok(t.finished)
})

test('sidewalks allow driving while poles, signals and canal rails block the car',async()=>{
  const {cityContact}=await import('../src/city-contact.js')
  const s=new Drive()
  s.trafficEnabled=false;s.reset(600)
  s.l=6.2;cityContact(s)
  assert.equal(s.l,6.2)
  for(const [d,l] of [[609,5.75],[32,5.3],[32.4,-5.6],[89,102.3]]){
    s.d=d;s.l=l;s.vel=5;s.yaw=0;s.sideVel=0
    cityContact(s)
    assert.ok(s.vel<1,'post at '+d)
  }
  s.d=5100;s.l=-7.2;s.yaw=-Math.PI/2;s.vel=5
  cityContact(s)
  assert.ok(s.l> -6&&s.vel<1)
})

test('all five landmark districts have a drivable bridge to their neighbours',async()=>{
  const {bridge,islands,spacing,firstJunction,lastJunction,blockLength,sights,sightIslands,highlights,islandAt}=await import('../src/city-route.js')
  const {cityContact}=await import('../src/city-contact.js')
  assert.equal(new Set(highlights.map(id=>sightIslands[id])).size,5)
  for(const id of highlights){
    const {from,to}=islandAt(sightIslands[id]),d=sights[id][0]
    assert.ok(d>=from&&d+125<to)
    const mesh=cityBlock(d+80,null,null,sightIslands[id])
    mesh.geometry.computeBoundingBox()
    assert.ok(mesh.geometry.boundingBox.max.y>22)
    mesh.geometry.dispose()
  }
  for(const {x} of islands.slice(0,-1)){
    let count=0
    for(let j=firstJunction;j<=lastJunction;j+=blockLength){
      if(!bridge(j,x))continue
      count++
      for(let l=x+570;l<x+spacing-570;l+=2){
        const s={d:j,l,yaw:Math.PI/2,vel:5,sideVel:0,rot:0}
        cityContact(s)
        assert.ok(Math.abs(s.l-l)<.01&&Math.abs(s.d-j)<.01)
      }
    }
    assert.ok(count>=5)
  }
})

test('Silverlake houses span the districts and coast traffic stays on land',async()=>{
  const {islands}=await import('../src/city-route.js')
  const styles=new Set()
  const s=new Drive()
  for(const {from,to,x} of islands){
    for(let d=from;d<to;d+=320){
      const mesh=cityBlock(d,null,null,x)
      for(const plot of mesh.userData.plots)styles.add(plot.n%18)
      mesh.geometry.dispose()
    }
    s.reset(from+220);s.l=x;s.cityStream=false;s.updateTraffic(0)
    assert.ok(s.traffic.length>0)
    for(const t of s.traffic)assert.ok(t.d>=from&&t.d<to)
  }
  assert.equal(styles.size,18)
})

test('street coordinates preserve world speed on curves and on every lagoon crossing',async()=>{
  const {rates}=await import('../src/lagoon.js')
  const {islands,bridge,firstJunction,lastJunction,blockLength,avenues}=await import('../src/city-route.js')
  function check(d,l){
    const frame=axes(d,l),v=rates(frame,11,4),dt=.001
    const p=roadPoint(d,l),q=roadPoint(d+v.d*dt,l+v.l*dt)
    const dx=(q.x-p.x)/dt,dz=(q.z-p.z)/dt
    assert.ok(Math.abs(Math.hypot(dx,dz)-Math.hypot(11,4))<.08)
  }
  for(const {x,from,to} of islands){
    for(let d=from+34;d<to;d+=109)for(const a of avenues)check(d,x+a+2)
    for(let j=firstJunction;j<=lastJunction;j+=blockLength)if(bridge(j,x)){
      for(let l=630;l<775;l+=10)check(j,x+l)
    }
  }
})

test('scenic islets leave every bridge clear of land',async()=>{
  const {islets}=await import('../src/lagoon.js')
  const {islands,bridge,firstJunction,lastJunction,blockLength}=await import('../src/city-route.js')
  for(const {x} of islands)for(let j=firstJunction;j<=lastJunction;j+=blockLength)if(bridge(j,x)){
    for(let l=570;l<=830;l++){
      const p=roadPoint(j,x+l)
      for(const [a,b,w,h] of islets)assert.ok(Math.hypot((p.x-a)/w,(p.z-b)/h)>1.4,'islet near '+x+' / '+j)
    }
  }
})

test('diagonal lanes connect open intersections and stay clear of buildings and canal cuts',async()=>{
  const {diagonals,diagonalAt,channel,circleAt,through,islands,bridge}=await import('../src/city-route.js')
  const {cityContact}=await import('../src/city-contact.js')
  assert.ok(diagonals.length>100)
  for(const e of diagonals){
    for(let d=e.j+14;d<e.j+147;d+=4){
      const l=diagonalAt(d,e)
      assert.equal(channel(d,e.x),false)
      const s={d,l,yaw:e.step*Math.PI/4,vel:5,sideVel:0,rot:0}
      cityContact(s)
      assert.equal(s.l,l)
      assert.equal(s.d,d)
    }
    if(circleAt(e.j,e.l)){
      const s={d:e.j,l:e.l+1,yaw:0,vel:0,sideVel:0,rot:0}
      cityContact(s)
      assert.ok(s.l>e.l+4)
    }
  }
  for(const {x,from,to} of islands)for(let j=from+40;j<to;j+=160){
    if(bridge(j,x))assert.ok(through(j,x)&&through(j,x+1400))
  }
})

test('Grand Canal has continuous open water with bridges along its length',async()=>{
  const {parkLink,bridge}=await import('../src/city-route.js')
  let links=0
  for(let d=0;d<5120;d+=80){
    assert.equal(parkLink(d,0),false)
    assert.ok(roadPoint(d,775).x-roadPoint(d,625).x>90)
    if(bridge(d+40,0))links++
  }
  assert.ok(links>=8)
})
