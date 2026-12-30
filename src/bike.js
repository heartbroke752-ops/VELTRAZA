// The motorcycle: one converted model (art/bike.py), drawn in place of the car.
import * as T from 'three'
import {binary} from './asset.js'

export const bikeSpec={name:'H2 Bike',year:'2025',type:'Supercharged inline four',power:300,weight:600,curb:240,speed:337,grip:1.1,edge:.994}

const vertexShader=/*glsl*/`
varying vec3 vWorld,vNormal,vLocal,vFace;
varying vec2 vUv;
void main(){
  vUv=uv;vLocal=position;vFace=normal;
  vNormal=mat3(modelMatrix)*normal;
  vWorld=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*(modelViewMatrix*vec4(position,1.));
}`
const fragmentShader=/*glsl*/`
uniform sampler2D map;
uniform float textured,metal,rough,weave,wear;
uniform vec3 tone;
uniform samplerCube probe;
varying vec3 vWorld,vNormal,vLocal,vFace;
varying vec2 vUv;
void main(){
  vec3 n=safeNorm(vNormal),v=safeNorm(cameraPosition-vWorld);
  if(!gl_FrontFacing)n=-n;
  vec3 base=mix(tone,texture(map,vUv).rgb,textured);
  float gloss=rough,shine=metal,tow=0.;
  // The grey paint of the bodywork becomes a 2x2 twill of carbon fibre.
  float high=max(base.r,max(base.g,base.b)),low=min(base.r,min(base.g,base.b));
  if(weave>.5&&high-low<.06&&high>.36&&high<.53){
    vec3 a=abs(vFace);
    vec2 p=(a.x>a.y&&a.x>a.z?vLocal.zy:a.y>a.z?vLocal.xz:vLocal.xy)/.014;
    vec2 cell=floor(p),f=fract(p);
    float over=step(2.,mod(cell.x+cell.y,4.));
    float round=sin(3.14159*mix(f.x,f.y,over));
    // Fade to the average tone before the cells shrink below a pixel.
    float near=1.-smoothstep(.35,1.1,max(fwidth(p.x),fwidth(p.y)));
    tow=mix(.5,mix(.15,1.,over)*(.45+.55*round),near);
    base=vec3(.028,.03,.034)+tow*.15;
    gloss=.14;shine=.25;
  }
  // Knocks and falls leave pale scratches behind.
  vec3 q=vLocal*vec3(45.,130.,7.);
  float scratch=step(1.-wear*.06,fract(sin(dot(floor(q),vec3(12.99,78.23,37.72)))*43758.55));
  base=mix(base,vec3(.42,.41,.4),scratch*.7);gloss=mix(gloss,.8,scratch);
  float shade=surfaceLight(vWorld,n);
  float nl=sat(dot(n,sun)),nv=sat(dot(n,v));
  float spec=pow(sat(dot(n,safeNorm(v+sun))),mix(160.,8.,gloss));
  vec3 lit=base*(ambientLight(n,vWorld)*1.15+keyLight*nl*shade)*(1.-shine*.45);
  vec3 mirror=textureLod(probe,reflect(-v,n),gloss*6.).rgb;
  vec3 f=mix(vec3(.04),base,shine)+(1.-gloss)*pow(1.-nv,5.)*.6;
  lit+=mirror*f*(1.-gloss*.7)+keyLight*shade*spec*(1.-gloss)*.6;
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
    const paint=(tone,metal,rough,map=null,weave=0)=>new T.ShaderMaterial({vertexShader,fragmentShader:lib+fragmentShader,side:T.DoubleSide,
      uniforms:{...u,map:{value:map},textured:{value:map?1:0},metal:{value:metal},rough:{value:rough},
        tone:{value:tone},weave:{value:weave},wear:this.wear}})
    this.wear={value:0}
    for(const part of head.parts){
      const data=new T.InterleavedBuffer(new Float32Array(buf,at,part.n*8),8);at+=part.n*32
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0))
      g.setAttribute('normal',new T.InterleavedBufferAttribute(data,3,3))
      g.setAttribute('uv',new T.InterleavedBufferAttribute(data,2,6))
      g.setIndex(new T.BufferAttribute(new Uint32Array(buf,at,part.i),1));at+=part.i*4
      // Model colours are linear; the game lights in display space.
      const tone=new T.Vector3(...part.color.map(c=>c**(1/2.2)))
      const material=paint(tone,part.metal,part.rough,textures.get(part.tex),part.tex==='bike-1.webp'?1:0)
      const mesh=new T.Mesh(g,material)
      ;({front:this.front,rear:this.rear,body:this.lean})[part.group].add(mesh)
    }
    this.rider=new Rider(paint)
    this.add(this.rider)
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
    this.wear.value=Math.min(1,s.bodyWear||0)
    // A wreck drops the machine on its side and throws the rider ahead.
    const fall=s.wrecked?Math.min(1,(s.wreckTime||0)/.75):0
    if(!s.wrecked)this.side=(s.contact?.side||1)>0?-1:1
    const lean=Math.max(-.8,Math.min(.8,Math.atan((s.vel||0)*(s.rot||0)/9.81)))
    const roll=s.wrecked?-this.side*1.36*fall:-lean
    this.lean.rotation.z+=(roll-this.lean.rotation.z)*(dt&&!s.wrecked?1-Math.exp(-9*dt):1)
    this.lean.position.y=(s.heave||0)*.4+.26*Math.abs(Math.sin(this.lean.rotation.z))*fall
    this.rider.pose(this.lean,fall,this.side||1)
    ;[this.front,this.rear].forEach((w,i)=>{
      this.spin[i]=(this.spin[i]+(s.vel||0)*dt/w.userData.radius)%(Math.PI*2)
      w.rotation.x=-this.spin[i]
    })
    this.front.rotation.y=-Math.max(-.22,Math.min(.22,s.steer||0))
    this.updateMatrixWorld()
  }
  // First person: the head and torso are hidden so they do not fill the view.
  seat(on){this.rider.upper.visible=!on}
  eye(camera,look=0){
    camera.position.set(0,1.43,.2).applyEuler(this.lean.rotation).applyQuaternion(this.quaternion).add(this.position)
    camera.quaternion.copy(this.quaternion).multiply(spin.setFromEuler(turn.set(-.2,-look,this.lean.rotation.z*.55,'YXZ')))
  }
}
const spin=new T.Quaternion(),turn=new T.Euler()
const HIP=new T.Vector3(0,.87,.27),DOWN=new T.Vector3(0,1,0)
// A rider in leathers, built from rounded limbs around the hip.
class Rider extends T.Group{
  constructor(paint){
    super()
    const leather=paint(new T.Vector3(.085,.09,.1),.1,.5)
    const panel=paint(new T.Vector3(.16,.66,.08),.15,.4)
    const black=paint(new T.Vector3(.04,.04,.045),.2,.6)
    const shell=paint(new T.Vector3(.07,.08,.09),.35,.08)
    const visor=paint(new T.Vector3(.015,.018,.025),.9,.03)
    this.upper=new T.Group()
    this.add(this.upper)
    const at=p=>new T.Vector3(...p).sub(HIP)
    const add=(parent,geometry,material,position)=>{
      const mesh=new T.Mesh(geometry,material)
      mesh.position.copy(position)
      parent.add(mesh)
      return mesh
    }
    const limb=(parent,a,b,r,material,flat=1)=>{
      const from=at(a),to=at(b),axis=to.clone().sub(from),length=axis.length()
      const mesh=add(parent,new T.CapsuleGeometry(r,length,6,14),material,from.add(to).multiplyScalar(.5))
      mesh.quaternion.setFromUnitVectors(DOWN,axis.normalize())
      mesh.scale.x=flat
      return mesh
    }
    const ball=(parent,p,r,material)=>add(parent,new T.SphereGeometry(r,20,14),material,at(p))
    // Back, shoulders and chest, crouched over the tank.
    limb(this.upper,[0,.91,.24],[0,1.06,.11],.108,leather,1.15)
    limb(this.upper,[0,1.04,.125],[0,1.17,.01],.125,leather,1.35)
    limb(this.upper,[-.13,1.2,-.04],[.13,1.2,-.04],.095,leather)
    limb(this.upper,[0,1.09,.245],[0,1.21,.135],.02,panel,1.8)
    limb(this.upper,[0,1.22,-.07],[0,1.3,-.15],.055,black)
    ball(this.upper,[0,1.37,-.2],.135,shell).scale.set(1,.98,1.1)
    ball(this.upper,[0,1.365,-.262],.1,visor).scale.set(1.12,.62,.92)
    limb(this.upper,[0,1.49,-.24],[0,1.47,-.11],.018,panel)
    ball(this,[0,.87,.27],.13,leather).scale.set(1.2,.82,1)
    for(const s of [-1,1]){
      // Arms reach to the grips.
      limb(this.upper,[s*.2,1.19,-.05],[s*.3,1.02,-.16],.058,leather)
      limb(this,[s*.3,1.02,-.16],[s*.31,.89,-.33],.043,leather)
      ball(this.upper,[s*.3,1.02,-.16],.062,panel)
      ball(this,[s*.315,.875,-.365],.047,black)
      // Knees grip the tank and boots rest on the pegs.
      limb(this,[s*.11,.86,.25],[s*.25,.81,-.1],.08,leather)
      limb(this,[s*.25,.81,-.1],[s*.21,.43,.23],.056,leather)
      ball(this,[s*.262,.805,-.105],.066,panel)
      limb(this,[s*.21,.42,.24],[s*.21,.36,.13],.05,black)
    }
  }
  pose(lean,fall,side){
    this.position.copy(HIP).applyEuler(lean.rotation).add(lean.position)
    this.quaternion.copy(lean.quaternion)
    if(!fall)return
    // Thrown clear: over the bars in a short arc to lie on the road.
    this.position.lerp(point.set(side*.95,.2,-1.7),fall)
    this.position.y+=Math.sin(Math.PI*fall)*.55
    this.quaternion.slerp(spin.setFromEuler(turn.set(-1.25,side*.5,side*.35)),fall)
  }
}
const point=new T.Vector3()
