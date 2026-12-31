import {axes,directionAt} from './lagoon.js'
import {avenue,blockLength,firstJunction} from './city-route.js'
import {nodes,roads,along} from './quarters.js'
import {clamp,heading,random,LENGTH} from './route.js'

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

// Circulating routes turn right at the two outer avenues. Parametric
// quarter circles keep both position and heading continuous at corners.
const r=5,arc=r*PI/2,x=avenue-2,z=blockLength/2-2
const vertical=2*(z-r),horizontal=2*(x-r),half=vertical+horizontal+2*arc,perimeter=2*half
function locate(t){
  const q=t.q%half,dir=t.q<half?1:-1,mid=t.loop+blockLength/2
  let d,l,a
  if(q<vertical){
    d=q-z+r;l=-x;a=0
  }else if(q<vertical+arc){
    a=(q-vertical)/r
    d=z-r+r*sin(a);l=-x+r-r*cos(a)
  }else if(q<vertical+arc+horizontal){
    d=z;l=q-vertical-arc-x+r;a=PI/2
  }else{
    a=PI-(half-q)/r
    d=z-r+r*sin(a);l=x-r-r*cos(a)
  }
  t.d=mid+dir*d;t.l=dir*l
  t.pathAngle=a;t.yaw=directionAt(t.d,t.l,a);t.sign=dir
}
function loopLimit(t,time){
  const q=t.q%half,dir=t.q<half?1:-1
  const j=t.loop+(dir>0?blockLength:0)
  const gap=q<vertical?vertical-q-5:half-q-arc-4
  const turn=sqrt(24+6*max(0,gap))
  if(q<vertical)return min(turn,limitAt(j,time,false,gap,t.speed))
  if(q<vertical+arc||q>half-arc)return 5
  const center=horizontal/2+vertical+arc-q
  return min(turn,limitAt(j,time,true,center-12,t.speed),limitAt(j,time,true,gap,t.speed))
}

function place(t){
  const e=t.edge,sign=t.sign
  const target=sign>0?e.b:e.a,start=sign>0?e.a:e.b
  const r=target.circle?e.length-t.q:start.circle?t.q:100
  const bias=1.7+5.5*max(0,1-(r/19)**2)**2
  const p=along(e,sign>0?t.q:e.length-t.q,sign*bias)
  t.d=p.d;t.l=p.l;t.pathAngle=p.angle
  t.yaw=directionAt(p.d,p.l,p.angle)
}
function maintain(s,create){
  const list=s.traffic
  for(let i=list.length-1;i>=0;i--){
    const t=list[i]
    if(!t.active||Math.hypot(t.d-s.d,t.l-s.l)>430){t.active=false;list.splice(i,1)}
  }
  // The short piazza circuit provides cross traffic at the start.
  if(Math.hypot(s.d-120,s.l)<250&&!list.some(t=>t.loop===40)){
    const rng=random(93059),count=5+Math.floor(rng()*3)
    for(let i=0;i<count;i++){
      const t=create(rng,40+i,1)
      t.loop=40;t.q=perimeter*(i+.15+rng()*.55)/count
      locate(t);t.desired=8+rng()*3;t.speed=0
      if(Math.hypot(t.d-s.d,t.l-s.l)>10)list.push(t)
    }
  }
  const rng=s.trafficRandom
  for(const e of roads){
    if(list.length>=60)break
    if(abs(e.a.d-s.d)>760||abs(e.a.l-s.l)>690)continue
    const mid=along(e,e.length*.5)
    if(Math.hypot(mid.d-s.d,mid.l-s.l)>320)continue
    if(e.x===0&&e.kind==='street'&&e.a.d<=200&&abs(e.a.l)<=96&&abs(e.b.l)<=96)continue
    for(const sign of [-1,1]){
      if(list.some(t=>t.edge===e&&t.sign===sign))continue
      const t=create(rng,e.a.d,sign)
      t.edge=e;t.q=e.length*(.22+.55*rng());t.speed=0;t.desired=7+rng()*5
      place(t)
      if(Math.hypot(t.d-s.d,t.l-s.l)>35)list.push(t)
    }
  }
}
function approach(t,time){
  const e=t.edge,node=t.sign>0?e.b:e.a,gap=e.length-t.q
  const speed=sqrt(18+5*max(0,gap-9))
  return node.signal?min(speed,limitAt(node.d,time,e.kind!=='main',gap-12,t.speed)):speed
}
function plan(s){
  for(const t of s.traffic){
    if(t.wrecked)continue
    let speed=min(t.desired,t.loop!=null?loopLimit(t,s.time):approach(t,s.time))
    const c=cos(t.pathAngle??t.yaw)*t.sign,b=sin(t.pathAngle??t.yaw)*t.sign
    for(const other of s.traffic){
      if(other===t)continue
      let gap
      if(t.loop!=null&&t.loop===other.loop)gap=wrap(other.q-t.q,perimeter)
      else if(t.edge&&t.edge===other.edge&&other.sign===t.sign)gap=other.q-t.q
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
  if(!s.cityStream){
    s.cityStream=true;s.traffic=[];s.nextTrafficPlan=0
    s.trafficRandom=random(3701+Math.floor(s.d))
  }
  if(!dt||s.time>=s.nextTrafficPlan){
    maintain(s,create);plan(s);s.nextTrafficPlan=s.time+.085
  }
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
      if(t.loop!=null){
        const frame=axes(t.d,t.l)
        const east=frame.a*cos(t.pathAngle)+frame.b*sin(t.pathAngle)
        const scale=Math.hypot(east,cos(t.pathAngle)+frame.g*east)
        t.q=(t.q+travel/scale)%perimeter
        locate(t)
      }else{
        const frame=axes(t.d,t.l),e=t.edge
        const u=cos(t.pathAngle),v=sin(t.pathAngle)
        const east=frame.a*u+frame.b*v
        t.q+=travel/Math.hypot(east,u+frame.g*east)
        if(t.q>=e.length){
          const n=t.sign>0?e.b:e.a
          const exits=n.links.filter(v=>v!==e)
          if(!exits.length){t.q=e.length;t.active=false;continue}
          t.edge=exits[Math.floor(s.trafficRandom()*exits.length)]
          t.sign=t.edge.a===n?1:-1;t.q-=e.length
        }
        place(t)
      }
      const da=heading(t.d,t.l)+t.yaw+(t.sign<0?PI:0)-old
      t.rot=dt?Math.atan2(sin(da),cos(da))/dt:0
      t.steer=Math.atan(t.rot*2.7/max(1,t.speed))
      t.sideVel=0
    }
    if(Math.hypot(t.d-s.d,t.l-s.l)<184)s.nearby.push(t)
  }
  s.nearby.sort((a,b)=>abs(a.d-s.d)-abs(b.d-s.d))
}
