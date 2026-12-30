import * as T from 'three'
import {common} from './light.js'
import {Batch} from './road.js'
import {CHUNK,roadPoint,heading,random,stageAt} from './route.js'
import {sights} from './city-route.js'

// One opaque batch per block. Facade details are evaluated on the GPU so
// windows and shutters need neither textures nor individual draw calls.
export function cityMaterial(uniforms){
  return new T.ShaderMaterial({uniforms,side:T.DoubleSide,
    vertexShader:`
    attribute vec3 tone;
    varying vec3 P,N,C;
    varying vec2 detail;
    void main(){
      P=position;N=normal;C=tone;detail=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
    fragmentShader:common+`
    varying vec3 P,N,C;
    varying vec2 detail;
    void main(){
      vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
      vec3 c=C;
      float y=P.y-3.,kind=detail.x;
      float x=dot(vec2(-n.z,n.x),P.xz);
      float glow=0.;
      if(kind>.5&&kind<2.5&&abs(n.y)<.2){
        vec2 grid=vec2(x/3.1,(y-.18)/3.45);
        vec2 f=abs(fract(grid)-.5);
        float seed=hash21(floor(grid));
        vec3 pane=mix(vec3(.036,.059,.073),vec3(.25,.38,.46),seed*.56+smoothstep(2.,74.,y)*.4);
        if(kind>1.5){
          c=mix(pane,C,.25);
          if(f.x>.47||f.y>.445)c*=.34;
          if(f.y<.04)c*=1.45;
        }else{
          if(f.y>.46)c*=.78;
          if(f.x<.33&&f.y<.36)c*=1.21;
          if(f.x<.38&&f.y<.318)c=vec3(.061,.106,.081);
          if(f.x<.21&&f.y<.325){
            c=pane;
            if(f.x<.012||abs(f.y-.14)<.012)c*=2.;
            if(seed>.73)glow=.09+.61*dusk;
          }
          if(f.x<.27&&abs(fract(grid.y)-.173)<.03)c=vec3(.68,.60,.48);
        }
      }
      if(kind>2.5&&kind<3.5)glow=1.6;
      if(kind>4.5){
        vec2 tile=P.xz*vec2(.82,1.6);
        tile.x+=.5*mod(floor(tile.y),2.);
        float seam=max(abs(fract(tile.x)-.5),abs(fract(tile.y)-.5));
        float joint=(1.-smoothstep(.0,.04,.5-seam))*(1.-smoothstep(8.,37.,length(P-cameraPosition)));
        c*=.89+.17*hash21(floor(tile))-.28*joint;
      }else if(kind>3.5){
        float wave=sin(P.z*8.+clock*1.4+sin(P.x*3.))+sin(P.x*13.+clock);
        c+=vec3(.055,.09,.11)*wave;
        c+=mist*.22;
      }
      float sh=surfaceLight(P,n);
      float noise=hash21(floor(P.xz*7.+P.y*13.));
      vec3 lit=c*(ambientLight(n,P)+keyLight*max(0.,dot(n,sun))*sh);
      lit*=.92+.1*noise;
      lit*=mix(.64,1.,smoothstep(0.,2.8,y));
      lit+=glow*vec3(1.,.65,.27);
      gl_FragColor=vec4(aerial(lit,P),1.);
    }`})
}

const chalk=[.81,.75,.63],marble=[.95,.87,.79],brick=[.51,.156,.077],iron=[.056,.077,.075],
  glass=[.15,.32,.41],green=[.092,.215,.051],gold=[1,.54,.054],cream=[.93,.66,.32],
  stone=[.49,.43,.36],shade=[.058,.048,.045],terracotta=[.47,.135,.059]
const walls=[chalk,[.78,.43,.25],[.86,.68,.41],[.69,.43,.35],[.67,.65,.53],[.59,.66,.63]]
const tau=Math.PI*2
export function cityBlock(start,material){
  const b=new Batch(),rng=random(start+83171),zone=stageAt(start)
  // x is lateral, z follows the street. Landmarks share a rigid local frame.
  function frame(d,l,a=heading(d)){
    const base=roadPoint(d,l),c=Math.cos(a),s=Math.sin(a)
    const p=(x,y,z)=>new T.Vector3(base.x+c*x+s*z,base.y+y,base.z+s*x-c*z)
    function box(x,y,z,w,h,t,color,detail=0,turn=0){
      b.box(p(x,y+h/2,z),w,h,t,a+turn,color,detail)
    }
    function ring(x,y,z,r,h,top,color,n=10,kind=0){
      const v=(i,r,y)=>p(x+r*Math.cos(i*tau/n),y,z+r*Math.sin(i*tau/n))
      for(let i=0;i<n;i++){
        const lo=v(i,r,y),hi=v(i,top,y+h),next=v(i+1,top,y+h)
        if(top)b.face(lo,v(i+1,r,y),next,hi,color,kind)
        else{
          const j=b.vertex(lo,kind,0,color)
          b.vertex(v(i+1,r,y),kind,0,color);b.vertex(hi,kind,0,color)
          b.idx.push(j,j+1,j+2)
        }
      }
    }
    function tree(x,y,z,k){
      box(x,y,z,.29*k,4*k,.29*k,shade)
      const tint=[.07+rng()*.09,.18+rng()*.18,.035+rng()*.05]
      ring(x,y+2.1*k,z,.64*k,1.8*k,2.14*k,tint,7)
      ring(x,y+3.9*k,z,2.14*k,1.65*k,1.47*k,tint,7)
      ring(x,y+5.55*k,z,1.47*k,.78*k,0,tint,7)
    }
    function arch(x,y,z,r,w,color){
      for(let i=0;i<14;i++){
        const pt=(j,k)=>p(x+k*Math.cos(j*Math.PI/14),y+k*Math.sin(j*Math.PI/14),z)
        b.face(pt(i,r),pt(i+1,r),pt(i+1,r+w),pt(i,r+w),color)
      }
    }
    return {p,box,ring,tree,arch}
  }
  const canal=zone===5
  for(const side of [-1,1]){
    const water=canal&&side===-1
    for(let d=start;d<start+CHUNK;d+=4){
      const band=(x,x2,y,color,kind=0)=>{
        const v=(dz,u)=>roadPoint(d+dz,u*side,y)
        b.face(v(0,x),v(0,x2),v(4,x2),v(4,x),color,kind)
      }
      band(4.55,water?7.8:70,.065,[.57,.515,.445],5)
      band(4.55,4.86,.085,chalk)
      if(water){band(7.8,22,.025,[.025,.18,.189],4);band(22,70,.065,stone,5)}
      const {box}=frame(d+2,side*4.7)
      box(0,-.12,0,.28,.23,4.08,chalk)
      if(water){
        box(-2.8,.08,0,.13,1,.15,iron)
        box(-2.8,1,0,.08,.09,4.15,iron)
      }
    }
    for(let d=start+10;d<start+80;d+=20){
      const plaza=sights.some(([at])=>d>at-28&&d<at+205)
      const park=zone===2&&side===-1&&!plaza
      const modern=zone===3||zone===4
      const {box,tree,ring}=frame(d,side*(water?31:plaza?(zone===4?104:64):park?47:21))
      const h=modern?21+rng()*40:10.5+3.45*Math.floor(rng()*5)
      const tint=walls[Math.floor(rng()*walls.length)]
      box(0,0,0,16,h,19.8,modern?glass:tint,modern?2:1)
      box(0,h,0,16.7,.65,20.3,modern?iron:chalk)
      if(!modern){
        box(0,h+.65,0,15.9,1.1,19.4,terracotta)
        box(0,3.6,0,16.65,.28,20.05,chalk)
        for(let j=-6;j<=6;j+=6){
          box(-side*8.3,2.85,j,1.68,.21,4.8,j?brick:green)
          box(-side*8.96,2.61,j,.12,.34,4.8,j?brick:green)
          box(-side*8.1,.1,j,.25,2.55,4.2,iron)
        }
      }
      if(park||!plaza&&rng()>.42)tree(-side*(park?33:10.8),0,2,1+rng()*.55)
      if(park){
        const garden=frame(d,-24)
        garden.box(0,.085,0,30,.07,21,green)
        for(let j=-1;j<=1;j++)garden.tree(j*6,0,j*5,1.2+rng())
      }
      if(plaza&&!water){
        const street=frame(d,side*9.3)
        street.tree(0,0,0,d%40===10?.52:1.23)
        street.box(0,0,0,2.7,.42,2.7,chalk)
        street.box(0,.42,0,2.42,.09,2.42,green)
        for(let j=-8;j<10;j+=4){
          const post=frame(d+j,side*5.21)
          post.ring(0,.05,0,.14,.75,.087,iron,6)
          post.ring(0,.8,0,.105,.07,.1,gold,6)
        }
      }
      if(d%40===10){
        const lamp=frame(d,side*5.75)
        lamp.box(0,0,0,.13,5.9,.13,iron)
        lamp.box(-side*.64,5.8,0,1.45,.12,.19,iron)
        lamp.box(-side*1.25,5.66,0,.68,.14,.37,chalk,3)
        for(let k=-1;k<=1;k++)lamp.box(side*.53+k*.27,3.15,0,.27,1.59,.055,[green,marble,brick][k+1])
        lamp.box(0,4.72,0,2,.055,.055,iron)
        lamp.ring(0,.06,0,.23,.64,.14,iron,8)
      }
      if(water&&d%320===10){
        const bridge=frame(d,-14.85)
        for(let i=-7;i<=7;i++){
          const height=1.63-.026*i*i
          bridge.box(i,height,0,1.04,.31,2.55,brick)
          for(const z of [-1.2,1.2]){
            bridge.box(i,height,z,.09,1.28,.09,iron)
            bridge.box(i,height+1.2,z,1.1,.09,.09,iron)
          }
        }
      }
    }
  }
  // Heritage tram on the piazza siding, away from the active lanes.
  if(start>=0&&start%4000===0&&zone!==5){
    const {box}=frame(start+45,15)
    for(const x of [-.77,.77])box(x,.074,0,.085,.05,42,iron)
    box(0,.25,0,2.55,.46,14,iron)
    box(0,.7,0,2.58,1.02,14,cream)
    box(0,1.72,0,2.48,1.19,13.94,iron)
    box(0,2.91,0,2.66,.31,14.05,chalk)
    box(0,3.22,0,2.2,.17,12,stone)
    for(let k=-6;k<=6;k++)box(0,1.7,k*1.12,2.57,1.28,.09,cream)
    for(const x of [-1.1,-.38,.38,1.1])box(x,1.7,-7,.09,1.26,.18,cream)
    for(const x of [-.82,.82])box(x,1.13,-7.03,.24,.21,.1,chalk,3)
    box(0,.75,-7.13,2.62,.18,.2,iron)
  }
  for(const [i,[at]] of sights.entries()){
    if(start!==at+80)continue
    const offset=[-38,31,-39,25,-35,38,55,34][i]
    const {box,ring,tree,arch}=frame(at+105,offset,i===0?0:heading(at+105)-Math.sign(offset)*.32)
    if(i===0){
      // Candoglia marble, five portals, stepped nave and central lantern.
      for(let j=-2;j<=2;j++){
        const x=j*9,h=30-Math.abs(j)*5
        box(x,0,0,9,h,32,marble)
        box(x,.1,-16.2,4.3,7,.6,shade)
        for(const side of [-1,1]){
          box(x+side*2.43,0,-16.62,.35,7,.76,chalk)
          for(let k=0;k<3;k++){
            box(x+side*(3.1+k*.34),.1,-16.48,.16,h-1,.51,marble)
            ring(x+side*(3.1+k*.34),h-1,-16.48,.34,3.7,0,marble,5)
          }
          for(let k=0;k<8;k++)box(x+side*(2.2-k*.28),7+k*.49,-16.89,.44,.56,.51,marble)
        }
        for(let k=-3;k<=3;k++)box(x+k*.52,.1,-16.54,.08,6.9,.16,stone)
        arch(x,7,-16.65,2.2,.65,chalk)
        box(x,10,-16.2,3.1,h-13,.5,iron)
        for(let k=-1;k<=1;k++)box(x+k*.84,10,-16.6,.16,h-13,.27,chalk)
        for(let k=0;k<3;k++)box(x,8.5+k*.48,-16.53,8.9,.22,.9,chalk)
        for(let k=-4;k<=4;k++)box(x+k,h,-16,1,4-Math.abs(k)*.84,1,marble)
      }
      for(let j=0;j<=5;j++)for(let k=0;k<5;k++){
        const x=(j-2.5)*9,z=-17+k*8.4,h=35-Math.abs(j-2.5)*5
        box(x,0,z,1.54,h,1.9,chalk)
        for(let t=0;t<4;t++)box(x,h-2*t,z,2,.38,2.3,marble)
        ring(x,h,z,1.36,10,0,marble,6)
        ring(x,h+9,z,.24,1.8,0,gold,5)
      }
      for(let k=0;k<3;k++)box(0,.12+k*.21,-18,50-k,.22,6-k,marble)
      for(let k=0;k<24;k++)box(2.5*Math.sin(k*tau/24),24+2.5*Math.cos(k*tau/24),-16.89,.51,.51,.52,chalk)
      ring(0,28,4,7,12,4,chalk)
      ring(0,40,4,3,18,0,marble)
      ring(0,57,4,.82,3.4,.2,gold)
    }else if(i===1||i===3){
      const mall=i===1
      for(const x of [-11,11])box(x,0,0,10,20,10,chalk,1)
      box(0,13,0,13,7,10,chalk)
      box(0,19,0,33,1.2,11,marble)
      arch(0,10,-5.15,6,1.2,marble)
      for(const x of [-15,-7,7,15]){
        ring(x,0,-5.3,.89,16,.77,marble)
        box(x,15,-5.3,2,1,2,marble)
      }
      if(mall){
        ring(0,19,5,12,6,9,glass,24)
        ring(0,25,5,9,4,0,glass,24)
        box(0,0,14,13,18,1,shade)
      }else{
        for(const x of [-11,11]){
          box(x,0,-5.1,4,7,.3,shade)
          arch(x,7,-5.36,2,.55,marble)
        }
        for(let k=-3;k<=3;k++){
          box(k*1.48,21,0,1.04,1.55,3,iron)
          ring(k*1.48,22,-1,.55,1.5,.32,iron)
        }
      }
    }else if(i===2){
      box(0,0,0,51,11,7,brick)
      for(let x=-25;x<=25;x+=2)box(x,11,0,1.16,1.12,7,brick)
      for(const x of [-24,24]){
        ring(x,0,0,6,16,6,brick,20)
        ring(x,16,0,6.6,4,0,terracotta,20)
      }
      for(let k=0;k<3;k++){
        const w=11-k*3
        box(0,k*12,0,w,12,w,brick)
        box(0,k*12+11,0,w+1,1.4,w+1,chalk)
      }
      box(0,0,-5.6,5,7,.36,shade)
      arch(0,7,-5.86,2.5,.45,chalk)
      for(let j=0;j<32;j++)box(2*Math.sin(j*tau/32),17+2*Math.cos(j*tau/32),-4.2,.42,.42,.38,gold)
      ring(0,36,0,4,7,0,iron)
    }else if(i===4){
      for(const x of [-11,11]){
        const n=x<0?15:22
        box(x,0,0,16,n*3.6,17,iron,2)
        for(let k=1;k<=n;k++){
          box(x+(k%2?1:-1),3.6*k,0,21,.48,22,chalk)
          for(let j=-1;j<=1;j++)tree(x+j*6,3.6*k,-9.6,.43+rng()*.37)
          tree(x+9,3.6*k,rng()*12-6,.68)
        }
      }
    }else if(i===5){
      for(let k=0;k<26;k++){
        box(-16,k*4,-4,13,4,19,glass,2)
        if(k<21)box(3,k*4,7,14,4,16,glass,2,k*.055)
        if(k<17)box(22-k*k*.024,k*4,-9,13,4,13,glass,2)
      }
    }else if(i===6){
      box(0,0,0,64,26,56,stone,2)
      for(const x of [-29,29])for(const z of [-26,26]){
        ring(x,0,z,5,33,5,stone,16)
        for(let j=0;j<10;j++)ring(x,j*3,z,5.4,.59,5.4,chalk,16)
      }
      for(const z of [-26,26])box(0,32,z,76,2.7,3,brick)
      for(const x of [-29,29])box(x,32,0,3,2.7,72,brick)
    }else{
      for(let j=-2;j<=2;j++)box(j*7,0,0,7,10+3*rng(),9,walls[j+2],1)
      box(0,0,9,5,25,5,chalk,1)
      ring(0,25,9,4,8,0,brick,4)
    }
  }
  if(start===24000){
    const {box}=frame(24000,0)
    for(const x of [-5.1,5.1])box(x,0,0,.41,6,.41,iron)
    box(0,5.3,0,10.65,.94,.39,iron)
    for(let k=0;k<24;k++)box((k-11.5)*.43,5.34+(k%2)*.43,-.21,.43,.43,.04,marble)
  }
  const packet=b.packet(),geo=new T.BufferGeometry()
  for(const k of ['position','normal','tone','uv'])geo.setAttribute(k,new T.BufferAttribute(packet[k],k==='uv'?2:3))
  geo.setIndex(new T.BufferAttribute(packet.index,1))
  const mesh=new T.Mesh(geo,material)
  mesh.userData.own=true
  mesh.name='Milano '+start
  return mesh
}
