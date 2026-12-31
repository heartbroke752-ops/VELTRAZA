import * as T from 'three'
import {roadPoint} from './route.js'
import {common} from './light.js'

// CC0 meshes from https://github.com/mintdotgg/free-3d-models/blob/main/categories/buildings.md
// Mint GLBs reduced with meshoptimizer. Each file contains little-endian
// vertex/index counts, normalized ushort XYZUV, ushort indices and WebP.
export const models=['italian-apartment-building','italian-renaissance-palazzo',
  'italianate-house','mediterranean-villa','glass-office-building','italian-stone-farmhouse',
  'parisian-apartment-building','art-deco-apartment-building','modern-minimalist-villa',
  'european-house','modern-townhouse','brick-apartment-building']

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
  return new T.InstancedMesh(geometry,await surface(data.slice(4+n*10+count*2),u,false),192)
}

// Skyline meshes are reduced copies of the same lots. Each vertex has a
// normalized XYZ byte triplet and a side index into the five-view atlas.
export function unpackSkyline(data){
  const bytes=new Uint8Array(data),view=new DataView(data)
  let offset=0
  const shapes=models.map((_,id)=>{
    const count=view.getUint16(offset,true),p=[],uv=[]
    offset+=2
    for(let i=0;i<count;i++,offset+=4){
      const x=bytes[offset]/255,y=bytes[offset+1]/255,z=bytes[offset+2]/255,f=bytes[offset+3]
      p.push(x-.5,y,z-.5)
      const col=id%2*5+f,row=Math.floor(id/2)
      uv.push((col+(3.5+137*(f<2?z:x))/144)/10,(row+(3.5+137*(f===4?z:y))/144)/6)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    return g
  })
  return {shapes,atlas:data.slice(offset)}
}

async function surface(data,u,distant){
  const image=await createImageBitmap(new Blob([data],{type:'image/webp'}))
  const texture=new T.Texture(image)
  texture.flipY=false;texture.anisotropy=4;texture.needsUpdate=true
  return new T.ShaderMaterial({uniforms:{...u,facade:{value:texture}},side:T.DoubleSide,
    vertexShader:`
      varying vec3 P; varying vec2 tex; varying vec3 anchor;
      void main(){
        anchor=instanceMatrix[3].xyz;
        P=(instanceMatrix*vec4(position,1.)).xyz;tex=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader:common+`
      uniform sampler2D facade;
      varying vec3 P; varying vec2 tex; varying vec3 anchor;
      void main(){
        vec3 n=normalize(cross(dFdx(P),dFdy(P)));
        vec3 albedo=texture2D(facade,tex).rgb;
        // Complementary coverage avoids transparent sorting and hard swaps.
        float blend=smoothstep(72.,102.,distance(anchor,playerPos));
        float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        if(${distant?'threshold>=blend':'threshold<blend'})discard;
        float tint=hash21(floor(anchor.xz))-.5;
        albedo*=vec3(1.+.18*tint,1.+.06*tint,1.-.15*tint);
        vec3 color=albedo*albedo*(ambientLight(n,P)+keyLight*max(0.,dot(n,sun))*surfaceLight(P,n));
        gl_FragColor=vec4(aerial(color,P),1.);
      }`})
}

async function skyline(u){
  const response=await fetch('./models/skyline.bin')
  if(!response.ok)throw Error('Skyline unavailable')
  const {shapes,atlas}=unpackSkyline(await response.arrayBuffer())
  const material=await surface(atlas,u,true)
  return shapes.map(g=>new T.InstancedMesh(g,material,1024))
}

export async function buildings(u,city){
  const root=new T.Group()
  const [near,far]=await Promise.all([
    Promise.all(models.map(name=>load(name,u).catch(()=>null))),
    skyline(u).catch(()=>null)
  ])
  // Retain emergency geometry only for a failed download.
  const fallback=new T.InstancedMesh(new T.BoxGeometry().translate(0,.5,0),city,4096)
  const batches=[...near.filter(Boolean),...(far||[]),fallback]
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
      const detail=near[model],proxy=far?.[model]
      // Pad both sides by more than the four-metre instance refresh step.
      if(dist<108*108&&detail&&detail.count<detail.instanceMatrix.count)
        detail.setMatrixAt(detail.count++,p.matrix)
      if(dist>66*66&&proxy&&proxy.count<proxy.instanceMatrix.count)
        proxy.setMatrixAt(proxy.count++,p.matrix)
      if((!detail&&dist<104*104||!proxy&&dist>70*70)&&fallback.count<4096)
        fallback.setMatrixAt(fallback.count++,p.matrix)
    }
    for(const m of batches){m.visible=!!m.count;m.instanceMatrix.needsUpdate=true}
  }
  return {root,update}
}
