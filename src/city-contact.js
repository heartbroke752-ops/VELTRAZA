import {avenue,avenueAt,junction,coast,shore,sights} from './city-route.js'
import {curve,LENGTH,clamp} from './route.js'

const {abs,sign,min,max,sin,cos,hypot}=Math

// Resolve the incoming component only. Glancing blows slide along the wall
// and reversing away from a post never causes a second impact.
export function cityContact(s){
  const a=avenueAt(s.l),j=junction(s.d),scale=1-s.l*curve(s.d)
  const c=cos(s.yaw),r=sin(s.yaw)
  const width=s.riding?.48:1.02,length=s.riding?1.13:2.14
  const halfX=width*abs(c)+length*abs(r),halfZ=width*abs(r)+length*abs(c)
  function push(nx,nz,depth,solid=true){
    if(depth<=0)return
    s.l+=nx*depth
    s.d=clamp(s.d+nz*depth/scale,0,LENGTH)
    const forward=nx*r+nz*c,right=nx*c-nz*r
    const approach=s.vel*forward+s.sideVel*right
    if(approach>=0)return
    if(solid&&approach< -2.1)s.impact(-approach,right>0?-1:1)
    s.vel-=forward*approach*1.04
    s.sideVel-=right*approach*1.04
    s.rot*=.87
    s.scrape=min(1,-approach*.21)
  }
  // Oriented capsule against narrow fixtures, even when drifting sideways.
  function post(d,l,radius=.14){
    const x=s.l-l,z=(s.d-d)*scale
    if(abs(x)>length+radius||abs(z)>length+radius)return
    const t=clamp(x*r+z*c,width-length,length-width)
    const u=x-r*t,v=z-c*t,n=hypot(u,v)
    if(n<1e-6&&abs(t)>.001)push(sign(t)*r,sign(t)*c,length+radius-abs(t))
    else if(n<width+radius)push(n?u/n:c,n?v/n:-r,width+radius-n)
  }
  const x=s.l-a,z=(s.d-j)*scale
  if(abs(s.l)>=coast){
    push(-sign(s.l),0,abs(s.l)+halfX-shore+2,false)
    const base=Math.floor(s.d/80)*80+30
    for(let i=0;i<3;i++)post(base+i*7,sign(s.l)*599)
  }else{
    const dx=abs(x)+halfX-10.9,dz=abs(z)+halfZ-8.6*scale
    if(dx>0&&dz>0){
      if(dx<dz)push(-sign(x),0,dx)
      else push(0,-sign(z),dz)
    }
  }
  if(abs(x)>15)return
  for(const dir of [-1,1]){
    post(j-dir*7.1,a+dir*5.3)
    if(a*dir> -coast)post(j-dir*6.7,a-dir*5.6)
  }
  const d=Math.floor(s.d/20)*20+10
  const gap=abs(d-junction(d))
  if(abs(a)===avenue&&gap>=20){
    post(d,sign(a)*(avenue+6.3))
    post(d,sign(a)*(avenue+9.94),.28)
  }
  if(a!==0)return
  const side=sign(s.l)
  if(d%40===10&&gap>12)post(d,side*5.75,.23)
  const canal=s.d>=20000&&s.l<0
  if(canal&&abs(s.d-j)>6){
    if(s.l> -15)push(1,0,halfX-7.45-s.l)
  }else if(sights.some(([at])=>d>at-28&&d<at+205)){
    if(gap>=20){
      for(let k=-8;k<10;k+=4)post(d+k,side*5.21)
      post(d,side*9.3,1.45)
    }else post(d+sign(d-junction(d))*6.2,side*10,1.55)
  }
}

// Free drives continue in the return lane. Keep timed finishes separate.
export function turnAtShore(s){
  const end=s.d>=LENGTH-2.5
  if(end&&cos(s.yaw)<.05)return
  if(!end&&s.d>2.5)return
  if(!end&&cos(s.yaw)>=-.05)return
  s.d=end?LENGTH-9:9
  s.yaw=s.camYaw=end?Math.PI:0
  const lane=avenueAt(s.l)
  s.l=lane+(s.pair?.host?-1.8:1.8)*(end?-1:1)
  s.vel=min(6,max(0,s.vel))
  s.rot=s.sideVel=s.lat=0
  s.autopilot=false
}
