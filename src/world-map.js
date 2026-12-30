// The whole route from above, used to mark a destination.
import {milan,avenue,firstJunction,lastJunction,blockLength} from './city-route.js'
import {roadPoint,LENGTH,STAGE,sections,clamp} from './route.js'

export const MAP_W=960,MAP_H=720,MARK_STEP=200
const PAD=60,ROWS=3,STEP=40,SPAN=LENGTH/ROWS,ROW_H=MAP_H/ROWS
// Stop short of the finish line so that jumping to a mark never ends the drive.
export const clampMark=d=>clamp(d,0,LENGTH-120)
let samples

// The road is long and narrow, so fold it into three rows that snake down
// the map. Each row keeps the shape of its own bends.
function survey(){
  if(samples)return samples
  samples=[]
  for(let row=0;row<ROWS;row++){
    const a=roadPoint(row*SPAN),b=roadPoint((row+1)*SPAN)
    const angle=Math.atan2(b.z-a.z,b.x-a.x),c=Math.cos(angle),s=Math.sin(angle)
    const part=[]
    for(let d=row*SPAN;d<=(row+1)*SPAN;d+=STEP){
      const p=roadPoint(d)
      part.push({d,v:(p.z-a.z)*c-(p.x-a.x)*s})
    }
    const low=Math.min(...part.map(p=>p.v)),high=Math.max(...part.map(p=>p.v))
    for(const {d,v} of part){
      const along=(d-row*SPAN)/SPAN
      const x=PAD+(row%2?1-along:along)*(MAP_W-PAD*2)
      const y=ROW_H*(row+.5)+((v-low)/(high-low||1)-.5)*ROW_H*.36
      if(!samples.length||d>samples.at(-1).d)samples.push({d,x,y})
    }
  }
  return samples
}
export function mapPoint(d){
  const list=survey(),at=clamp(d/STEP,0,list.length-1)
  const i=Math.min(list.length-2,Math.floor(at)),f=at-i,a=list[i],b=list[i+1]
  return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f}
}
// Canvas coordinates to the nearest distance along the road.
export function pickDistance(x,y){
  let best=Infinity,d=0
  for(const p of survey()){
    const r=(p.x-x)**2+(p.y-y)**2
    if(r<best){best=r;d=p.d}
  }
  return clampMark(d)
}
export function drawWorldMap(c,here,mark,total,lateral=0){
  c.clearRect(0,0,MAP_W,MAP_H)
  c.fillStyle='#0b1116';c.fillRect(0,0,MAP_W,MAP_H)
  c.lineCap=c.lineJoin='round'
  const trace=(from,to,color,width)=>{
    c.beginPath()
    for(let d=from;d<to;d+=STEP){const p=mapPoint(d);c.lineTo(p.x,p.y)}
    const end=mapPoint(to);c.lineTo(end.x,end.y)
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  if(milan){
    for(const offset of [-25,25]){
      c.save();c.translate(0,offset);trace(0,LENGTH,'#9fb7be',5);c.restore()
    }
    c.beginPath()
    for(let d=firstJunction;d<=lastJunction;d+=blockLength){
      const p=mapPoint(d)
      c.moveTo(p.x,p.y-25);c.lineTo(p.x,p.y+25)
    }
    c.strokeStyle='#95a8b3';c.lineWidth=2;c.stroke()
  }
  trace(0,LENGTH,'#e7e8e2',22)
  trace(0,LENGTH,'#232c33',13)
  if(mark!=null)trace(Math.min(here,mark),Math.max(here,mark),'#ffc21a',13)
  c.textAlign='center';c.font='600 30px Bahnschrift,Arial,sans-serif'
  sections.forEach((section,i)=>{
    const p=mapPoint(i*STAGE+STAGE/2),dot=mapPoint(i*STAGE)
    c.fillStyle='#fff';c.beginPath();c.arc(dot.x,dot.y,9,0,Math.PI*2);c.fill()
    c.fillStyle='#d5e2e6';c.fillText(section.name,p.x,(Math.floor(i/2)+.5)*ROW_H+92)
  })
  const flag=(d,color,label,up)=>{
    const p=mapPoint(d)
    if(milan&&label==='YOU')p.y+=25*lateral/avenue*(Math.floor(d/SPAN)%2?-1:1)
    c.fillStyle=color;c.strokeStyle='#0b1116';c.lineWidth=6
    c.beginPath();c.arc(p.x,p.y,19,0,Math.PI*2);c.stroke();c.fill()
    c.font='700 30px Bahnschrift,Arial,sans-serif'
    const x=clamp(p.x,56,MAP_W-56),y=p.y+(up?-34:54)
    c.fillStyle='#0b1116d9';c.fillRect(x-52,y-29,104,38)
    c.fillStyle=color;c.fillText(label,x,y)
  }
  const finish=mapPoint(LENGTH)
  c.fillStyle='#fff';c.textAlign='right';c.fillText(total,finish.x+12,finish.y-30);c.textAlign='center'
  if(mark!=null)flag(mark,'#ffc21a','FLAG',true)
  flag(here,'#63e6da','YOU',mark==null||Math.abs(mark-here)>1200)
}
