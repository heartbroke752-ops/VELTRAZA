import {directionAt} from './lagoon.js'
import * as T from 'three'
import {forkAt,channel,allLanes,islandAt,coast,blockLength,firstJunction,lastJunction,junction} from './city-route.js'
import {roadPoint,heading,clamp,random} from './route.js'
import {light,phase} from './city-traffic.js'

const coats=[0xb35536,0x354759,0xe1be71,0x538385,0x63605c,0x813748,0xabc1cd]
const skins=[0xe7ac84,0x995f42,0xc58b60,0xeac19b]
const bulbs=[0xff2811,0xffab05,0x05ff80]
const dark=0x222627
const up=new T.Vector3(0,1,0),axis=new T.Vector3(),object=new T.Object3D(),color=new T.Color()
const {PI,abs,sin,cos}=Math

// Reuse the same small set of shapes for every junction and walking pose.
function pool(scene,geometry,count){
  // These shapes turn only about the vertical, so light from above can be
  // baked into them and they read as rounded without a lighting pass.
  const normal=geometry.attributes.normal,shade=new Float32Array(normal.count*3)
  for(let i=0;i<normal.count;i++){
    const lit=.5+.5*Math.max(0,.35*normal.getX(i)+.8*normal.getY(i)+.45*normal.getZ(i)+.15)
    shade.fill(Math.min(1,lit),i*3,i*3+3)
  }
  geometry.setAttribute('color',new T.BufferAttribute(shade,3))
  const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({vertexColors:true}),count)
  mesh.frustumCulled=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.layers.set(5)
  mesh.count=0
  scene.add(mesh)
  return mesh
}
function put(mesh,p,w,h,z,ink,angle=0,tilt=0,power=1){
  if(mesh.count>=mesh.instanceMatrix.count)return
  object.position.copy(p)
  object.rotation.set(tilt,-angle,0,'YXZ')
  object.scale.set(w,h,z)
  object.updateMatrix()
  mesh.setMatrixAt(mesh.count,object.matrix)
  mesh.setColorAt(mesh.count++,color.setHex(ink).multiplyScalar(power))
}
function limb(mesh,a,b,w,ink){
  if(mesh.count>=mesh.instanceMatrix.count)return
  axis.subVectors(b,a)
  object.scale.set(w,axis.length(),w)
  object.position.lerpVectors(a,b,.5)
  object.quaternion.setFromUnitVectors(up,axis.normalize())
  object.updateMatrix()
  mesh.setMatrixAt(mesh.count,object.matrix)
  mesh.setColorAt(mesh.count++,color.setHex(ink))
}
export class StreetLife{
  constructor(scene){
    this.box=pool(scene,new T.BoxGeometry(),512)
    this.round=pool(scene,new T.SphereGeometry(.5,12,9),1400)
    this.limb=pool(scene,new T.CylinderGeometry(.44,.52,1,10),900)
    this.pools=[this.box,this.round,this.limb]
  }
  signal(j,l,dir,cross,time){
    const a=heading(j,l)+(cross?directionAt(j,l,PI/2):0)+(dir<0?PI:0)
    const pole=roadPoint(j+(cross?-dir*6.7:-dir*7.1),l+(cross?-dir*5.6:dir*5.3))
    const p=(x,y,z)=>new T.Vector3(pole.x+x*cos(a)+z*sin(a),pole.y+y,pole.z+x*sin(a)-z*cos(a))
    const state=light(j,time,cross)
    put(this.limb,p(0,2.28,0),.135,4.56,.135,dark)
    put(this.box,p(-1.32,4.55,0),2.8,.115,.14,dark,a)
    put(this.box,p(-2.55,4.55,0),.53,1.39,.34,0x151b1c,a)
    for(let i=0;i<3;i++){
      const y=4.98-i*.43
      put(this.round,p(-2.55,y,-.19),.34,.34,.11,state===i?bulbs[i]:0x303735,a,0,state===i?4:1)
      put(this.box,p(-2.55,y+.188,-.26),.44,.045,.24,dark,a)
    }
    const walk=phase(j,time)
    put(this.box,p(0,1.87,0),.27,.39,.25,dark,a)
    put(this.round,p(0,1.87,-.15),.16,.16,.07,walk>=36&&walk<45?bulbs[2]:bulbs[0],a,0,2)
  }
  person(d,l,angle,seed,time,moving=true){
    const rng=random(seed),scale=.91+.19*rng(),coat=coats[Math.floor(rng()*coats.length)]
    const skin=skins[Math.floor(rng()*skins.length)],trousers=rng()<.5?0x273749:0x453c38
    const a=heading(d,l)+directionAt(d,l,angle),origin=roadPoint(d,l,.063)
    const t=time*(5.3+rng())+rng()*6.28,step=moving?sin(t):0
    const bob=.032*step*step
    const point=(x,y,z)=>new T.Vector3(origin.x+scale*(x*cos(a)+z*sin(a)),origin.y+scale*y,origin.z+scale*(x*sin(a)-z*cos(a)))
    put(this.round,point(0,1.62+bob,.04),.218*scale,.298*scale,.24*scale,skin,a)
    put(this.round,point(0,1.716+bob,.01),.235*scale,.175*scale,.255*scale,seed%3?0x38291e:0x715444,a)
    // Neck, a chest that tapers to the waist, and rounded hips.
    put(this.limb,point(0,1.47+bob,.02),.09*scale,.11*scale,.09*scale,skin,a)
    put(this.round,point(0,1.3+bob,.005),.4*scale,.32*scale,.25*scale,coat,a)
    put(this.limb,point(0,1.12+bob,0),.31*scale,.4*scale,.21*scale,coat,a)
    put(this.round,point(0,.93+bob,0),.32*scale,.22*scale,.23*scale,trousers,a)
    if(seed%3===0)put(this.box,point(0,1.18+bob,-.166),.29,.362,.143,0x4a392b,a)
    for(const side of [-1,1]){
      const swing=step*side,lift=moving?.13*Math.max(0,cos(t)*side):0
      const knee=point(.095*side,.5+lift*.5,.145*swing+.065)
      const foot=point(.104*side,.105+lift,.287*swing)
      limb(this.limb,point(.091*side,.91+bob,0),knee,.158*scale,trousers)
      limb(this.limb,knee,foot,.125*scale,trousers)
      put(this.box,point(.104*side,.067+lift,.287*swing+.045),.126,.102,.235,0x242321,a)
      const elbow=point(.22*side,1.11+bob,-.122*swing-.042)
      limb(this.limb,point(.167*side,1.39+bob,0),elbow,.118*scale,coat)
      limb(this.limb,elbow,point(.207*side,.872+bob,.065-.21*swing),.098*scale,coat)
      put(this.round,point(.207*side,.835+bob,.068-.215*swing),.085*scale,.11*scale,.085*scale,skin,a)
      put(this.round,knee,.14*scale,.14*scale,.14*scale,trousers,a)
    }
  }
  update(s){
    for(const mesh of this.pools)mesh.count=0
    const time=s.time
    if(!s.racing&&!s.competing){
      for(const lane of allLanes){
        const {x,from,to}=islandAt(lane)
        if(abs(lane-s.l)>152)continue
        for(let j=junction(s.d)-blockLength;j<=s.d+170;j+=blockLength){
          if(forkAt(j,lane)||j<from||j>=to||j<firstJunction||j>lastJunction||Math.hypot(j-s.d,lane-s.l)>170)continue
          for(const dir of [-1,1]){
            this.signal(j,lane,dir,false,time)
            if((lane-x)*dir> -coast)this.signal(j,lane,dir,true,time)
            if(Math.hypot(j-s.d,lane-s.l)>86)continue
            const t=phase(j,time),walk=clamp((t-36.5)/8.4,0,1)
            const cycle=Math.floor((time+4-(j-firstJunction)/blockLength*7)/48)
            const side=dir*(cycle%2?-1:1)
            this.person(j+dir*8.4,lane+side*(walk-.5)*11.9,side*PI/2,j+dir+lane,time,walk>0&&walk<1)
          }
        }
        if(abs(lane-s.l)>85)continue
        for(let n=Math.floor(s.d/40)-3;n<=Math.floor(s.d/40)+3;n++){
          for(const side of [-1,1]){
            const seed=n*119+side*157+lane,rand=random(seed)
            const t=time*(.115+.042*rand())+rand()*6.28
            const d=n*40+20+9.5*sin(t)
            if(forkAt(junction(d),lane)&&abs(d-junction(d))<14)continue
            if(channel(d,x)||d<from||d>=to||abs(d-s.d)>85)continue
            this.person(d,lane+side*(6.22+rand()*.63),cos(t)>0?0:PI,seed,time,abs(cos(t))>.16)
          }
        }
      }
    }
    for(const mesh of this.pools){
      mesh.visible=mesh.count>0
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
}
