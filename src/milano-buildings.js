import * as T from 'three'
import {roadPoint} from './route.js'
import {common} from './light.js'

// CC0 meshes from https://github.com/mintdotgg/free-3d-models/blob/main/categories/buildings.md
// Mint GLBs reduced with meshoptimizer. Each file contains little-endian
// vertex/index counts, normalized ushort XYZUV, ushort indices and WebP.
export const models=['italian-apartment-building','italian-renaissance-palazzo',
  'italianate-house','mediterranean-villa','glass-office-building','italian-stone-farmhouse']

async function load(name,u){
  const response=await fetch('./models/'+name+'.bin')
  if(!response.ok)throw Error(name+' unavailable')
  const data=await response.arrayBuffer(),[n,count]=new Uint16Array(data,0,2)
  const vertex=new Uint16Array(data,4,5*n),geometry=new T.BufferGeometry()
  const p=[],uv=[]
  for(let i=0;i<vertex.length;i+=5){
    p.push(vertex[i]/65535-.5,vertex[i+1]/65535,vertex[i+2]/65535-.5)
    uv.push(vertex[i+3]/65535,vertex[i+4]/65535)
  }
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(data,4+n*10,count),1))
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const image=await createImageBitmap(new Blob([data.slice(4+n*10+count*2)],{type:'image/webp'}))
  const texture=new T.Texture(image)
  texture.flipY=false;texture.anisotropy=4;texture.needsUpdate=true
  const material=new T.ShaderMaterial({uniforms:{...u,facade:{value:texture}},side:T.DoubleSide,
    vertexShader:`
      varying vec3 P; varying vec2 tex;
      void main(){
        P=(instanceMatrix*vec4(position,1.)).xyz;tex=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:common+`
      uniform sampler2D facade;
      varying vec3 P; varying vec2 tex;
      void main(){
        vec3 n=normalize(cross(dFdx(P),dFdy(P)));
        vec3 albedo=texture2D(facade,tex).rgb;
        vec3 color=albedo*albedo*(ambientLight(n,P)+keyLight*max(0.,dot(n,sun))*surfaceLight(P,n));
        gl_FragColor=vec4(aerial(color,P),1.);
      }`})
  return new T.InstancedMesh(geometry,material,192)
}

export async function buildings(u,city){
  const root=new T.Group()
  const near=await Promise.all(models.map(name=>load(name,u).catch(()=>null)))
  // Only submit detailed buildings within a short drive of the camera.
  const box=new T.BoxGeometry().translate(0,.5,0)
  const far=new T.InstancedMesh(box,city,4096)
  const batches=[...near.filter(Boolean),far]
  for(const m of batches){
    m.frustumCulled=false;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(m)
  }
  let lastD=-Infinity,lastL=-Infinity
  function update(chunks,s){
    if(Math.hypot(s.d-lastD,s.l-lastL)<4)return
    lastD=s.d;lastL=s.l
    for(const m of batches)m.count=0
    const car=roadPoint(s.d,s.l)
    for(const chunk of chunks.values())for(const p of chunk.userData.plots){
      const {d,l,side,angle,width,depth,model,h}=p
      if(Math.abs(l-s.l)>1150)continue
      if(!p.matrix){
        const o=roadPoint(d,l,-.13),a=Math.cos(angle),b=Math.sin(angle)
        const axis=(x,z)=>{
          const dd=b*x-a*z,dl=a*x+b*z
          return roadPoint(d-dd/2,l+dl/2).sub(roadPoint(d+dd/2,l-dl/2)).setY(0)
        }
        // A sheared street grid must not turn rectangular rooms into wedges.
        const right=axis(0,-side*width).clampLength(width*.76,width*1.15)
        const front=new T.Vector3(-right.z,0,right.x).normalize()
        const span=front.dot(axis(-side*depth,0))
        front.multiplyScalar(Math.min(depth*1.1,Math.max(depth*.68,span)))
        p.matrix=new T.Matrix4().makeBasis(right,new T.Vector3(0,h,0),front).setPosition(o)
        p.center=o
      }
      const dist=car.distanceToSquared(p.center)
      if(dist>900*900)continue
      const detail=near[model]
      const m=dist<90*90&&detail&&detail.count<192?detail:far
      if(m.count<m.instanceMatrix.count)m.setMatrixAt(m.count++,p.matrix)
    }
    for(const m of batches){m.visible=!!m.count;m.instanceMatrix.needsUpdate=true}
  }
  return {root,update}
}
