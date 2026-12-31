// The painted whole-city map: sea, beaches, woods, rooftops and roads.
// It is drawn from the streets and houses the car really passes, then cached.
import {elevation,piers} from './lagoon.js'
import {roadPoint,random} from './route.js'
import {islands,shore,spacing,headland,parkLink} from './city-route.js'
import {roads,lots,traceStreet,nearestStreet} from './quarters.js'

export const SEA='#071c38'
const angle=-.07,c=Math.cos(angle),s=Math.sin(angle)
function at(d,l){
  const {x,z}=roadPoint(d,l)
  return [x*c-z*s,x*s+z*c]
}
function run(path,points){
  points.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y))
  path.closePath()
}
// A gently ragged coastline just outside the drivable shore.
function outline({x,from,to}){
  const wob=(v,side)=>side*(shore+8+9*Math.sin(v*.011+x)+6*Math.sin(v*.027+side*2))
  const out=[]
  for(let d=from;d<to;d+=45)out.push(at(d,x+wob(d,-1)))
  for(let l=-shore;l<=shore;l+=45)out.push(at(to+headland(l,x,1),x+l))
  for(let d=to;d>from;d-=45)out.push(at(d,x+wob(d,1)))
  for(let l=shore;l>=-shore;l-=45)out.push(at(from-headland(l,x,-1),x+l))
  return out
}
let art
function build(){
  const rng=random(70311)
  const land=new Path2D(),outlines=[],parks=new Path2D(),dark=new Path2D(),light=new Path2D()
  const roofs=[new Path2D(),new Path2D(),new Path2D()],hill=[]
  for(const island of islands){
    const points=outline(island),path=new Path2D()
    run(path,points);run(land,points);outlines.push(path)
    const {x,from,to}=island
    for(let d=from;d<to;d+=40)for(let l=-shore+20;l<shore;l+=40){
      const u=d+rng()*30-15,v=x+l+rng()*30-15
      if(nearestStreet(u,v).distance<14)continue
      const [a,b]=at(u,v),r=9+rng()*14,tree=rng()<.6?dark:light
      tree.moveTo(a+r,b);tree.arc(a,b,r,0,Math.PI*2)
    }
    for(let d=from;d<to;d+=80)if(parkLink(d,x))
      run(parks,[at(d,x+shore-20),at(d,x+spacing-shore+20),at(d+82,x+spacing-shore+20),at(d+82,x+shore-20)])
  }
  // Rooftops stand where the game builds houses.
  for(const p of lots){
    if(p.style<.09)continue
    const a=Math.cos(p.angle),b=Math.sin(p.angle)
    run(roofs[p.n%3],[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>
      at(p.d+(a*i*p.width-b*j*p.depth)/2,p.l+(b*i*p.width+a*j*p.depth)/2)))
  }
  // Height shading for the drivable mountain.
  for(let d=3700;d<5440;d+=36)for(let l=-3400;l<-2250;l+=36){
    const h=elevation(d,l)
    if(h<5)continue
    const slope=elevation(d,l+30)-h
    hill.push({p:at(d+rng()*20-10,l+rng()*20-10),r:19+rng()*12,
      color:h>62?(slope>0?'#b7bbb0':'#777e74'):slope>0?'#5c8a4a':'#1f4028'})
  }
  const street=new Path2D(),main=new Path2D(),spans=new Path2D()
  for(const e of roads){
    const path=e.kind==='bridge'?spans:e.kind==='main'?main:street
    path.moveTo(...at(e.a.d,e.a.l))
    traceStreet(e.a,e.b,20,(d,l)=>path.lineTo(...at(d,l)))
  }
  return {land,outlines,parks,dark,light,roofs,hill,street,main,spans}
}
export function paintCity(ctx,terrain){
  art??=build()
  ctx.lineJoin=ctx.lineCap='round'
  const stroke=(path,color,width)=>{ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(path)}
  const fill=(path,color)=>{ctx.fillStyle=color;ctx.fill(path)}
  // Shallows, surf, sand, then the land itself.
  stroke(art.land,'#0b3157',210);stroke(art.land,'#11557a',110);stroke(art.land,'#28a4a9',62);stroke(art.land,'#e2d2a0',34)
  ctx.save();ctx.rotate(angle);ctx.fillStyle='#8f969b'
  for(const [x,z,w,h] of piers)ctx.fillRect(x-w/2,z-h/2,w,h)
  ctx.restore()
  for(const path of art.outlines)fill(path,terrain)
  fill(art.parks,'#3b6436');fill(art.dark,'#22401f88');fill(art.light,'#47703a88')
  art.roofs.forEach((path,i)=>fill(path,['#b9b7ae','#8d9093','#c49a80'][i]))
  for(const {p,r,color} of art.hill){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(p[0],p[1],r,0,Math.PI*2);ctx.fill()
  }
  stroke(art.street,'#d8d3c2',14)
  stroke(art.spans,'#0a2038',44);stroke(art.spans,'#efe9d8',23)
  stroke(art.main,'#1d2b24',36);stroke(art.main,'#fbf4df',23)
}
