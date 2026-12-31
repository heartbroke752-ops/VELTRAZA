import {axes} from './lagoon.js'
import {circleAt,forkAt,cutStreet,alleyDistance,avenues,forecourt,bridge,spacing,sightIslands,islandAt,channel,avenue,avenueAt,junction,coast,shore,sights} from './city-route.js'
import {LENGTH,clamp} from './route.js'

const {abs,sign,min,max,sin,cos,hypot}=Math

// Resolve the incoming component only. Glancing blows slide along the wall
// and reversing away from a post never causes a second impact.
export function cityContact(s){
  const a=avenueAt(s.l),j=junction(s.d),frame=axes(s.d,s.l),scale=frame.along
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
    const x=(s.l-l)*frame.b/scale,z=(s.d-d)*scale+x*frame.shear
    if(abs(x)>length+radius||abs(z)>length+radius)return
    const t=clamp(x*r+z*c,width-length,length-width)
    const u=x-r*t,v=z-c*t,n=hypot(u,v)
    if(n<1e-6&&abs(t)>.001)push(sign(t)*r,sign(t)*c,length+radius-abs(t))
    else if(n<width+radius)push(n?u/n:c,n?v/n:-r,width+radius-n)
  }
  const origin=islandAt(s.l).x,local=s.l-origin,lane=a-origin
  const x=s.l-a,z=(s.d-j)*scale
  if(circleAt(j,a)&&Math.hypot(x,s.d-j)<12){
    const n=Math.hypot(x,s.d-j)
    if(n<4.15+halfX)push(n?x/n:1,n?(s.d-j)/n:0,4.15+halfX-n)
    return
  }
  if(abs(local)>235&&abs(local)<583&&alleyDistance(s.d,s.l)<5.4)return
  if(channel(s.d,origin)){
    push(-sign(x),0,abs(x)+halfX-7.13)
    return
  }
  if(abs(local)>=coast){
    const link=bridge(j,local>0?origin:origin-spacing)
    if(link&&abs(s.d-j)<6&&abs(local)>shore-5){
      push(0,-sign(z),abs(z)+halfZ-6*scale)
    }else push(-sign(local),0,abs(local)+halfX-shore+2,false)
    const base=Math.floor(s.d/80)*80+30
    if(!bridge(junction(base),local>0?origin:origin-spacing))for(let i=0;i<3;i++)post(base+i*7,origin+sign(local)*599)
  }else{
    const blocked=abs(local)>249&&cutStreet(j,origin+avenues.find(l=>l<=local&&l+160>local))
    const dx=abs(x)+halfX-10.9,dz=blocked?Infinity:abs(z)+halfZ-8.6*scale
    if(dx>0&&dz>0){
      if(dx<dz)push(-sign(x),0,dx)
      else push(0,-sign(z),dz)
    }
  }
  if(abs(x)>15||forkAt(j,a))return
  for(const dir of [-1,1]){
    post(j-dir*7.1,a+dir*5.3)
    if(lane*dir> -coast)post(j-dir*6.7,a-dir*5.6)
  }
  const d=Math.floor(s.d/20)*20+10
  const gap=abs(d-junction(d))
  if(abs(lane)===avenue&&gap>=20){
    post(d,origin+sign(lane)*(avenue+6.3))
    post(d,origin+sign(lane)*(avenue+9.94),.28)
  }
  if(lane!==0)return
  const side=sign(local)
  if(forecourt(d,origin,side))return
  if(d%40===10&&gap>12)post(d,origin+side*5.75,.23)
  const canal=!origin&&s.d>=4800&&s.l<0
  if(canal&&abs(s.d-j)>6){
    if(s.l> -15)push(1,0,halfX-7.45-s.l)
  }else if(sights.some(([at],id)=>origin===sightIslands[id]&&d>at-28&&d<at+205)){
    if(gap>=20){
      for(let k=-8;k<10;k+=4)post(d+k,origin+side*5.21)
      post(d,origin+side*9.3,1.45)
    }else post(d+sign(d-junction(d))*6.2,origin+side*10,1.55)
  }
}

// Free drives continue in the return lane. Keep timed finishes separate.
export function turnAtShore(s){
  const {from,to}=islandAt(s.l)
  const end=s.d>=to-2.5
  if(end&&cos(s.yaw)<.05&&s.d<to)return
  if(!end&&s.d>from+2.5)return
  if(!end&&cos(s.yaw)>=-.05&&s.d>=from)return
  s.d=end?to-9:from+9
  s.yaw=s.camYaw=end?Math.PI:0
  const lane=avenueAt(s.l)
  s.l=lane+(s.pair?.host?-1.8:1.8)*(end?-1:1)
  s.vel=min(6,max(0,s.vel))
  s.rot=s.sideVel=s.lat=0
  s.autopilot=false
}
