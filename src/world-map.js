import {roadPoint,LENGTH,sections,STAGE,clamp} from './route.js'
import {lookouts} from './lookouts.js'

const W=960,H=610,PAD=74
let samples
function projectData(){
  if(samples)return samples
  const points=[]
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity
  for(let d=0;d<=LENGTH;d+=40){
    const p=roadPoint(d)
    points.push({d,x:p.x,z:p.z})
    minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x)
    minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z)
  }
  const sx=(W-PAD*2)/(maxX-minX||1),sy=(H-PAD*2)/(maxZ-minZ||1)
  const scale=Math.min(sx,sy)
  const ox=(W-(maxX-minX)*scale)/2-minX*scale
  const oy=(H-(maxZ-minZ)*scale)/2-minZ*scale
  samples=points.map(p=>({...p,px:p.x*scale+ox,py:p.z*scale+oy}))
  return samples
}
function atDistance(d){
  const pts=projectData()
  const i=clamp(Math.round(d/40),0,pts.length-1)
  return pts[i]
}
export function drawWorldMap(canvas,selected=0,current=0){
  const c=canvas.getContext('2d'),pts=projectData()
  const sx=canvas.width/W,sy=canvas.height/H
  c.setTransform(sx,0,0,sy,0,0)
  c.clearRect(0,0,W,H)
  c.fillStyle='#0b1319';c.fillRect(0,0,W,H)
  c.strokeStyle='#ffffff0c';c.lineWidth=1
  for(let x=40;x<W;x+=40){c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke()}
  for(let y=40;y<H;y+=40){c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke()}
  c.lineCap='round';c.lineJoin='round'
  c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p.px,p.py):c.moveTo(p.px,p.py))
  c.strokeStyle='#d7e0e2';c.lineWidth=13;c.stroke()
  c.strokeStyle='#10191e';c.lineWidth=8;c.stroke()
  c.strokeStyle='#ffc353';c.lineWidth=2.5;c.stroke()
  for(let i=0;i<sections.length;i++){
    const p=atDistance(i*STAGE+STAGE/2)
    c.fillStyle='#ffc353';c.beginPath();c.arc(p.px,p.py,5,0,Math.PI*2);c.fill()
    c.font='600 15px Bahnschrift,Arial';c.textAlign='center'
    c.fillStyle='#fff';c.fillText(sections[i].name,p.px,p.py-15)
  }
  for(const site of lookouts){
    const p=atDistance(site.d)
    c.fillStyle='#79e5db';c.beginPath();c.arc(p.px,p.py,4,0,Math.PI*2);c.fill()
    c.font='12px Bahnschrift,Arial';c.textAlign='left';c.fillStyle='#d7f5f1'
    c.fillText(site.name,p.px+8,p.py+4)
  }
  const here=atDistance(current),dest=atDistance(selected)
  c.fillStyle='#fff';c.beginPath();c.arc(here.px,here.py,8,0,Math.PI*2);c.fill()
  c.strokeStyle='#ffc353';c.lineWidth=2;c.beginPath();c.arc(here.px,here.py,12,0,Math.PI*2);c.stroke()
  c.fillStyle='#ffc353';c.beginPath();c.arc(dest.px,dest.py,9,0,Math.PI*2);c.fill()
  c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.arc(dest.px,dest.py,14,0,Math.PI*2);c.stroke()
  c.font='600 13px Bahnschrift,Arial';c.textAlign='left';c.fillStyle='#fff'
  c.fillText('YOU',here.px+13,here.py-10)
  c.fillText('DESTINATION',dest.px+14,dest.py-12)
}
export function pickWorldMapDistance(canvas,clientX,clientY){
  const rect=canvas.getBoundingClientRect()
  const x=(clientX-rect.left)/rect.width*W,y=(clientY-rect.top)/rect.height*H
  let best=Infinity,distance=0
  for(const p of projectData()){
    const d=(p.px-x)**2+(p.py-y)**2
    if(d<best){best=d;distance=p.d}
  }
  return clamp(Math.round(distance/100)*100,0,LENGTH)
}
