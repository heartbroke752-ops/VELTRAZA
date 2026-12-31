// Offline only. Run from the repository root after changing the model list.
// npm install --no-save --package-lock=false sharp@0.35.6 meshoptimizer@1.2.0
// Render the four elevations and roof into a single padded texture sheet.
// Each decimated triangle samples the view closest to its surface normal.
import fs from 'node:fs'
import sharp from 'sharp'
import {MeshoptSimplifier as M} from 'meshoptimizer'
const {models}=await import(process.cwd()+'/src/milano-buildings.js')
await M.ready
const size=144,pad=3,w=size*10,h=size*6,atlas=Buffer.alloc(w*h*3),out=[]
for(const [id,name] of models.entries()){
 const file=fs.readFileSync('public/models/'+name+'.bin'),n=file.readUInt16LE(),count=file.readUInt16LE(2)
 const v=new Uint16Array(file.buffer,file.byteOffset+4,n*5),idx=Uint32Array.from(new Uint16Array(file.buffer,file.byteOffset+4+n*10,count))
 const p=Float32Array.from({length:n*3},(_,i)=>v[Math.floor(i/3)*5+i%3]/65535)
 const tex=await sharp(file.subarray(4+n*10+count*2)).resize(640,640).removeAlpha().raw().toBuffer()
 const [rough]=M.simplifySloppy(idx,p,3,null,4200,.45)
 const [low]=M.simplify(rough,p,3,420,.25,['Prune','Permissive'])
 console.log(name,low.length/3)
 const faces=[[2,1,0,1],[2,1,0,-1],[0,1,2,1],[0,1,2,-1],[0,2,1,1]]
 for(const [face,[x,y,z,sign]] of faces.entries()){
  const depth=new Float32Array(size*size).fill(-9)
  const ox=(id%2*5+face)*size,oy=(id>>1)*size
  const proj=(i,k)=>pad+p[i*3+k]*(size-1-2*pad)
  for(let j=0;j<count;j+=3){
   const a=idx[j],b=idx[j+1],c=idx[j+2],ax=proj(a,x),ay=proj(a,y),bx=proj(b,x),by=proj(b,y),cx=proj(c,x),cy=proj(c,y)
   const d=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
   if(Math.abs(d)<1e-7)continue
   for(let Y=Math.ceil(Math.min(ay,by,cy));Y<=Math.max(ay,by,cy);Y++)
   for(let X=Math.ceil(Math.min(ax,bx,cx));X<=Math.max(ax,bx,cx);X++){
    const t=((X-ax)*(cy-ay)-(Y-ay)*(cx-ax))/d,r=((Y-ay)*(bx-ax)-(X-ax)*(by-ay))/d,s=1-t-r
    if(Math.min(t,r,s)<-.0001)continue
    const k=Y*size+X,D=sign*(s*p[a*3+z]+t*p[b*3+z]+r*p[c*3+z])
    if(D<=depth[k])continue
    depth[k]=D
    const uv=i=>Math.min(639,Math.round((s*v[a*5+i]+t*v[b*5+i]+r*v[c*5+i])*639/65535))
    const off=(uv(4)*640+uv(3))*3
    atlas.set(tex.subarray(off,off+3),((oy+Y)*w+ox+X)*3)
   }
  }
  // Dilate edges into the empty space around eaves and chimneys.
  for(let pass=0;pass<2;pass++)for(let i=0;i<size*size;i++){
   const k=pass?size*size-1-i:i,X=k%size,Y=Math.floor(k/size)
   if(depth[k]>-9)continue
   const step=pass?1:-1
   const delta=(X+step>=0&&X+step<size&&depth[k+step]>-9)?step:depth[k+step*size]>-9?step*w:0
   if(!delta)continue
   const off=((oy+Y)*w+ox+X)*3
   atlas.copy(atlas,off,off+3*delta,off+3*delta+3);depth[k]=-8
  }
 }
 const buf=Buffer.alloc(2+low.length*4);buf.writeUInt16LE(low.length)
 for(let i=0;i<low.length;i+=3){
   const a=low[i]*3,b=low[i+1]*3,c=low[i+2]*3
   const normal=[0,1,2].map(k=>{const u=(k+1)%3,v=(k+2)%3;return (p[b+u]-p[a+u])*(p[c+v]-p[a+v])-(p[c+u]-p[a+u])*(p[b+v]-p[a+v])})
   const [x,y,z]=normal.map(Math.abs),f=y>Math.max(x,z)?4:x>z?(normal[0]>0?0:1):(normal[2]>0?2:3)
   for(let j=i;j<i+3;j++){
    const k=low[j]*3
    buf.set([0,1,2].map(q=>Math.round(p[k+q]*255)).concat(f),2+j*4)
   }
 }
 out.push(buf)
}
const image=await sharp(atlas,{raw:{width:w,height:h,channels:3}}).webp({quality:82}).toBuffer()
fs.writeFileSync('public/models/skyline.bin',Buffer.concat([...out,image]))
