import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.location={search:'?map=milan'}
const {surveyAt,axes}=await import('../src/lagoon.js')
const {sections,roadPoint,heading,tunnelShade,CHUNK,LENGTH}=await import('../src/route.js')
const {cityBlock}=await import('../src/milan.js')
const {newRoom,roomText,normalizeCode}=await import('../src/private-link.js')
const {lookouts}=await import('../src/lookouts.js')
const {nearestStreet,nodes,roads,along,lots,itinerary}=await import('../src/quarters.js')
const {avenue,junction}=await import('../src/city-route.js')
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
      assert.ok(Math.abs(l)>4.48,'Race boulevard obstruction near '+d)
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
  assert.ok(nearestStreet(s.d,s.l).distance<2)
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

test('main URL and retired map links both start in Milan',async()=>{
  const before=globalThis.location
  try{
    globalThis.location=new URL('https://veltraza-nine.vercel.app/')
    assert.equal((await import('../src/city-route.js?root')).milan,true)
    globalThis.location.search='?map=silverlake'
    assert.equal((await import('../src/city-route.js?mountain')).milan,true)
  }finally{globalThis.location=before}
})

test('continuous Milan map projects every avenue onto the correct route distance',async()=>{
  const {project,nearest}=await import('../src/atlas.js')
  for(let d=0;d<LENGTH-120;d+=137){
    for(const l of [-96,0,96])assert.ok(Math.abs(nearest(...project(d,l))-d)<=4)
  }
})

test('Irregular neighbourhoods and both shorelines span 23.6 square kilometres without folded bends',async()=>{
  const {shore,islands}=await import('../src/city-route.js')

  const {project,nearest}=await import('../src/atlas.js')
  const {parkLink,spacing}=await import('../src/city-route.js')
  // Integrate the surveyed footprint including the connected parkland.
  // The northward shear at each world x preserves area.
  let area=0
  for(const {from,to,x} of islands)for(let d=from+4;d<to;d+=8){
    const east=x+(parkLink(d,x)?spacing-shore:shore)
    area+=8*(roadPoint(d,east).x-roadPoint(d,x-shore).x)
  }
  assert.ok(Math.abs(area-23.6e6)<.25e6)
  assert.ok(roads.length>1200)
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
  for(const [d,l] of [[609,5.75],[32,5.3],[32.4,-5.6]]){
    s.d=d;s.l=l;s.vel=5;s.yaw=0;s.sideVel=0
    cityContact(s)
    assert.ok(s.vel<1,'post at '+d)
  }
  s.d=960;s.l=623;s.yaw=Math.PI/2;s.vel=5
  cityContact(s)
  assert.ok(s.l<623&&s.vel<1)
})

test('all four landmark districts have a drivable bridge to their neighbours',async()=>{
  const {bridge,islands,spacing,firstJunction,lastJunction,blockLength,sights,sightIslands,highlights,islandAt}=await import('../src/city-route.js')
  const {cityContact}=await import('../src/city-contact.js')
  assert.equal(new Set(highlights.map(id=>sightIslands[id])).size,4)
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

test('Mint buildings span the districts and coast traffic stays on land',async()=>{
  const {islands}=await import('../src/city-route.js')
  const styles=new Set()
  const s=new Drive()
  for(const {from,to,x} of islands){
    for(let d=from;d<to;d+=320){
      const mesh=cityBlock(d,null,null,x)
      for(const plot of mesh.userData.plots)styles.add(plot.model)
      mesh.geometry.dispose()
    }
    s.reset(from+220);s.l=x;s.cityStream=false;s.updateTraffic(0)
    assert.ok(s.traffic.length>0)
    for(const t of s.traffic)assert.ok(t.d>=from&&t.d<to)
  }
  assert.equal(styles.size,12)
})

test('street coordinates preserve world speed on curves and on every lagoon crossing',async()=>{
  const {rates}=await import('../src/lagoon.js')
  const {islands,bridge,firstJunction,lastJunction,blockLength}=await import('../src/city-route.js')
  function check(d,l){
    const frame=axes(d,l),v=rates(frame,11,4),dt=.001
    const p=roadPoint(d,l),q=roadPoint(d+v.d*dt,l+v.l*dt)
    const dx=(q.x-p.x)/dt,dz=(q.z-p.z)/dt
    assert.ok(Math.abs(Math.hypot(dx,dz)-Math.hypot(11,4))<.08)
  }
  for(const {x,from,to} of islands){
    for(let d=from+34;d<to;d+=109)for(const a of [-570,-375,-81,0,232,561])check(d,x+a+2)
    for(let j=firstJunction;j<=lastJunction;j+=blockLength)if(bridge(j,x)){
      for(let l=630;l<775;l+=10)check(j,x+l)
    }
  }
})

test("Fontana Centrale has a clear plaza and a boulevard arrival",async()=>{
  const {fountain:f}=await import("../src/city-route.js")
  assert.ok(nearestStreet(f.d,f.l).distance>17)
  assert.ok(nearestStreet(f.arrival,0).distance<.01)
  assert.ok(lots.every(p=>Math.hypot(p.d-f.d,p.l-f.l)>=24))
})

test('Every neighbourhood connects to the start and houses clear the actual roads',()=>{
  const seen=new Set([nodes[0]])
  for(const p of seen)for(const e of p.links){seen.add(e.a);seen.add(e.b)}
  assert.equal(seen.size,nodes.length)
  assert.ok(roads.filter(e=>Math.abs(e.v)>.2&&Math.abs(e.u)>.2).length>600)
  assert.ok(lots.length>10000)
  for(const p of lots)assert.ok(nearestStreet(p.d,p.l).distance>=14.99)
  const path=itinerary({d:3520,l:-2800},{d:4160,l:1400})
  for(let i=2;i<path.length-1;i++)assert.ok(path[i].links.some(e=>e.a===path[i-1]||e.b===path[i-1]))
  for(const e of roads){
    const q=along(e,e.length/2)
    assert.ok(nearestStreet(q.d,q.l).distance<.001)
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

test('Monte Verde climbs above the lagoon and meets every bridge at sea level',async()=>{
  const {elevation,hillside,directionAt}=await import('../src/lagoon.js')
  const {quarter}=await import('../src/quarters.js')
  let peak=0,trees=0
  for(const e of roads)if(e.x===-2800){
    for(let t=0;t<=e.length;t+=5){
      const {d,l}=along(e,t)
      const h=elevation(d,l)
      if(e.kind==='bridge')assert.equal(h,0)
      assert.equal(roadPoint(d,l).y,3+h)
      const [grade]=hillside(d,l,directionAt(d,l,e.angle))
      assert.ok(Math.abs(grade)<.3)
      peak=Math.max(peak,h)
    }
  }
  assert.ok(peak>80)
  assert.ok(Math.abs(hillside(4280,-2799,0)[1])<.03)
  for(let d=2880;d<5440;d+=80)for(const p of quarter(d,-2800).trees){
    const near=nearestStreet(p.d,p.l)
    assert.ok(near.distance>near.e.w+1.4)
    trees++
  }
  assert.ok(trees>600)
})

test('The upper forest has rock cuts and continuous roadside protection clear of traffic',async()=>{
  const {quarter}=await import('../src/quarters.js')
  const {cityContact}=await import('../src/city-contact.js')
  let count=0,trees=0,rocks=0,hit=false
  for(let d=3760;d<5440;d+=80){
    const q=quarter(d,-2800)
    assert.equal(q.homes.length,0)
    assert.ok(q.junctions.every(n=>!n.signal&&!n.circle))
    trees+=q.trees.length
    for(const p of q.rocks){
      assert.ok(nearestStreet(p.d,p.l).distance>=p.r+7-.001)
      rocks++
    }
    for(const p of q.rails){
      count++
      for(const t of [p.t,p.t+5]){
        const a=along(p.e,t,p.side*(p.e.w+1.05))
        assert.ok(nearestStreet(a.d,a.l).distance>=4.5)
      }
      if(!hit&&p.e.kind==='main'){
        const s={d:p.d,l:p.l-1,vel:6,sideVel:0,rot:0,yaw:Math.PI/2,impact(){hit=true}}
        cityContact(s)
        assert.ok(s.l<p.l-1&&s.vel<1)
      }
    }
  }
  assert.ok(hit&&count>500&&trees>4000&&rocks>350)
})

test('Drive to Monte Verde from the cathedral over an unobstructed connected route',async()=>{
  const {cityContact}=await import('../src/city-contact.js')
  const {outskirts,traceLeg}=await import('../src/quarters.js')
  assert.equal(outskirts(0,0),0)
  assert.ok(outskirts(3400,-2800)>.5)
  const route=itinerary({d:0,l:0},{d:4280,l:-2800})
  assert.ok(route.some(n=>n.links?.some(e=>e.kind==='bridge')))
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],dz=b.d-a.d,dx=b.l-a.l
    traceLeg(a,b,route[i+1],1,(d,l)=>{
      const s={d,l,yaw:Math.atan2(dx,dz),vel:0,rot:0,sideVel:0}
      cityContact(s)
      assert.ok(Math.hypot(s.d-d,s.l-l)<.05,'Obstruction at '+d+', '+l)
    })
  }
})

test('Surface, dashes and signal distances meet across a streamed bend',async()=>{
  const {roadData}=await import('../src/road.js')
  const {quarter,roadSteps}=await import('../src/quarters.js')
  for(const [start,x] of [[80,0],[4240,-2800]]){
    const ends=[]
    for(const at of [start-80,start]){
      const packet=roadData(at,true,x)[0].packet
      let index=0
      for(const {e,lo,hi} of quarter(at,x).streets){
        const n=roadSteps(e,lo,hi)
        if(e.kind==='main'&&e.a.d<start&&e.b.d>start){
          const row=index+(at===start?0:n*7)
          const data=(values,stride)=>[...values.slice(row*stride,(row+7)*stride)]
          const uv=data(packet.uv,2)
          assert.equal(uv[1],start)
          ends.push([...data(packet.position,3),...uv,...data(packet.tone,3)])
        }
        index+=7*(n+1)
      }
    }
    assert.equal(ends.length,2)
    assert.deepEqual(ends[0],ends[1])
  }
})

test('Two-way curves meet at the same centre, tangent and kerb width on both sides',async()=>{
  const {roadWidth}=await import('../src/quarters.js')
  let count=0
  for(const n of nodes){
    if(n.links.length!==2||n.trim)continue
    count++
    const joins=n.links.map(e=>{
      const sign=n===e.a?1:-1,t=sign===1?0:e.length
      const a=along(e,t)
      assert.ok(Math.hypot(a.d-n.d,a.l-n.l)<.0001)
      return {x:sign*Math.sin(a.angle),z:sign*Math.cos(a.angle),w:roadWidth(e,t)}
    })
    const [a,b]=joins
    assert.ok(Math.hypot(a.x+b.x,a.z+b.z)<.0001)
    assert.ok(Math.abs(a.w-b.w)<.0001)
  }
  assert.ok(count>200)
})

test('City and mountain intersection openings align with each incoming street and contain no inverted faces',async()=>{
  const {junctionRim,roadData}=await import('../src/road.js')
  const {islands}=await import('../src/city-route.js')
  for(const n of nodes)if(n.trim){
    const rim=junctionRim(n)
    for(const [i,a] of n.arms.entries()){
      const t=a.sign>0?n.trim:a.e.length-n.trim
      for(const j of [-1,0,1]){
        const p=along(a.e,t,a.sign*j*a.e.w),q=rim[i*15+3+j*3]
        assert.ok(Math.hypot(p.d-q.d,p.l-q.l)<.0001)
      }
    }
  }
  for(const {x,from,to} of islands)for(let d=from;d<to;d+=80){
    const {position:p,index:i}=roadData(d,true,x)[0].packet
    for(let j=0;j<i.length;j+=3){
      const a=i[j]*3,b=i[j+1]*3,c=i[j+2]*3
      const area=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])
      if(!(area>0))assert.fail('Folded asphalt at '+x+' / '+d)
    }
  }
})

test('Minimap and GPS sampling tolerate fractional road endpoints',async()=>{
  const {traceStreet}=await import('../src/quarters.js')
  for(const e of roads){
    const n=Math.ceil(e.length/9)
    const q=along(e,n*e.length/n)
    assert.ok(Math.hypot(q.d-e.b.d,q.l-e.b.l)<.001)
    traceStreet(e.b,e.a,16,(d,l)=>assert.ok(Number.isFinite(d+l)))
  }
})

test('Dash stations continue through every two-way bend',()=>{
  for(const n of nodes){
    if(n.trim||n.links.length!==2)continue
    const [a,b]=n.links.map(e=>e.station+(n===e.b?e.direction*e.length:0))
    assert.ok(Math.abs(a-b)<.001)
  }
})

test('The east coast ends at Porta Romana without ghost bridge docks',async()=>{
  const {islands,bridge,sights,islandAt}=await import('../src/city-route.js')
  assert.equal(islands.length,4)
  assert.equal(islandAt(2800).x,1400)
  assert.equal(islandAt((await import("../src/city-route.js")).sightIslands[sights.findIndex(([,name])=>name.includes("Scala"))]).name,"Brera")
  for(let j=40;j<5760;j+=160)assert.equal(bridge(j,1400),false)
  assert.ok(nodes.every(p=>p.l<=2025))
})

test('Every shared neighbourhood mesh fits its streaming budget and includes a texture',async()=>{
  const {readFile}=await import('node:fs/promises')
  const {models}=await import('../src/milano-buildings.js')
  let total=0
  for(const name of models){
    const data=await readFile(new URL('../public/models/'+name+'.bin',import.meta.url))
    total+=data.length
    const n=data.readUInt16LE(),count=data.readUInt16LE(2)
    assert.ok(n>0&&count>0&&count%3===0&&count<=27000)
    const offset=4+10*n
    for(let i=0;i<count;i++)assert.ok(data.readUInt16LE(offset+i*2)<n)
    assert.equal(data.toString('ascii',offset+count*2+8,offset+count*2+12),'WEBP')
  }
  assert.ok(total<2400000)
})

test('Each distant building has its own matching facade tile and bounded geometry',async()=>{
  const {readFile}=await import('node:fs/promises')
  const {models,unpackSkyline}=await import('../src/milano-buildings.js')
  const data=await readFile(new URL('../public/models/skyline.bin',import.meta.url))
  assert.ok(data.length<160000)
  const {shapes,atlas}=unpackSkyline(data.buffer.slice(data.byteOffset,data.byteOffset+data.length))
  assert.equal(shapes.length,models.length)
  assert.equal(Buffer.from(atlas).toString('ascii',8,12),'WEBP')
  for(const [i,g] of shapes.entries()){
    const {position,uv}=g.attributes
    assert.ok(position.count>0&&position.count<=420)
    for(let j=0;j<uv.count;j++){
      assert.equal(Math.floor(uv.getX(j)*2),i%2)
      assert.equal(Math.floor(uv.getY(j)*6),Math.floor(i/2))
    }
    g.computeBoundingBox()
    assert.ok(g.boundingBox.min.y<.04&&g.boundingBox.max.y>.8)
  }
})

test('street gardens keep clear of roads and the animated fountain fits the block budget',async()=>{
  const {quarter}=await import('../src/quarters.js')
  for(const x of [-1400,0,1400]){
    let beds=0
    for(let d=0;d<5760;d+=80)for(const p of quarter(d,x).trees){
      if(!p.bed)continue
      assert.ok(p.k>0 && nearestStreet(p.d,p.l).distance>=8.2)
      beds++
    }
    assert.ok(beds>0)
  }
  const {geometry}=cityBlock(2640)
  const uv=geometry.attributes.uv
  const phases=new Set()
  for(let i=0;i<uv.count;i++)if(uv.getX(i)===11)phases.add(uv.getY(i))
  assert.ok(phases.size>=16)
  assert.ok(geometry.index.count/3<12000)
})
