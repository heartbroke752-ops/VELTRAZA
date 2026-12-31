// The motorcycle: one converted model (art/bike.py), drawn in place of the car.
import * as T from 'three'
import {driverKit,driverFinish} from './glazing.js'
import {binary} from './asset.js'

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
// Where the machine's weight goes. Hard drive lifts the front wheel and hard
// braking the rear; the sprung parts squat and dive on their suspension.
export function bikeAttitude(ax,throttle,brake,speed){
  const wheelie=throttle>.7&&speed>1?clamp((ax-8)/4,0,1)*.24:0
  const stoppie=brake>.6&&speed>8?clamp((-ax-11)/6,0,1)*.13:0
  return {lift:wheelie-stoppie,squat:clamp(ax*.0032,-.045,.03)}
}
// A damped spring held in {x,v}.
function spring(m,to,k,c,dt){
  for(let t=dt;t>1e-6;t-=1/120){
    const h=Math.min(t,1/120)
    m.v+=((to-m.x)*k-m.v*c)*h
    m.x+=m.v*h
  }
  return m.x
}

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
${driverFinish}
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
  if(weave<-.5){
    vec3 h=vLocal/vec3(${driverKit.crown.join(",")});
    float rim=1.-nv;
    lit=driverHelmet(h,.52+.47*sat(.28+n.y),rim*rim,mirror)+keyLight*shade*spec*.24;
  }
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
  const files=[...new Set(head.parts.map(p=>p.tex).filter(Boolean))]
  await Promise.all(files.map(async tex=>{
    const blob=new Blob([await (await file('./models/'+tex)).arrayBuffer()],{type:'image/webp'})
    const map=new T.Texture(await createImageBitmap(blob))
    map.flipY=false;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;map.needsUpdate=true
    textures.set(tex,map)
  }))
  return new Bike(u,lib,head,buf,4+size,textures)
}
class Bike extends T.Group{
  constructor(u,lib,head,buf,at,textures){
    super()
    this.name=bikeSpec.name
    this.lean=new T.Group()
    this.add(this.lean)
    this.sprung=new T.Group()
    this.lean.add(this.sprung)
    this.lean.rotation.order='ZXY'
    this.lift={x:0,v:0};this.squat={x:0,v:0}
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
      ;({front:this.front,rear:this.rear,body:this.sprung})[part.group].add(mesh)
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
    const rest=s.wrecked||!dt
    const aim=rest?{lift:0,squat:0}:bikeAttitude(s.ax||0,s.throttle||0,s.brake||0,Math.abs(s.vel||0))
    const lift=s.wrecked?this.lift.x=this.lift.v=0:spring(this.lift,aim.lift,70,13,dt)
    const squat=spring(this.squat,aim.squat,210,17,dt)
    this.lean.rotation.x=lift
    // Pivot about whichever tyre stays on the road.
    pivot.set(0,0,lift>0?.72:-.72)
    this.lean.position.copy(pivot).sub(point.copy(pivot).applyEuler(this.lean.rotation))
    this.lean.position.y+=(s.heave||0)*.4+.26*Math.abs(Math.sin(this.lean.rotation.z))*fall
    this.sprung.rotation.x=squat
    this.sprung.position.set(0,.5,0).sub(point.set(0,.5,0).applyEuler(this.sprung.rotation))
    this.rider.move(s,lean,dt)
    this.rider.pose(this.lean,fall,this.side||1)
    ;[this.front,this.rear].forEach((w,i)=>{
      this.spin[i]=(this.spin[i]+(s.vel||0)*dt/w.userData.radius)%(Math.PI*2)
      w.rotation.x=-this.spin[i]
    })
    this.front.rotation.y=-Math.max(-.22,Math.min(.22,s.steer||0))
    this.updateMatrixWorld()
  }
  // First person: the head and torso are hidden so they do not fill the view.
  seat(on){this.rider.seat(on)}
  eye(camera,look=0){
    camera.position.set(0,1.43,.2).applyEuler(this.lean.rotation).add(this.lean.position).applyQuaternion(this.quaternion).add(this.position)
    camera.quaternion.copy(this.quaternion).multiply(spin.setFromEuler(turn.set(-.2+this.lean.rotation.x*.7+this.rider.tuck*.025,-look,this.lean.rotation.z*.55,'YXZ')))
  }
}
const spin=new T.Quaternion(),turn=new T.Euler(),pivot=new T.Vector3()
const HIP=new T.Vector3(0,.87,.27),DOWN=new T.Vector3(0,1,0)
// A rider in leathers, built from rounded limbs around the hip.
class Rider extends T.Group{
  constructor(paint){
    super()
    const leather=paint(new T.Vector3(...driverKit.suit),.1,.5)
    const panel=paint(new T.Vector3(...driverKit.glove),.15,.4)
    const black=paint(new T.Vector3(.04,.04,.045),.2,.6)
    const shell=paint(new T.Vector3(.093,.101,.116),.35,.08,null,-1)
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
      mesh.userData.length=length
      return mesh
    }
    const ball=(parent,p,r,material)=>add(parent,new T.SphereGeometry(r,20,14),material,at(p))
    // Back, shoulders and chest, crouched over the tank.
    const torso=ball(this.upper,[0,1.05,.116],1,leather)
    torso.scale.set(...driverKit.chest)
    torso.rotation.x=-.7
    for(const sign of [-1,1]){
      limb(this.upper,[sign*.105,.944,.285],[sign*.116,1.206,.038],.014,panel)
    }
    this.tuck=this.hang=this.twist=0
    this.arms=[];this.legs=[]
    limb(this.upper,[0,1.22,-.07],[0,1.3,-.15],.055,black)
    for(const part of ['crown','chin']){
      const g=new T.SphereGeometry(1,32,20).scale(...driverKit[part])
      if(part==='chin')g.translate(...driverKit.offset.map(v=>-v))
      add(this.upper,g,shell,at([0,1.37,-.2]))
    }
    ball(this,[0,.87,.27],.13,leather).scale.set(1.2,.82,1)
    for(const s of [-1,1]){
      // Arms reach to the grips.
      const shoulder=[s*.2,1.19,-.05],elbow=[s*.3,1.02,-.16],wrist=[s*.31,.89,-.33]
      const arm={s,shoulder:at(shoulder),elbow:at(elbow),wrist:at(wrist),
        top:limb(this,shoulder,elbow,.058,leather),fore:limb(this,elbow,wrist,.043,leather),
        joint:ball(this,elbow,.062,panel)}
      // The glove turns with the grip it holds.
      arm.hand=add(this,new T.SphereGeometry(1,14,10).scale(.046,.038,.062),panel,at([s*.315,.875,-.365]))
      add(arm.hand,new T.BoxGeometry(.088,.022,.05),panel,new T.Vector3(0,.038,.012))
      this.arms.push(arm)
      // Knees grip the tank and boots rest on the pegs.
      const hip=[s*.11,.86,.25],knee=[s*.25,.81,-.1],ankle=[s*.21,.43,.23]
      this.legs.push({s,hip:at(hip),knee:at(knee),ankle:at(ankle),
        thigh:limb(this,hip,knee,.08,leather),shin:limb(this,knee,ankle,.056,leather),
        cap:ball(this,[s*.262,.805,-.105],.066,panel)})
      limb(this,[s*.21,.42,.24],[s*.21,.36,.13],.05,black)
    }
  }
  seat(on){
    this.upper.visible=!on
    for(const {top,joint} of this.arms)top.visible=joint.visible=!on
  }
  // Tucks in under power and at speed, sits up to brake, hangs into bends and
  // rolls the right wrist with the throttle.
  move(s,lean,dt){
    const gas=s.wrecked?0:clamp(s.throttle||0,0,1),stop=s.wrecked?0:clamp(s.brake||0,0,1)
    const speed=Math.abs(s.vel||0)
    const follow=(from,to,rate)=>dt?from+(to-from)*(1-Math.exp(-rate*dt)):to
    this.tuck=follow(this.tuck,stop>.1&&speed>4?-stop*.7:clamp(gas*.65+speed/75*.55,0,1),6)
    this.hang=follow(this.hang,s.wrecked||speed<3?0:lean,7)
    this.twist=follow(this.twist,gas,16)
    this.upper.rotation.set(-.3*this.tuck,0,-.3*this.hang)
    this.upper.position.set(.13*this.hang,0,0)
    for(const {s:side,shoulder,elbow,wrist,top,fore,joint,hand} of this.arms){
      const turn=side>0?this.twist:0
      const a=va.copy(shoulder).applyEuler(this.upper.rotation).add(this.upper.position)
      const b=vb.copy(elbow).addScaledVector(vc.copy(a).sub(shoulder),.5)
      b.y-=turn*.055
      const c=vc.copy(wrist)
      c.y-=turn*.028
      span(top,a,b);span(fore,b,c)
      joint.position.copy(b)
      hand.rotation.x=turn*.75
    }
    for(const {s:side,hip,knee,ankle,thigh,shin,cap} of this.legs){
      const out=Math.max(0,side*this.hang)
      const a=va.copy(hip)
      a.x+=.07*this.hang
      const b=vb.copy(knee)
      b.x+=side*out*.22;b.y-=out*.07
      span(thigh,a,b);span(shin,b,ankle)
      cap.position.set(b.x+side*.012,b.y-.005,b.z-.005)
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
const point=new T.Vector3(),va=new T.Vector3(),vb=new T.Vector3(),vc=new T.Vector3(),axis=new T.Vector3()
// Lays a rounded limb between two joints.
function span(mesh,a,b){
  axis.copy(b).sub(a)
  const length=axis.length()
  mesh.position.copy(a).add(b).multiplyScalar(.5)
  mesh.scale.y=length/mesh.userData.length
  mesh.quaternion.setFromUnitVectors(DOWN,axis.divideScalar(length))
}
