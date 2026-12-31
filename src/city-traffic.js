import {axes,directionAt} from './lagoon.js'
import {forkAt,circleAt,junction,avenueAt,islandAt,allLanes,avenue,blockLength,firstJunction,lastJunction} from './city-route.js'
import {clamp,heading,random,LENGTH} from './route.js'

const lanes=allLanes.flatMap(a=>a===avenue?[a+2]:a===-avenue?[a-2]:[a-2,a+2])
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
  const n=(d+sign*11.55-firstJunction)/blockLength
  const j=firstJunction+(sign>0?Math.ceil(n):Math.floor(n))*blockLength
  return j<firstJunction||j>lastJunction?null:j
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

function maintain(s,create){
  const list=s.traffic
  for(let i=list.length-1;i>=0;i--){
    const t=list[i]
    if(!t.active||(t.loop==null?abs(t.l-s.l)>260:abs(s.l)>350)||abs((t.loop!=null?t.loop+80:t.d)-s.d)>460||t.d<2||t.d>LENGTH-2){
      t.active=false;list.splice(i,1)
    }
  }
  for(let j=firstJunction;j<lastJunction;j+=blockLength){
    if(abs(s.l)>310||abs(j+80-s.d)>391||list.some(t=>t.loop===j))continue
    const rng=random(93019+j)
    const count=5+Math.floor(rng()*3)
    for(let i=0;i<count;i++){
      const t=create(rng,j+i,1)
      t.loop=j;t.q=perimeter*(i+.15+rng()*.55)/count
      locate(t)
      t.desired=8+rng()*3;t.speed=0
      if(Math.hypot(t.d-s.d,t.l-s.l)>10)list.push(t)
    }
  }
  for(const lane of lanes){
    if(abs(lane-s.l)>225)continue
    const sign=allLanes.includes(lane-2)?1:-1
    const {from,to}=islandAt(lane)
    let low=Infinity,high=-Infinity
    for(const t of list)if(t.lane===lane){
      low=min(low,t.d);high=max(high,t.d)
    }
    const rng=s.trafficRandom
    function spawn(d){
      const j=firstJunction+Math.round((d-firstJunction)/blockLength)*blockLength
      if(abs(d-j)<14)d=j-sign*14
      if(abs(d-s.d)<17||d<from+3||d>to-3)return
      const t=create(rng,d,sign)
      t.lane=t.l=lane;t.desired=10+rng()*3.6;t.speed=0
      list.push(t)
    }
    if(!Number.isFinite(low)){
      low=high=s.d+(s.d>LENGTH-100?-1:1)*(60+rng()*35)
      spawn(low)
    }
    // Refill both ends so fast players never outrun the stream.
    while(low>s.d-315&&low>from+80){
      low=max(from+5,low-82-rng()*45)
      spawn(low)
    }
    while(high<s.d+315&&high<to-80){
      high=min(to-5,high+82+rng()*45)
      spawn(high)
    }
  }
}
function plan(s){
  for(const t of s.traffic){
    if(t.wrecked)continue
    const j=nextStop(t.d,t.sign)
    let speed=min(t.desired,t.loop!=null?loopLimit(t,s.time):j==null?Infinity:forkAt(j,avenueAt(t.lane))?6:
      limitAt(j,s.time,false,(j-t.d)*t.sign-12,t.speed))
    const c=cos(t.pathAngle??t.yaw)*t.sign,b=sin(t.pathAngle??t.yaw)*t.sign
    for(const other of s.traffic){
      if(other===t)continue
      let gap
      if(t.loop!=null&&t.loop===other.loop)gap=wrap(other.q-t.q,perimeter)
      else if(t.lane!=null&&t.lane===other.lane)gap=(other.d-t.d)*t.sign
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
        t.d+=travel*t.sign/axes(t.d,t.l).along
        if(t.d<islandAt(t.l).from+4||t.d>islandAt(t.l).to-4){t.active=false;continue}
        const j=junction(t.d),u=(t.d-j)/19
        if(abs(u)<1&&circleAt(j,avenueAt(t.lane))){
          t.l=t.lane+t.sign*5.5*(1-u*u)**2
          t.yaw=directionAt(t.d,t.l,Math.atan(-t.sign*22*u*(1-u*u)/19))
        }else{
          t.l+=(t.lane-t.l)*min(1,dt*2);t.yaw*=max(0,1-dt*3)
        }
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
