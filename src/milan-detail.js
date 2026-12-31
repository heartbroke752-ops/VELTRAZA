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
export function facades(){
  const c=canvas(512),r=random(411)
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  // Grayscale plaster carries the per-building tint in the fragment shader.
  for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    c.save();c.translate(i*128,j*128)
    rect(0,0,128,128,'#dddddd')
    for(let k=0;k<2000;k++)rect(r()*128,r()*128,1,1,'rgba(88,78,71,.09)')
    rect(0,1,128,5,'#a69b90');rect(0,0,128,2,'#fff')
    if(j===1||j===3)for(let y=8;y<128;y+=16){
      rect(0,y,128,1,'#b7aea3');rect(0,y+1,128,1,'#eee6da')
      rect(y%32===8?12:113,y,1,16,'#c4bbb1')
    }
    const shade=c.createLinearGradient(0,107,0,121)
    shade.addColorStop(0,'#352c22aa');shade.addColorStop(1,'#352c2200')
    rect(27,108,79,14,shade)
    rect(32,20,69,91,'#968a7d');rect(31,15,66,91,'#f9f2e2')
    rect(36,20,56,83,'#342f2a')
    const blind=r()*48,shutters=r()>.23
    for(const x of [39,65]){
      const reflection=c.createLinearGradient(x,21,x+8,102)
      reflection.addColorStop(0,'#758b9c');reflection.addColorStop(.61,'#384854');reflection.addColorStop(1,'#20272e')
      c.fillStyle='#bddbec30';c.beginPath();c.moveTo(x,66);c.lineTo(x+24,44)
      c.lineTo(x+24,58);c.lineTo(x,80);c.fill()
      rect(x,23,24,78,reflection)
      c.fillStyle='#bddbec30';c.beginPath();c.moveTo(x,66);c.lineTo(x+24,44)
      c.lineTo(x+24,58);c.lineTo(x,80);c.fill()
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
    if((i+j)%3===0){
      rect(24,82,80,3,'#242527')
      for(let x=26;x<=102;x+=5)rect(x,85,2,19,'#313337')
      rect(33,95,41,8,'#954933');rect(31,93,45,3,'#cf8061')
      for(let n=0;n<38;n++)rect(31+n,87+4*Math.sin(n*4),6,6,n%5?'#3c642f':'#e25a64')
    }
    c.restore()
  }
  return atlas(c)
}
