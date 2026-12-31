// Streets are a planar graph. District boundaries and the race boulevard
// are constraints, not templates for local street or house placement.
import {fountain,islands,sights,sightIslands,sightOffsets,bridge,spacing,milan} from './city-route.js'
const {hypot,abs,min,max,atan2}=Math
let seed=81754
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
export const roads=[],nodes=[],lots=[]
const buckets=new Map(),parcels=new Map()
const key=(d,l)=>Math.floor(d/80)*100+Math.floor(l/80)
function put(map,k,p){
  if(!map.has(k))map.set(k,[])
  map.get(k).push(p)
}
function node(d,l){
  const n={d,l,links:[],id:nodes.length}
  nodes.push(n)
  return n
}
function join(a,b,x,w,kind='street'){
  const length=hypot(b.d-a.d,b.l-a.l)
  const u=(b.d-a.d)/length,v=(b.l-a.l)/length
  const e={a,b,x,w,kind,length,u,v,angle:atan2(v,u),id:roads.length}
  roads.push(e);a.links.push(e);b.links.push(e)
  return e
}
// Survey a circular fillet between the two tangency points. Both
// half-arcs share a centre, a radius and a common section at the join.
const TAU=2*Math.PI
const wrap=a=>a-TAU*Math.round(a/TAU)
function surveyCorners(){
  buckets.clear()
  for(const n of nodes){
    const arms=n.links.map(e=>{
      const sign=e.a===n?1:-1
      const angle=atan2(e.v*sign,e.u*sign)
      return {e,sign,angle,u:e.u*sign,v:e.v*sign}
    }).sort((a,b)=>a.angle-b.angle)
    n.arms=arms
    n.trim=0
    if(arms.length<2)continue
    if(arms.length!==2||arms.some(a=>a.e.kind!=='street')){
      n.trim=n.circle?16:n.signal?6:16
      continue
    }
    const [a,b]=arms,theta=abs(wrap(a.angle-b.angle))*.5
    const run=min(62,a.e.length*.46,b.e.length*.46)
    const radius=run*Math.tan(theta),sweep=Math.PI/2-theta
    const k=run/(2*Math.cos(theta)**2)
    const d=n.d+k*(a.u+b.u),l=n.l+k*(a.v+b.v)
    const width=(a.e.w+b.e.w)/2
    for(const arm of arms){
      const {e,sign,u,v}=arm
      const angle=atan2(n.l+v*run-l,n.d+u*run-d)
      const spin=Math.sign(Math.cos(angle)*v-Math.sin(angle)*u)
      e[sign===1?'first':'last']={d,l,radius,spin,angle,sweep,run,width,len:sweep*radius}
    }
    const bend=alongArc(a.sign===1?a.e.first:a.e.last,0,a.sign,0)
    n.d=bend.d;n.l=bend.l
  }
  for(const e of roads){
    e.lead=e.first?.len||0
    e.tail=e.last?.len||0
    e.length+=e.lead+e.tail-(e.first?.run||0)-(e.last?.run||0)
    const a=e.first?alongArc(e.first,e.lead,1,0):e.a
    e.d0=a.d;e.l0=a.l
    const pad=e.first||e.last?65:0
    for(let i=Math.floor((min(e.a.d,e.b.d)-pad)/80);i<=Math.floor((max(e.a.d,e.b.d)+pad)/80);i++)
      for(let j=Math.floor((min(e.a.l,e.b.l)-pad)/80);j<=Math.floor((max(e.a.l,e.b.l)+pad)/80);j++)put(buckets,i*100+j,e)
  }
}
function alongArc(c,t,sign,offset){
  const a=c.angle+c.spin*(t/c.radius-c.sweep)
  const r=c.radius-offset*c.spin*sign
  return {d:c.d+r*Math.cos(a),l:c.l+r*Math.sin(a),angle:a+c.spin*sign*Math.PI/2}
}
export function along(e,t,offset=0){
  if(e.first&&t<e.lead)return alongArc(e.first,t,1,offset)
  if(e.last&&e.length-t<e.tail)return alongArc(e.last,e.length-t,-1,offset)
  return {d:e.d0+(t-e.lead)*e.u-offset*e.v,l:e.l0+(t-e.lead)*e.v+offset*e.u,angle:e.angle}
}
export function roadWidth(e,t){
  if(e.first&&t<e.lead)return e.first.width+(e.w-e.first.width)*t/e.lead
  if(e.last&&e.length-t<e.tail)return e.last.width+(e.w-e.last.width)*(e.length-t)/e.tail
  return e.w
}
let querySerial=0
export function nearestStreet(d,l){
  let best=Infinity,answer
  const k=key(d,l)
  const tag=++querySerial
  function check(e){
    if(e.checked===tag)return
    e.checked=tag
    const t=max(e.lead,min(e.length-e.tail,e.lead+(d-e.d0)*e.u+(l-e.l0)*e.v))
    consider(e,t)
    if(e.first)arc(e,e.first,true)
    if(e.last)arc(e,e.last,false)
  }
  function arc(e,c,first){
    const a=wrap(atan2(l-c.l,d-c.d)-c.angle)*c.spin
    const t=min(c.len,max(0,(a+c.sweep)*c.radius))
    consider(e,first?t:e.length-t)
  }
  function consider(e,t){
    const p=along(e,t),q=(d-p.d)**2+(l-p.l)**2
    if(q<best){best=q;answer={...p,e,t,distance:Math.sqrt(q)}}
  }
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const list=buckets.get(k+i*100+j)
    if(list)for(const e of list)check(e)
  }
  if(best>6400)for(const e of roads)check(e)
  return answer
}
export function nearbyLots(d,l,fn){
  const k=key(d,l)
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const list=parcels.get(k+100*i+j)
    if(list)for(const p of list)fn(p)
  }
}
// Shared stations keep kerbs and pavement on the asphalt boundary.
// Bridges span more world metres per survey metre than inland streets.
export function roadSteps(e,lo,hi){
  return Math.max(1,Math.ceil((hi-lo)/(e.kind==='bridge'?.8:hi<=e.lead||lo>=e.length-e.tail?1.1:3.5)))
}
export function outskirts(d,l){
  const west=min(1,max(0,(-l-1460)/1250))
  const north=min(1,max(0,(d-2830)/930))
  return west*(.26+.74*north)
}
const blocks=new Map()
export function quarter(start,x){
  const k=start*10000+x
  if(!blocks.has(k))blocks.set(k,{streets:[],homes:[],junctions:[],trees:[],rails:[],rocks:[]})
  return blocks.get(k)
}
const dist=(a,b)=>hypot(a.d-b.d,a.l-b.l)
const orient=(a,b,c)=>(b.d-a.d)*(c.l-a.l)-(b.l-a.l)*(c.d-a.d)
function reserve(d,l,x,r){
  return sights.some(([at],i)=>sightIslands[i]===x&&abs(d-at-105)<r+49&&abs(l-x-sightOffsets[i])<r+49)
}
const docks=new Map()
function layout({from,to,x}){
  const spine=[node(from,x)]
  let last=from
  for(let d=from+40;d<to;d+=160){
    if(d-from===40||(!x&&d===200)||d-last>=460||d-last>=300&&random()<.56){
      const n=node(d,x)
      n.signal=true;spine.push(n);last=d
    }
  }
  spine.push(node(to,x))
  for(let i=1;i<spine.length;i++)join(spine[i-1],spine[i],x,4.585,'main')
  for(const side of [-1,1]){
    const points=spine.slice(1,-1),local=[]
    const add=(d,r)=>{
      const p=node(d,x+side*r);points.push(p);return p
    }
    const connect=(a,b,w)=>local.push(join(a,b,x,w))
    for(const p of spine.slice(1,-1)){
      const q=add(p.d,!x&&p.d<=200?96:100+random()*44)
      connect(p,q,4.6)
      if(!x&&p.d===200)connect(points[points.length-2],q,4.58)
    }
    for(let d=from+40;d<to;d+=160){
      const left=side===1?x:x-spacing
      if(bridge(d,left)){
        const p=add(d,570)
        docks.set(d*10000+x+570*side,p)
        if(side===-1)join(docks.get(d*10000+x-830),p,left,5.5,'bridge')
      }
    }
    // A climbing road loops back to the boulevard at both ends.
    if(x===-2800&&side===-1){
      const turns=[[3750,230],[3890,435],[4040,472],[4150,250],[4290,195],
        [4390,394],[4490,477],[4620,416],[4760,206],[4880,215],[5020,404],[5190,445],[5340,235]]
      const ends=points.filter(p=>p.l<x)
      const anchor=d=>ends.reduce((a,b)=>abs(a.d-d)<abs(b.d-d)?a:b)
      let prev=anchor(3750)
      for(const [d,r] of turns){
        const next=add(d,r)
        connect(prev,next,4.45);prev=next
      }
      connect(prev,anchor(5340),4.45)
    }
    // Unequal parcels grow from scattered centres. A minimum spanning
    // tree connects the neighbourhood, then short chords close the loops.
    for(let i=0;i<(to-from)*.38;i++){
      const d=from+26+random()*(to-from-52),l=110+random()*478
      if(x===-2800&&d>3700&&side<0)continue
      const gap=94+random()*56
      if(points.every(p=>dist(p,{d,l:x+side*l})>gap))add(d,l)
    }
    const parent=new Map(points.map(p=>[p,p]))
    function root(p){
      while(parent.get(p)!==p)p=parent.get(p)
      return p
    }
    const link=(a,b)=>parent.set(root(a),root(b))
    for(const p of points)if(p.l===x)link(points[0],p)
    for(const e of local)link(e.a,e.b)
    const options=[]
    for(const a of points)for(const b of points){
      if(a.id>=b.id||a.l===x||b.l===x)continue
      const length=dist(a,b)
      if(length<380)options.push({a,b,length})
    }
    options.sort((a,b)=>a.length-b.length)
    for(const {a,b,length} of options){
      const required=root(a)!==root(b)
      if(!required&&x===-2800&&max(a.d,b.d)>3700)continue
      if(!required&&(length>207||a.links.length>=4||b.links.length>=4||random()<.32))continue
      if(local.some(e=>e.a===a&&e.b===b||e.a===b&&e.b===a||
        orient(a,b,e.a)*orient(a,b,e.b)<0&&orient(e.a,e.b,a)*orient(e.a,e.b,b)<0))continue
      const sharp=(a,b)=>a.links.some(e=>{
        const p=e.a===a?e.b:e.a
        return ((p.d-a.d)*(b.d-a.d)+(p.l-a.l)*(b.l-a.l))>.69*length*e.length
      })
      if(!required&&(sharp(a,b)||sharp(b,a)))continue
      connect(a,b,required?4.2:3.05+random()*.85);link(a,b)
    }
    for(const p of points){
      if(p.l===x||p.links.some(e=>e.kind!=='street'))continue
      if(p.links.length>=3&&random()<.13&&abs(p.l-x)!==570&&abs(p.l-x)>146)p.circle=true
    }
  }
}
// Carry a signed paint station around a two-road bend even if the
// adjoining edge was surveyed in the opposite direction.
function stripeStations(){
  for(const seed of roads){
    if(seed.station!==undefined)continue
    seed.station=seed.kind==='main'?seed.a.d:0
    seed.direction=1
    const stack=[seed]
    while(stack.length){
      const e=stack.pop()
      for(const n of [e.a,e.b]){
        if(n.trim||n.links.length!==2)continue
        const q=n.links.find(edge=>edge!==e)
        if(q.station!==undefined)continue
        const at=e.station+(n===e.b?e.length*e.direction:0)
        q.direction=e.direction*((n===e.b)===(n===q.a)?1:-1)
        q.station=at-(n===q.b?q.direction*q.length:0)
        stack.push(q)
      }
    }
  }
}
function build(){
  for(const region of islands)layout(region)
  surveyCorners()
  stripeStations()
  for(const n of nodes){
    const x=Math.round(n.l/spacing)*spacing
    quarter(Math.floor(n.d/80)*80,x).junctions.push(n)
  }
  for(const e of roads){
    const {x,a,b}=e,region=islands[x/spacing+2]
    // Split the straight part at stream boundaries. Each fillet is
    // kept intact in the section containing its midpoint.
    function section(lo,hi){
      if(hi-lo<1e-6)return
      const mid=along(e,(lo+hi)*.5)
      quarter(Math.floor(mid.d/80)*80,x).streets.push({e,lo,hi})
    }
    const start=max(a.trim,e.lead),end=e.length-max(e.tail,b.trim)
    section(0,e.lead)
    const cuts=[start,end]
    if(e.u){
      const p=along(e,start),q=along(e,end)
      for(let d=(Math.floor(min(p.d,q.d)/80)+1)*80;d<max(p.d,q.d);d+=80)
        cuts.push(start+(d-p.d)/e.u)
    }
    cuts.sort((a,b)=>a-b)
    for(let i=1;i<cuts.length;i++)section(cuts[i-1],cuts[i])
    section(e.length-e.tail,e.length)
    if(e.kind==='bridge')continue
    for(const side of [-1,1])for(let t=20+random()*10;t<e.length-16;t+=17+random()*9){
      const depth=10+random()*6,width=11+random()*6
      const {d,l,angle}=along(e,t,side*(e.w+6+depth*.5+random()*3))
      if(d<region.from+14||d>region.to-14||abs(l-x)>600||reserve(d,l,x,12))continue
      if(nearestStreet(d,l).distance<15)continue
      let occupied=false
      nearbyLots(d,l,p=>{if(hypot(p.d-d,p.l-l)<21)occupied=true})
      if(occupied)continue
      if(x===-2800&&d>3730&&random()<.87)continue
      const p={d,l,width,depth,angle,n:Math.floor(random()*180),side,style:random(),x}
      lots.push(p);put(parcels,key(d,l),p)
      quarter(Math.floor(d/80)*80,x).homes.push(p)
    }
  }
  // Back courts follow the same frontage as their street. Leave the
  // waterfront, monument squares and occasional gardens open.
  for(const front of lots.slice()){
    if(front.style<.15||front.x===-2800&&front.d>3700)continue
    const {x,side,angle}=front,region=islands[x/spacing+2]
    const shift=side*(26+random()*5)
    const d=front.d-Math.sin(angle)*shift,l=front.l+Math.cos(angle)*shift
    if(abs(l-x)>578||d<region.from+20||d>region.to-20||reserve(d,l,x,18))continue
    if(nearestStreet(d,l).distance<23)continue
    let occupied=false
    nearbyLots(d,l,p=>{if(hypot(d-p.d,l-p.l)<26)occupied=true})
    if(occupied)continue
    const p={...front,d,l,depth:21,width:22,n:Math.floor(random()*180),court:true,style:.6}
    lots.push(p);put(parcels,key(d,l),p)
    quarter(Math.floor(d/80)*80,x).homes.push(p)
  }
  // Plant matching rows outside the kerb. The collision model and map
  // use these same centres, including the gaps at street mouths.
  for(const e of roads){
    if(e.kind==='bridge')continue
    const woods=e.x===-2800&&e.a.d>3650
    if(!woods&&e.kind!=='main'&&e.id%3!==0)continue
    const spacing=woods?13:e.kind==='main'?24:33
    for(let t=20;t<e.length-16;t+=spacing)for(const side of [-1,1]){
      const offset=e.w+(woods?4+random()*6:3.7)
      const {d,l}=along(e,t,side*offset)
      if(abs(l-e.x)>600||nearestStreet(d,l).distance<offset-.3||reserve(d,l,e.x,0))continue
      let clear=true
      nearbyLots(d,l,p=>{if(hypot(d-p.d,l-p.l)<10.4)clear=false})
      if(clear)quarter(Math.floor(d/80)*80,e.x).trees.push({d,l,k:woods?1.7+random():1.52+random()*.25})
    }
  }
}
// Generate the reserve after the town so its density cannot move a city lot.
export const mountain=(d,l)=>d>=3760&&d<5440&&l>=-3425&&l<=-2175
function reserveForest(){
  for(const n of nodes)if(mountain(n.d,n.l))n.circle=n.signal=false
  for(const list of [lots,...parcels.values()]){
    for(let i=list.length-1;i>=0;i--)if(mountain(list[i].d,list[i].l))list.splice(i,1)
  }
  const block=d=>quarter(Math.floor(d/80)*80,-2800)
  for(let d=3760;d<5440;d+=80){
    const q=block(d)
    q.homes.length=0
    // Clusters leave occasional clear views into the valley.
    for(let i=0;i<310;i++){
      const z=d+random()*80,l=-3390+random()*1180
      if(nearestStreet(z,l).distance<11||Math.sin(z*.023+l*.011)+Math.cos(l*.035-z*.006)<-.98)continue
      q.trees.push({d:z,l,k:1.7+random()*1.56})
    }
    for(let i=0;i<14;i++){
      const z=d+random()*80,l=-3370+random()*1130
      const r=min(39,nearestStreet(z,l).distance-11)
      if(r>8)q.rocks.push({d:z,l,r,h:r*(.8+random()*1.7)})
    }
  }
  for(const e of roads){
    if(e.x!==-2800||e.kind==='bridge')continue
    const side=e.kind==='main'?1:e.a.l< -2800?-1:1
    // Continuous steel on the exposed edge, interrupted at junctions.
    for(let t=14;t+5<e.length-13;t+=5){
      const p=along(e,t+2.5,side*(e.w+1.05))
      if(!mountain(p.d,p.l)||nearestStreet(p.d,p.l).e!==e)continue
      block(p.d).rails.push({...p,e,t,side})
    }
    for(let t=24;t<e.length-23;t+=10){
      const r=5+random()*5
      const p=along(e,t,-side*(e.w+3+r))
      if(!mountain(p.d,p.l)||nearestStreet(p.d,p.l).distance<r+7)continue
      if(e.kind!=='main'&&random()<.5)continue
      block(p.d).rocks.push({...p,r,h:r*(1.1+1.1*random())})
    }
  }
}
function foothills(){
  for(const p of lots){
    const fade=outskirts(p.d,p.l)
    if(!fade)continue
    // Replace whole parcels so the map, collision checks and renderer
    // all agree about which houses became gardens.
    if(random()<fade*(p.court?1:.84))p.style=.04
  }
  for(let d=2880;d<3760;d+=80){
    const q=quarter(d,-2800)
    for(let i=0;i<260;i++){
      const z=d+random()*80,l=-3390+random()*1180
      if(random()>outskirts(z,l)**2||reserve(z,l,-2800,8)||nearestStreet(z,l).distance<11)continue
      let clear=true
      nearbyLots(z,l,p=>{if(hypot(p.d-z,p.l-l)<(p.style<.09?6:16))clear=false})
      if(clear)q.trees.push({d:z,l,k:1.5+random()*1.3})
    }
  }
}
// Infill is independent of the layout seed so it cannot move houses or
// change the mountain forest. Leave sight lines at junctions and monuments.
function cityGardens(){
  for(const e of roads){
    if(e.kind==='bridge'||e.x===-2800)continue
    const spacing=e.kind==='main'?13:24
    for(let t=24;t<e.length-22;t+=spacing)for(const side of [-1,1]){
      const {d,l}=along(e,t,side*(e.w+3.9))
      if(abs(l-e.x)>590||reserve(d,l,e.x,1)||hypot(d-fountain.d,l-fountain.l)<34)continue
      if(nearestStreet(d,l).distance<8.2)continue
      let clear=true
      nearbyLots(d,l,p=>{if(hypot(d-p.d,l-p.l)<11)clear=false})
      const start=Math.floor(d/80)*80
      for(const z of [start-80,start,start+80]){
        if(quarter(z,e.x).trees.some(p=>hypot(d-p.d,l-p.l)<10))clear=false
      }
      if(clear)quarter(start,e.x).trees.push({d,l,k:1.8+.35*Math.sin(t+e.id),bed:true})
    }
  }
  // Rear semicircle of the piazza, surveyed around the projection shear.
  for(const [d,l] of [[2708,16.7],[2716,24],[2721,31],[2723,36.7],[2721,40],[2715,40],[2707,37.4],[2698,32],[2689,25]]){
    quarter(Math.floor(d/80)*80,0).trees.push({d,l,k:2.05+.27*Math.sin(d),bed:true})
  }
}
if(milan){
  build();reserveForest();foothills()
  for(const list of [lots,...parcels.values(),...Array.from(blocks.values()).flatMap(q=>[q.homes,q.trees])]){
    for(let i=list.length-1;i>=0;i--){
      const p=list[i]
      if(hypot(p.d-fountain.d,p.l-fountain.l)<24)list.splice(i,1)
    }
  }
  cityGardens()
}

export function itinerary(start,end){
  const a=nearestStreet(start.d,start.l),b=nearestStreet(end.d,end.l)
  if(a.e===b.e)return [a,b]
  const costs=new Map(),prev=new Map(),open=new Set()
  for(const p of [a.e.a,a.e.b]){costs.set(p,dist(a,p));open.add(p)}
  while(open.size){
    let p
    for(const v of open)if(!p||costs.get(v)<costs.get(p))p=v
    open.delete(p)
    for(const e of p.links){
      const q=p===e.a?e.b:e.a,c=costs.get(p)+e.length
      if(c>=(costs.get(q)??Infinity))continue
      costs.set(q,c);prev.set(q,p);open.add(q)
    }
  }
  const score=p=>costs.get(p)+dist(p,b)
  const path=[b]
  for(let p=score(b.e.a)<score(b.e.b)?b.e.a:b.e.b;p;p=prev.get(p))path.push(p)
  return [...path,a].reverse()
}

// Walk actual centreline stations for the map and GPS, including partial
// streets when either end is a snapped destination.
export function traceStreet(a,b,step,visit){
  const e=a.e||b.e||a.links.find(v=>v.a===b||v.b===b)
  const station=p=>p.e?p.t:p===e.a?0:e.length
  const start=station(a),end=station(b)
  // A short survey interval can cover a long stretch of open water.
  const count=Math.ceil(abs(end-start)/(e.kind==='bridge'?min(step,1.5):step))
  for(let i=1;i<=count;i++){
    const p=along(e,start+(end-start)*i/count)
    visit(p.d,p.l)
  }
}

// Route around planted islands, retaining the uncut graph for road drawings.
export function traceLeg(a,b,next,step,visit){
  const r=9.5
  traceStreet(a,b,step,(d,l)=>{
    if(a.circle&&hypot(d-a.d,l-a.l)<r)return
    if(b.circle&&next&&hypot(d-b.d,l-b.l)<r)return
    visit(d,l)
  })
  if(!b.circle||!next)return
  const start=atan2(a.l-b.l,a.d-b.d),end=atan2(next.l-b.l,next.d-b.d)
  const sweep=(start-end+2*Math.PI)%(2*Math.PI)
  const count=max(1,Math.ceil(sweep*r/min(3,step)))
  for(let i=0;i<=count;i++){
    const angle=start-sweep*i/count
    visit(b.d+r*Math.cos(angle),b.l+r*Math.sin(angle))
  }
}
