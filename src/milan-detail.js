import {CanvasTexture,RepeatWrapping} from 'three'
import {random} from './route.js'

// Bake small reusable atlases once per city load. No image downloads.
function canvas(size){
  const el=document.createElement('canvas')
  el.width=el.height=size
  return el.getContext('2d')
}
function atlas(c){
  const t=new CanvasTexture(c.canvas)
  t.wrapS=t.wrapT=RepeatWrapping
  t.anisotropy=4
  return t
}
export function foliage(){
  const c=canvas(512),r=random(831)
  c.translate(256,256);c.scale(.72,.77);c.translate(-256,-256)
  function branch(x,y,a,len,depth){
    const X=x+Math.sin(a)*len,Y=y-Math.cos(a)*len
    c.strokeStyle='#493d2c';c.lineWidth=depth*.88+.6
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
    if(depth){
      for(const turn of [-1,1])branch(X,Y,a+turn*(.23+r()*.64),len*(.61+r()*.21),depth-1)
      return
    }
    const light=1.12-Y/765+r()*.32
    for(let i=0;i<65;i++){
      const angle=r()*6.283,dist=r()**.6*32
      const x=X+Math.cos(angle)*dist,y=Y+Math.sin(angle)*dist
      if(Math.hypot((x-256)/319,(y-227)/277)>1+r()*.09)continue
      const f=light*(.32+r()*.68)
      c.fillStyle='rgb('+[142*f,185*f,67*f].map(Math.round).join(',')+')'
      c.beginPath();c.ellipse(x,y,2+r()*5,1.3+r()*2,r()*3.14,0,6.284);c.fill()
    }
  }
  for(let k=-4;k<=4;k++)branch(256,450,k*.253,78+r()*26,6)
  return atlas(c)
}

export function facades(){
  const c=canvas(512),r=random(411)
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  // Grayscale plaster carries the per-building tint in the fragment shader.
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    c.save();c.translate(i*128,j*128)
    rect(0,0,128,128,'#dddddd')
    for(let k=0;k<2000;k++)rect(r()*128,r()*128,1,1,'rgba(88,78,71,.09)')
    rect(0,1,128,5,'#a69b90');rect(0,0,128,2,'#fff')
    rect(32,20,69,91,'#968a7d');rect(31,15,66,91,'#f9f2e2')
    rect(36,20,56,83,'#342f2a')
    const blind=r()*48,shutters=r()>.23
    for(const x of [39,65]){
      const reflection=c.createLinearGradient(x,21,x+8,102)
      reflection.addColorStop(0,'#758b9c');reflection.addColorStop(.61,'#384854');reflection.addColorStop(1,'#20272e')
      rect(x,23,24,78,reflection)
      rect(x,23,2,78,'#7b7772')
      for(const y of [47,75])rect(x,y,25,2,'#ab9786')
      rect(x,24,24,blind,'#938a77')
      for(let y=25;y<24+blind;y+=3)rect(x,y,24,1,'#57544e')
    }
    if(shutters)for(const x of [8,96]){
      rect(x+3,22,24,85,'#686358');rect(x,19,24,85,'#293c36')
      for(let y=22;y<101;y+=4)rect(x+2,y,20,2,'#496151')
    }
    rect(25,107,83,6,'#807669');rect(24,104,80,5,'#f4ebd7')
    rect(25,12,80,5,'#fff6db');rect(25,17,80,3,'#afa394')
    c.restore()
  }
  return atlas(c)
}
