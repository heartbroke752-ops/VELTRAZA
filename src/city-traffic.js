import {axes,directionAt} from './lagoon.js'
import {blockLength,firstJunction} from './city-route.js'
import {nodes,roads,along} from './quarters.js'
import {clamp,heading,random,roadPoint} from './route.js'

const {abs,min,max,sin,cos,PI,sqrt}=Math
const wrap=(v,n)=>((v%n)+n)%n
// Adjacent intersections have offset cycles. Each row gives its
// crossings the same phase so drivers can traverse the short blocks.
export function phase(j,time){
  return wrap(time+4-(j-firstJunction)/blockLength*7,48)
}
export function light(j,time,cross=false){
  const t=phase(j,time)
  return cross?(t<20?0:t<31?2:t<34?1:0):(t<15?2:t<18?1:0)
}
export function stopSpeed(distance){
  return min(sqrt(7*max(0,distance)),max(0,distance*1.65))
}
export function limitAt(j,time,cross,gap,v){
  if(gap<-.45)return Infinity
  const signal=light(j,time,cross)
  if(signal===2||signal===1&&gap<v*v/8+v*.25)return Infinity
  return stopSpeed(gap-1.6)
}
export function nextStop(d,sign){
  let best=null
  for(const n of nodes)if(n.signal&&n.l===0&&(n.d-d)*sign>=11.55&&(best==null||(best-n.d)*sign>0))best=n.d
  return best
}

// The car follows a right-hand lane in the direction of travel. Reserve
// enough room on either side of each junction for a tangent turn.
const lane=1.7
function lanePoint(e,sign,q){
  const p=along(e,sign>0?q:e.length-q,sign*lane)
  if(sign<0)p.angle+=PI
  return p
}
function setPose(t,p){
  t.d=p.d;t.l=p.l
  t.pathAngle=p.angle-(t.sign<0?PI:0)
  t.yaw=directionAt(t.d,t.l,t.pathAngle)
}
const endNode=t=>t.sign>0?t.edge.b:t.edge.a
const lead=(e,n)=>n.trim?min(n.circle?15:n.signal?6:10,e.length*.36):0
const curves=new Map()
export function junctionPath(e,n,next){
  const key=e.id*roads.length+next.id
  if(curves.has(key))return curves.get(key)
  const sign=next.a===n?1:-1,exit=lead(next,n)
  const a=lanePoint(e,e.b===n?1:-1,e.length-lead(e,n)),b=lanePoint(next,sign,exit)
  const points=[]
  let length=0,last
  function append(p){
    const pos=roadPoint(p.d,p.l)
    if(last)length+=pos.distanceTo(last)
    last=pos
    points.push({...p,length})
  }
  function bend(p,q,reach){
    const u=p.d+cos(p.angle)*reach,v=p.l+sin(p.angle)*reach
    const w=q.d-cos(q.angle)*reach,x=q.l-sin(q.angle)*reach
    for(let i=1;i<=32;i++){
      const t=i/32,s=1-t
      const coord=(a,b,c,d)=>s*s*s*a+3*s*t*(s*b+t*c)+t*t*t*d
      const slope=(a,b,c,d)=>s*s*(b-a)+2*s*t*(c-b)+t*t*(d-c)
      append({d:coord(p.d,u,w,q.d),l:coord(p.l,v,x,q.l),
        angle:Math.atan2(slope(p.l,v,x,q.l),slope(p.d,u,w,q.d))})
    }
  }
  append(a)
  if(n.circle){
    // Keep the landscaped centre on the driver's left.
    const start=a.angle+PI-.71,end=b.angle+.71
    const sweep=wrap(start-end,2*PI)
    const rim=r=>({d:n.d+8*cos(r),l:n.l+8*sin(r),angle:r-PI/2})
    bend(a,rim(start),4)
    for(let i=1;i<=48;i++)append(rim(start-sweep*i/48))
    bend(rim(end),b,4)
  }else bend(a,b,min(lead(e,n),exit)*.65)
  const path={points,length,exit,sign,next}
  curves.set(key,path)
  return path
}
function advanceTurn(t,travel){
  const {points,length,exit,sign,next}=t.turn
  t.progress+=travel
  if(t.progress>=length){
    t.turn=null;t.edge=next;t.sign=sign;t.q=exit
    setPose(t,lanePoint(next,sign,exit))
    return
  }
  while(points[t.segment+1].length<t.progress)t.segment++
  const a=points[t.segment],b=points[t.segment+1]
  const f=(t.progress-a.length)/max(1e-8,b.length-a.length)
  setPose(t,{d:a.d+(b.d-a.d)*f,l:a.l+(b.l-a.l)*f,
    angle:a.angle+f*Math.atan2(sin(b.angle-a.angle),cos(b.angle-a.angle))})
}

// Index candidate lanes once in world metres. A compressed street and a
// long bridge can have very different world lengths for the same survey.
const cells=new Map()
const cell=(x,z)=>Math.floor(x/128)*1000+Math.floor(z/128)
function indexRoads(){
  for(const e of roads){
    const count=Math.max(1,Math.ceil(e.length/36))
    for(let i=0;i<count;i++){
      const q=(i+.5)*e.length/count
      if(q<12||e.length-q<18)continue
      const p=along(e,q),pos=roadPoint(p.d,p.l),k=cell(pos.x,pos.z)
      if(!cells.has(k))cells.set(k,[])
      cells.get(k).push({e,q,pos})
    }
  }
}
function maintain(s,create,initial){
  const list=s.traffic,car=roadPoint(s.d,s.l),center=cell(car.x,car.z)
  const occupied=new Set(),positions=[]
  for(let i=list.length-1;i>=0;i--){
    const t=list[i],pos=roadPoint(t.d,t.l)
    if(!t.active||pos.distanceToSquared(car)>285**2){t.active=false;list.splice(i,1);continue}
    occupied.add(t.edge.id*2+Number(t.sign>0))
    positions.push(pos)
  }
  if(list.length>=26)return
  if(!cells.size)indexRoads()
  const candidates=[]
  for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++){
    const group=cells.get(center+x*1000+z)
    if(group)for(const site of group){
      const distance=car.distanceToSquared(site.pos)
      if(distance<(initial?26:185)**2||distance>245**2)continue
      candidates.push({site,distance})
    }
  }
  candidates.sort((a,b)=>a.distance-b.distance)
  const rng=s.trafficRandom
  for(const {site:{e,q}} of candidates){
    if(list.length>=26)break
    const first=rng()<.5?1:-1
    for(const sign of [first,-first]){
      const key=e.id*2+Number(sign>0)
      if(occupied.has(key))continue
      const station=sign>0?q:e.length-q
      if(station<lead(e,sign>0?e.a:e.b)+2||e.length-station<18)continue
      const p=lanePoint(e,sign,station),pos=roadPoint(p.d,p.l)
      if(pos.distanceToSquared(car)<(initial?22:175)**2||positions.some(o=>o.distanceToSquared(pos)<13**2))continue
      const t=create(rng,p.d,sign)
      t.edge=e;t.q=station;t.speed=0;t.desired=7+rng()*5
      setPose(t,p);list.push(t);positions.push(pos);occupied.add(key)
      break
    }
  }
}
function approach(t,time){
  const e=t.edge,node=t.sign>0?e.b:e.a,gap=e.length-t.q
  if(node.links.length===1)return stopSpeed(gap-5)
  if(t.turn)return node.circle?5:4.5
  const speed=sqrt(18+5*max(0,gap-9))
  return node.signal?min(speed,limitAt(node.d,time,e.kind!=='main',gap-12,t.speed)):speed
}
function plan(s){
  for(const t of s.traffic){
    if(t.wrecked)continue
    let speed=min(t.desired,approach(t,s.time))
    const c=cos(t.pathAngle??t.yaw)*t.sign,b=sin(t.pathAngle??t.yaw)*t.sign
    for(const other of s.traffic){
      if(other===t)continue
      let gap
      if(t.edge===other.edge&&other.sign===t.sign)gap=other.q-t.q
      else continue
      if(gap>0&&gap<45)speed=min(speed,stopSpeed(gap-6.4),max(0,other.speed+(gap-6.4)*.63))
    }
    const dx=s.l-t.l,dz=s.d-t.d
    const along=dz*c+dx*b,across=dx*c-dz*b
    if(along>0&&along<46&&abs(across)<2.6)speed=min(speed,stopSpeed(along-6.7))
    t.targetSpeed=speed
    if(!t.initialized){t.speed=min(speed,7);t.initialized=true}
  }
}
export function updateCity(s,dt,create){
  const initial=!s.cityStream
  if(initial){
    s.cityStream=true;s.traffic=[];s.nextTrafficPlan=0
    s.trafficRandom=random(3701+Math.floor(s.d))
  }
  if(!dt||s.time>=s.nextTrafficPlan){
    if(initial||s.time>=s.nextSpawn){
      maintain(s,create,initial)
      s.nextSpawn=s.time+.45
    }
    plan(s);s.nextTrafficPlan=s.time+.085
  }
  const player=roadPoint(s.d,s.l),pos=player.clone()
  for(const t of s.traffic){
    if(!t.active)continue
    t.delay=max(0,t.delay-dt)
    const target=t.delay||t.wrecked?0:t.targetSpeed
    const accel=clamp((target-t.speed)*4,-6.8,2.55)
    t.speed=max(0,t.speed+dt*accel)
    t.brake=accel<-.75||target<.4?1:0
    t.throttle=clamp(.13+accel*.23,0,1)
    t.pitch=accel*.002
    const travel=t.speed*dt
    t.travel+=travel
    if(!t.wrecked&&!t.delay){
      const old=heading(t.d,t.l)+t.yaw+(t.sign<0?PI:0)
      if(t.turn)advanceTurn(t,travel)
      else{
        const frame=axes(t.d,t.l),e=t.edge,n=endNode(t)
        const u=cos(t.pathAngle),v=sin(t.pathAngle),east=frame.a*u+frame.b*v
        const scale=Math.hypot(east,u+frame.g*east)
        const boundary=e.length-lead(e,n)
        t.q+=travel/scale
        if(t.q>=boundary&&n.links.length>1){
          const exits=n.links.filter(v=>v!==e)
          const next=exits[Math.floor(s.trafficRandom()*exits.length)]
          const extra=t.q-boundary
          if(n.trim){
            t.q=boundary;t.turn=junctionPath(e,n,next);t.progress=t.segment=0
            advanceTurn(t,extra*scale)
          }else{
            t.edge=next;t.sign=next.a===n?1:-1;t.q=extra
          }
        }
        if(!t.turn)setPose(t,lanePoint(t.edge,t.sign,t.q))
      }
      // In a skewed junction the road tangent can swivel faster than a
      // real chassis. Limit world yaw, including a reversed edge's half turn.
      const base=heading(t.d,t.l)+(t.sign<0?PI:0)
      const da=base+t.yaw-old
      const limit=dt*min(1.65,t.speed*.36)
      const angle=clamp(Math.atan2(sin(da),cos(da)),-limit,limit)
      t.yaw=wrap(old+angle-base+PI,2*PI)-PI
      t.rot=dt?angle/dt:0
      t.steer=Math.atan(t.rot*2.7/max(1,t.speed))
      t.sideVel=0
    }
    if(roadPoint(t.d,t.l,0,pos).distanceToSquared(player)<170**2)s.nearby.push(t)
  }
  s.nearby.sort((a,b)=>abs(a.d-s.d)-abs(b.d-s.d))
}
