// The motorcycle: one converted model (art/bike.py), drawn in place of the car.
import * as T from 'three'
import {binary} from './asset.js'

export const bikeSpec={name:'H2 Bike',year:'2025',type:'Supercharged inline four',power:300,weight:600,speed:337,grip:1.1,edge:.994}

const vertexShader=/*glsl*/`
varying vec3 vWorld,vNormal;
varying vec2 vUv;
void main(){
  vUv=uv;
  vNormal=mat3(modelMatrix)*normal;
  vWorld=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
}`
const fragmentShader=/*glsl*/`
uniform sampler2D map;
uniform float textured,metal,rough;
uniform vec3 tone;
uniform samplerCube probe;
varying vec3 vWorld,vNormal;
varying vec2 vUv;
void main(){
  vec3 n=safeNorm(vNormal),v=safeNorm(cameraPosition-vWorld);
  if(!gl_FrontFacing)n=-n;
  vec3 base=mix(tone,texture(map,vUv).rgb,textured);
  float shade=surfaceLight(vWorld,n);
  float nl=sat(dot(n,sun)),nv=sat(dot(n,v));
  float spec=pow(sat(dot(n,safeNorm(v+sun))),mix(160.,8.,rough));
  vec3 lit=base*(ambientLight(n,vWorld)*1.15+keyLight*nl*shade)*(1.-metal*.45);
  vec3 mirror=textureLod(probe,reflect(-v,n),rough*6.).rgb;
  vec3 f=mix(vec3(.04),base,metal)+(1.-rough)*pow(1.-nv,5.)*.6;
  lit+=mirror*f*(1.-rough*.7)+keyLight*shade*spec*(1.-rough)*.6;
  // A low alpha tag marks body pixels for the temporal filter.
  gl_FragColor=vec4(aerial(lit,vWorld),.04);
}`

async function file(path){
  const res=await binary(path)
  if(!res.ok)throw Error('Missing '+path)
  return res
}
export async function loadBike(u,lib){
  const buf=await (await file('./models/bike.bin')).arrayBuffer()
  const size=new DataView(buf).getUint32(0,true)
  const head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,size)))
  const textures=new Map()
  for(const {tex} of head.parts)if(tex&&!textures.has(tex)){
    const blob=new Blob([await (await file('./models/'+tex)).arrayBuffer()],{type:'image/webp'})
    const map=new T.Texture(await createImageBitmap(blob))
    map.flipY=false;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;map.needsUpdate=true
    textures.set(tex,map)
  }
  return new Bike(u,lib,head,buf,4+size,textures)
}
class Bike extends T.Group{
  constructor(u,lib,head,buf,at,textures){
    super()
    this.name=bikeSpec.name
    this.lean=new T.Group()
    this.add(this.lean)
    const {front,rear}=head.axles
    const wheel=([y,z,radius])=>{
      const g=new T.Group()
      g.position.set(0,y,z);g.rotation.order='YXZ';g.userData.radius=radius
      this.lean.add(g)
      return g
    }
    this.front=wheel(front);this.rear=wheel(rear)
    for(const part of head.parts){
      const data=new T.InterleavedBuffer(new Float32Array(buf,at,part.n*8),8);at+=part.n*32
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0))
      g.setAttribute('normal',new T.InterleavedBufferAttribute(data,3,3))
      g.setAttribute('uv',new T.InterleavedBufferAttribute(data,2,6))
      g.setIndex(new T.BufferAttribute(new Uint32Array(buf,at,part.i),1));at+=part.i*4
      // Model colours are linear; the game lights in display space.
      const tone=new T.Vector3(...part.color.map(c=>c**(1/2.2)))
      const material=new T.ShaderMaterial({vertexShader,fragmentShader:lib+fragmentShader,side:T.DoubleSide,
        uniforms:{...u,map:{value:textures.get(part.tex)??null},textured:{value:part.tex?1:0},
          metal:{value:part.metal},rough:{value:part.rough},tone:{value:tone}}})
      const mesh=new T.Mesh(g,material)
      ;({front:this.front,rear:this.rear,body:this.lean})[part.group].add(mesh)
    }
    this.traverse(o=>o.layers.set(2))
    this.spin=[0,0]
    this.time=null
  }
  // Follows the car frame the physics drives, adding lean and wheel motion.
  pose(s,car){
    this.position.copy(car.position)
    this.quaternion.copy(car.quaternion)
    const dt=this.time==null?0:Math.max(0,Math.min(.1,s.time-this.time))
    this.time=s.time
    const lean=Math.max(-.8,Math.min(.8,Math.atan((s.vel||0)*(s.rot||0)/9.81)))
    this.lean.rotation.z+=(-lean-this.lean.rotation.z)*(dt?1-Math.exp(-9*dt):1)
    this.lean.position.y=(s.heave||0)*.4
    ;[this.front,this.rear].forEach((w,i)=>{
      this.spin[i]=(this.spin[i]+(s.vel||0)*dt/w.userData.radius)%(Math.PI*2)
      w.rotation.x=-this.spin[i]
    })
    this.front.rotation.y=-Math.max(-.22,Math.min(.22,s.steer||0))
    this.updateMatrixWorld()
  }
}
