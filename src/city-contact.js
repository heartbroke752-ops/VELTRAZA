import {avenue,avenueAt,junction} from './city-route.js'
import {curve} from './route.js'

// Each block is a rectangle with rounded corners. Project the body back
// onto the road and remove only the component of velocity into the kerb.
export function cityContact(s){
  const a=avenueAt(s.l),j=junction(s.d),scale=1-s.l*curve(s.d)
  const x=s.l-a,z=(s.d-j)*scale
  const c=Math.cos(s.yaw),r=Math.sin(s.yaw)
  const width=s.riding?.48:1.02,length=s.riding?1.13:2.14
  const dx=4.58-width*Math.abs(c)-length*Math.abs(r)
  const dz=6*scale-width*Math.abs(r)-length*Math.abs(c)
  const outside=Math.abs(s.l)>avenue
  let nx=0,nz=0,depth=0
  if(outside){
    nx=-Math.sign(x)
    depth=Math.abs(x)-dx
  }else{
    const radius=2.8
    const u=dx+radius-Math.abs(x),v=dz+radius-Math.abs(z)
    if(u>=radius||v>=radius)return
    if(u>0&&v>0){
      const dist=Math.hypot(u,v)
      depth=radius-dist
      nx=-Math.sign(x)*u/dist;nz=-Math.sign(z)*v/dist
    }else if(u>v){
      nx=-Math.sign(x);depth=radius-u
    }else{
      nz=-Math.sign(z);depth=radius-v
    }
  }
  if(depth<=0)return
  s.l+=nx*depth
  s.d+=nz*depth/scale
  const forward=nx*r+nz*c,right=nx*c-nz*r
  const approach=s.vel*forward+s.sideVel*right
  if(approach>=0)return
  if(approach< -2.1)s.impact(-approach,right>0?-1:1)
  s.vel-=forward*approach*1.04
  s.sideVel-=right*approach*1.04
  s.rot*=.87
  s.scrape=Math.min(1,-approach*.21)
}
