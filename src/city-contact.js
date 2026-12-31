import {axes} from './lagoon.js'
import {fountain,islandAt,junction,bridge,spacing,shore,sightIslands,sights,sightOffsets} from './city-route.js'
import {nearbyLots,quarter} from './quarters.js'
import {LENGTH,clamp} from './route.js'

const {abs,sign,min,max,sin,cos,hypot}=Math

// Resolve the incoming component only. Glancing blows slide along the wall
// and reversing away from a post never causes a second impact.
export function cityContact(s){
  const j=junction(s.d),frame=axes(s.d,s.l),scale=frame.along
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
  post(fountain.d,fountain.l,fountain.radius)
  const origin=islandAt(s.l).x,local=s.l-origin
  if(abs(local)>585){
    if(bridge(j,local>0?origin:origin-spacing)&&abs(s.d-j)<7){
      push(0,-sign(s.d-j),abs(s.d-j)*scale+halfZ-6*scale)
    }else push(-sign(local),0,abs(local)+halfX-shore+2,false)
  }
  function wall(d,l,angle,w,h){
    const u=cos(angle),v=sin(angle),dx=s.l-l,dz=s.d-d
    const x=dx*u-dz*v,z=dz*u+dx*v
    const a=w+1.3-abs(x),b=h+1.3-abs(z)
    if(a<=0||b<=0)return
    if(a<b)push(u*sign(x),-v*sign(x),a)
    else push(v*sign(z),u*sign(z),b)
  }
  nearbyLots(s.d,s.l,p=>{
    if(p.style<.09)post(p.d,p.l,.32)
    else wall(p.d,p.l,p.angle,p.depth/2,p.width/2)
  })
  for(const [id,[at]] of sights.entries())if(sightIslands[id]===origin)
    wall(at+105,origin+sightOffsets[id],0,Math.min(29,abs(sightOffsets[id])-10),30)
  const chunk=Math.floor(s.d/80)*80
  const {junctions}=quarter(chunk,origin)
  for(const z of [chunk-80,chunk,chunk+80])for(const p of quarter(z,origin).trees)
    if(abs(p.l-s.l)<8&&abs(p.d-s.d)<8)post(p.d,p.l,.24)
  if(origin===-2800&&s.d>3700)for(const z of [chunk-80,chunk,chunk+80]){
    const q=quarter(z,origin)
    for(const p of q.rails)if(abs(p.l-s.l)<7&&abs(p.d-s.d)<7)
      wall(p.d,p.l,p.angle,.16,2.5)
    for(const p of q.rocks){
      const x=s.l-p.l,y=s.d-p.d,r=hypot(x,y)
      if(r>0&&r<p.r+1)push(x/r,y/r,p.r+1-r)
    }
  }
  for(const n of junctions){
    if(n.circle)post(n.d,n.l,4.2)
    if(n.signal)for(const dir of [-1,1]){
      post(n.d-dir*7.1,n.l+dir*5.3)
      post(n.d-dir*6.7,n.l-dir*5.6)
    }
  }
  const d=10+40*Math.round((s.d-10)/40)
  if(!origin&&abs(s.d-d)<6)for(const side of [-1,1])post(d,side*5.75,.23)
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
  const lane=islandAt(s.l).x
  s.l=lane+(s.pair?.host?-1.8:1.8)*(end?-1:1)
  s.vel=min(6,max(0,s.vel))
  s.rot=s.sideVel=s.lat=0
  s.autopilot=false
}
