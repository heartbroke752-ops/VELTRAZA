import * as T from 'three'
import {islets,rim,piers} from './lagoon.js'
import {common} from './light.js'
import {Batch} from './road.js'
import {CHUNK,roadPoint as world,random,stageAt} from './route.js'
import {facades} from './milan-detail.js'
import {alleyDistance,cutStreet,circleAt,parkLink,canalWidth,forecourt,headland,islandAt,cityLength,bridge,spacing,sightIslands,sightOffsets,waterways,bankAt,channel,sights,avenue,junction,coast,shore,avenues} from './city-route.js'

// The block shares materials and textures across all visible streets.
export function cityMaterial(uniforms){
  return new T.ShaderMaterial({uniforms:{...uniforms,wallAtlas:{value:facades()}},side:T.DoubleSide,
    vertexShader:`
    attribute vec3 tone;
    varying vec3 P,N,C;
    varying vec2 detail;
    void main(){
      P=position;N=normal;C=tone;detail=uv;
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
    fragmentShader:common+`
    uniform sampler2D wallAtlas;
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
          vec3 ray=reflect(normalize(P-cameraPosition),n);
          float skyline=smoothstep(-.04,.14,ray.y+.08*sin(ray.x*32.));
          c=mix(vec3(.055,.091,.12),mist*.68,skyline)*(.63+.28*seed);
          if(f.x>.47||f.y>.445)c*=.29;
          if(f.y<.04)c*=1.45;
        }else{
          vec3 tile=texture2D(wallAtlas,grid*.25).rgb;
          c=tile*tile*mix(vec3(1.),C*1.18,smoothstep(.39,.72,tile.r));
          if(seed>.8&&f.x<.17&&f.y<.265)glow=.52*dusk;
        }
      }
      if(kind>2.5&&kind<3.5)glow=1.6;
      if(kind>4.5&&kind<5.5){
        vec2 tile=P.xz*vec2(.82,1.6);
        tile.x+=.5*mod(floor(tile.y),2.);
        float seam=max(abs(fract(tile.x)-.5),abs(fract(tile.y)-.5));
        float joint=(1.-smoothstep(.0,.04,.5-seam))*(1.-smoothstep(8.,37.,length(P-cameraPosition)));
        c*=.89+.17*hash21(floor(tile))-.28*joint;
      }else if(kind>5.5&&kind<6.5){
        vec3 ray=reflect(normalize(P-cameraPosition),n);
        float light=smoothstep(-.42,.55,ray.y+sin(13.*ray.x)*.08);
        c=mix(vec3(.038,.047,.046),mist*.61,light);
        c*=.81+.18*sin(y*3.3);
        if(fract(x*.68)<.05||abs(y-2.14)<.044)c=vec3(.06,.05,.044);
        if(y>2.2)glow=.12+dusk*.43;
      }else if(kind>7.5){
        c=mix(vec3(.034,.37,.39),vec3(.9,.97,.94),smoothstep(.1,.9,sin(P.x*2.+P.z*.6+clock*2.)*.42+.5));
      }else if(kind>6.5){
        c*=.81+.26*hash21(floor(P.xz*28.))+.065*sin(P.z*2.+sin(P.x*3.));
      }else if(kind>3.5&&kind<4.5){
        float wave=sin(P.z*8.+clock*1.4+sin(P.x*3.))+sin(P.x*13.+clock);
        c+=vec3(.055,.09,.11)*wave;
        c+=mist*.22;
        if(y<-.12){
          float glint=pow(max(0.,dot(reflect(normalize(P-cameraPosition),normalize(vec3(.057*wave,1.,.04*sin(P.z*2.+clock)))),sun)),85.);
          c=mix(vec3(.019,.33,.38),vec3(.012,.14,.25),smoothstep(0.,130.,length(P-cameraPosition)))+wave*.026;
          glow+=glint*1.4;
        }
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
// Ochres, creams, faded reds and grey stone of central Milan.
const palazzi=[[.84,.66,.4],[.9,.8,.6],[.74,.47,.33],[.8,.7,.55],[.62,.6,.55],[.86,.72,.5],[.7,.55,.42],[.77,.75,.68]]
const awnings=[[.092,.215,.051],[.35,.07,.05],[.06,.1,.17],[.8,.7,.5]]
export function cityBlock(start,material,forest,origin=0){
  // Assemble in street coordinates, then project the finished surfaces so
  // road seams, bridge decks, paths and canals follow exactly the same bends.
  const roadPoint=(d,l=0,h=0)=>new T.Vector3(l+origin,3+h,-d)
  const plots=[],sites=[],b=new Batch(),rng=random(start+83171+origin),zone=stageAt(start)
  // x is lateral, z follows the street. Landmarks share a rigid local frame.
  function frame(d,l,a=0){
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
      // Preserve the seeded sequence for the rest of the block.
      sites.push({point:p(x,y-.09*k,z),d:d+z,k,id:Math.floor(rng()*3),angle:rng()*tau,tint:rng()})
    }
    function arch(x,y,z,r,w,color){
      for(let i=0;i<14;i++){
        const pt=(j,k)=>p(x+k*Math.cos(j*Math.PI/14),y+k*Math.sin(j*Math.PI/14),z)
        b.face(pt(i,r),pt(i+1,r),pt(i+1,r+w),pt(i,r+w),color)
      }
    }
    return {p,box,ring,tree,arch}
  }
  if(parkLink(start,origin)){
    for(let l=shore;l<spacing-shore;l+=5){
      const v=(u,z)=>roadPoint(start+z,u,.004)
      for(let z=0;z<80;z+=8)b.face(v(l,z),v(l+5,z),v(l+5,z+8),v(l,z+8),green)
      if(l%20===0)frame(start+16,l).tree(0,0,0,1.45)
    }
  }
  const region=islandAt(origin)
  for(const dir of [-1,1]){
    const end=dir<0?region.from:region.to
    if(start!==(dir<0?end:end-CHUNK))continue
    const v=(l,t,h)=>roadPoint(end+dir*headland(l,origin,dir)*t,l,h)
    for(let l=-shore;l<shore;l+=25){
      b.face(v(l,0,-.04),v(l+25,0,-.04),v(l+25,.94,.03),v(l,.94,.03),green)
      b.face(v(l,.94,.03),v(l+25,.94,.03),v(l+25,1,-.22),v(l,1,-.22),cream,7)
      if(l%100===0&&Math.abs(l)<530){
        const d=end+dir*headland(l,origin,dir)*.52
        frame(d,l).tree(0,0,0,1.74)
      }
    }
  }
  const crossing=start+40
  for(const lane of avenues){
    if(cutStreet(crossing,origin+lane)){
      for(let u=12;u<148;u+=4)frame(crossing,lane+u+2).box(0,0,0,4,.09,13,green)
      for(let u=24;u<145;u+=30)if(alleyDistance(crossing,origin+lane+u)>13)
        frame(crossing,lane+u).tree(0,0,0,1.4)
    }
    if(!circleAt(crossing,origin+lane))continue
    const {ring}=frame(crossing,lane)
    ring(0,.123,0,11,0,0,[.083,.082,.078],32)
    ring(0,.124,0,4.25,.06,4.1,chalk,24)
    ring(0,.185,0,4.1,0,0,chalk,24)
    ring(0,.188,0,3.78,.052,0,green,24)
    frame(crossing,lane).tree(0,.24,0,1.32)
    for(let i=0;i<12;i++){
      const a=i*tau/12
      frame(crossing+7.8*Math.sin(a),lane+7.8*Math.cos(a)).box(0,.126,0,.16,.01,1.45,chalk,0,a)
    }
  }
  const canal=zone===5&&!origin
  if(channel(start,origin)){
    // A cut through the island. The asphalt meshes carry on across the water.
    for(const lane of avenues)for(const side of [-1,1]){
      for(let d=start;d<start+CHUNK;d+=8){
        const {box}=frame(d+4,lane+side*6)
        const length=8.15
        box(0,-.26,0,3,.34,length,stone)
        box(side*1.24,.08,0,.16,1.22,.18,iron)
        box(side*1.24,1.22,0,.17,.12,length,iron)
        box(side*1.24,.61,0,.09,.08,length,iron)
      }
    }
  }else{
  for(const l of waterways)for(let d=start;d<start+CHUNK;d+=4){
    if(Math.abs(d+2-junction(d+2))<8)continue
    const v=(z,x,y)=>roadPoint(d+z,bankAt(d+z,l,origin)+x*canalWidth(d+z,l,origin)/11,y)
    b.face(v(0,-11,.052),v(0,11,.052),v(4,11,.052),v(4,-11,.052),[.018,.21,.26],4)
    for(const k of [-11,11])if(alleyDistance(d+2,origin+bankAt(d+2,l,origin)+k*canalWidth(d+2,l,origin)/11)>7)b.face(v(0,k,0),v(0,k,.69),v(4,k,.69),v(4,k,0),stone)
  }
  for(const side of [-1,1]){
    const inland=parkLink(start,side>0?origin:origin-spacing)
    const water=canal&&side===-1
    for(let d=start;d<start+CHUNK;d+=2){
      // Long flat surfaces need fewer samples than the asphalt mesh.
      // Stop every run at a crosswalk or a chunk boundary.
      const local=d-start,hasJ=junction(start+40)===start+40
      const begin=hasJ&&local>=46?46:hasJ&&local>=34?34:0
      const end=hasJ&&local<34?34:hasJ&&local<46?46:80
      const span=Math.min(8,end-local)
      const band=(x,x2,y,color,kind=0)=>{
        if((local-begin)%8)return
        const v=(dz,u)=>roadPoint(d+dz,u*side,y)
        b.face(v(0,x),v(0,x2),v(span,x2),v(span,x),color,kind)
      }
      const junctionGap=Math.abs(d+1-junction(d+1))
      // The continuous subgrade and curb risers seal every street edge.
      band(0,shore,-.075,stone)
      if((local-begin)%8===0)for(const lane of [0,avenue,250,410,coast]){
        for(const edge of [-1,1]){
          if(!lane&&edge<0||junctionGap<6&&(lane!==coast||edge<0))continue
          const x=side*(lane+edge*4.585)
          const p=(z,y)=>roadPoint(d+z,x,y)
          b.face(p(0,-.081),p(span,-.081),p(span,.086),p(0,.086),chalk)
        }
      }
      if(junctionGap<6&&bridge(junction(d+1),side>0?origin:origin-spacing))continue
      band(coast+4.58,582,.065,stone,5)
      band(582,616,.01,inland?green:[.91,.72,.43],inland?0:7)
      band(616,shore,.01,inland?green:[.64,.47,.27],inland?0:7)
      if(!inland&&local%8===0){
        const surf=(z,l,h)=>roadPoint(d+z,side*l,h)
        b.face(surf(0,shore,.01),surf(0,shore+2,-.22),surf(8,shore+2,-.22),surf(8,shore,.01),chalk,8)
      }
      if(junctionGap>=6){
        for(let n=6;n<avenues.length;n++){
          const a=avenues[n-1],z=avenues[n]
          band(a+4.58,a+11,.065,stone,5)
          band(a+11,z-11,.025,[.19,.32,.108])
          band(z-11,z-4.58,.065,stone,5)
        }
      }
      if(junctionGap<6)continue
      band(4.58,water?7.8:avenue-4.58,.065,[.57,.515,.445],5)
      band(4.58,4.86,.085,chalk)
      band(avenue-4.87,avenue-4.58,.085,chalk)
      band(avenue+4.58,avenue+4.87,.085,chalk)
      if(water){band(7.8,22,.025,[.025,.18,.189],4);band(22,avenue-4.58,.065,stone,5)}
      const {box}=frame(d+1,side*4.72)

      if(water){
        if(junctionGap<8)continue
        box(-2.8,.08,0,.13,1,.15,iron)
        box(-2.8,1,0,.08,.09,2.05,iron)
      }
    }
    for(let d=start+10;d<start+80;d+=20){
      const gap=Math.abs(d-junction(d))
      const plaza=sights.some(([at],id)=>sightIslands[id]===origin&&d>at-28&&d<at+205)
      const park=(origin?origin<0&&zone===1:zone===2)&&side===-1&&!plaza
      const modern=origin?origin===1400&&zone===3:zone===3||zone===4
      const modernBlock=modern&&rng()>.25
      const span=gap<20?7.5:19.85,at=d+(gap<20?Math.sign(d-junction(d))*6.2:0)
      function house(l,front,rich){
        const {box,tree}=frame(at,side*l)
        const floors=modernBlock?6+Math.floor(rng()*10):3+Math.floor(rng()*4)
        const h=floors*3.45+.18,tint=walls[Math.floor(rng()*walls.length)]
        const x=front*side
        box(0,0,0,16,h,span,modernBlock?glass:tint,modernBlock?2:1)
        box(0,h,0,16.65,.36,span+.3,modernBlock?iron:chalk)
        if(!modernBlock){
          box(0,h+.35,0,15.85,1.13,span-.4,terracotta)
          box(1,h+1.42,0,10,.56,span-.9,terracotta)
          box(3,h+1.5,2,1,1.85,1.32,brick)
          box(0,3.56,0,16.65,.24,span+.22,chalk)
          if(rich){
            for(const j of (gap<20?[0]:[-6,0,6])){
              const cloth=rng()<.5?green:brick
              box(x*8.3,2.85,j,1.68,.21,4.8,cloth)
              box(x*8.96,2.61,j,.12,.34,4.8,cloth)
              box(x*8.1,.1,j,.25,2.55,4.2,iron,6)
              box(x*8.24,.15,j,.04,2.37,.11,stone)
              box(x*8.24,.15,j,.04,.22,4.18,chalk)
            }
            for(let f=1;f<floors;f+=2){
              const y=3.45*f+.34
              box(x*8.54,y,0,1.24,.19,5.7,chalk)
              box(x*9.1,y+1,0,.08,.09,5.7,iron)
              for(let k=-4;k<=4;k++)box(x*9.1,y,k*.69,.05,1,.05,iron)
              box(x*8.75,y+.19,1.19,.44,.31,1.68,terracotta)
              box(x*8.75,y+.5,1.19,.5,.23,1.77,green)
            }
          }
        }
        if(rich&&gap>=20&&rng()>.26)tree(x*11,0,1,1+rng()*.54)
      }
      // Six colourways, varied eaves and shopfront widths from the lake kit.
      function plot(l,front){
        const n=Math.floor(d/20)+Math.abs(l)*5+(side>0?7:0)
        if(l>150&&alleyDistance(d,origin+side*l)<24)return
        plots.push({d,l:origin+side*l,front:front*side,n:n+Math.abs(origin/100)})
      }
      // A Milanese street is a continuous wall of palazzi behind the pavement.
      // Each frontage faces its avenue; the tram siding keeps its own room.
      // Ironwork and awnings go only on the street in front of the driver;
      // fronts seen across a block keep their shape and windows.
      function palazzo(l,face,detail=false){
        const {box}=frame(at,side*l)
        const x=face*side,deep=14
        const floors=modern&&rng()>.45?7+Math.floor(rng()*6):4+Math.floor(rng()*3)
        const tower=floors>6,h=floors*3.45+.9
        const tint=palazzi[Math.floor(rng()*palazzi.length)]
        const cloth=awnings[Math.floor(rng()*awnings.length)]
        box(0,0,0,deep,h,span,tower?glass:tint,tower?2:1)
        // Stone ground floor with lit shop windows and a moulding above.
        box(x*(deep/2+.08),0,0,.2,3.7,span,stone)
        for(const j of gap<20||!detail?[0]:[-6.4,0,6.4]){
          box(x*(deep/2+.22),.3,j,.1,2.5,gap<20?5:detail?4.6:17,iron,6)
          if(detail&&rng()>.45)box(x*(deep/2+.8),2.95,j,1.3,.12,5.2,cloth)
        }
        box(x*(deep/2+.2),3.7,0,.46,.28,span,chalk)
        box(0,h,0,deep+1,.34,span,tower?iron:chalk)
        if(!tower){
          box(0,h+.34,0,deep-.2,.85,span-.15,terracotta)
          if(detail)box(0,h+1.19,0,deep-5,.7,span-.3,terracotta)
          if(detail)box(rng()*4-2,h+1.8,rng()*span*.6-span*.3,.8,1.5,1,brick)
          // Iron balconies on one or two floors, never the same pattern twice.
          const first=1+Math.floor(rng()*2),wide=gap<20?5.4:rng()>.5?17:6
          for(let f=first;detail&&f<floors;f+=3){
            const y=3.45*f+.3,out=x*(deep/2+.55)
            box(out,y,0,1.1,.16,wide,chalk)
            box(out+x*.5,y+1.02,0,.07,.07,wide,iron)
            for(const k of [-wide/2,0,wide/2])box(out+x*.5,y+.16,k,.06,.9,.06,iron)
          }
        }
        // A quoin between neighbours reads as separate houses.
        if(detail)box(x*(deep/2+.1),3.9,span/2-.14,.16,h-3.9,.28,chalk)
      }
      const siding=!origin&&side>0&&zone!==5&&start%960===0&&d-start>40
      // A square stays open only on the side its landmark stands.
      const square=sights.some(([at],id)=>sightIslands[id]===origin&&
        Math.sign(sightOffsets[id])===side&&d>at-28&&d<at+205)
      if(!square&&!park){
        if(water)house(34,-1,true)
        else if(!siding)palazzo(18.6,-1,zone!==5)
      }
      if(!square){
        palazzo(avenue-18.6,1)
        palazzo(avenue+18.6,-1)
      }
      if(gap>=20){
        for(const l of [250,410,coast]){
          if(d%40!==10)plot(l-13,-1)
          if(l!==coast&&d%40!==10)plot(l+13,1)
        }
      }
      // Waterfront residences, gardens and striped beach parasols.
      if(gap>=28&&d%40===10){
        for(const lane of [250,410,coast]){
          if(alleyDistance(d,origin+side*(lane-32))<33)continue
          const block=frame(d,side*(lane-32))
          const height=5+((d+lane)%17)
          block.box(0,0,0,32,height,27,walls[(d+lane)%walls.length],1)
          block.box(0,height,0,33,.55,28,terracotta)
          if((d+lane)%3===0){
            for(const q of [-10,0,10])block.box(q,height+.5,0,8,3,19,cream,1)
            block.box(0,height+3.5,0,31,.57,20,iron)
          }else{
            for(let k=0;k<3;k++)block.box(0,height+.55+k*.74,0,28-k*7,.76,25-k*5,terracotta)
          }
          if(lane!==coast&&alleyDistance(d,origin+side*(lane+27))>30){
            const villa=frame(d,side*(lane+27))
            villa.box(0,0,0,24,9,26,chalk,1)
            villa.box(0,9,0,25,.61,27,brick)
          }
        }
      }
      if(d%80===30){
        for(const lane of [199,364,522])if(alleyDistance(d,origin+side*lane)>10)frame(d,side*lane).tree(0,0,0,1.45)
        if(!bridge(junction(d),side>0?origin:origin-spacing))for(let i=0;i<3;i++){
          const tent=frame(d+i*7,side*599)
          tent.ring(0,0,0,.068,2.35,.068,chalk,6)
          tent.ring(0,2.16,0,1.83,.61,0,i===1?chalk:brick,10)
          tent.box(side*2,.17,0,1,.14,2.2,chalk)
          tent.box(side*2,.32,-.78,1,.25,.58,brick)
        }
      }
      if(gap>=20){
        const verge=frame(d,side*(avenue+9))
        verge.tree(side*.94,0,0,.97+rng()*.42)
        verge.box(-side*2.7,0,0,.15,6,.15,iron)
        verge.box(-side*2.7,6,0,.73,.42,.48,chalk,3)
      }
      if(park&&gap>=20){
        const garden=frame(d,-24)
        garden.box(0,.085,0,30,.07,21,green)
        for(let j=-1;j<=1;j++)garden.tree(j*6,0,j*5,1.2+rng())
      }
      if(forecourt(d,origin,side))continue
      if(plaza&&!water&&gap<20){
        const corner=frame(at,side*10)
        corner.tree(0,0,0,1.1)
        corner.box(0,.05,0,3.2,.45,2.9,stone)
        corner.box(0,.5,0,3,.12,2.65,green)
      }
      if(plaza&&!water&&gap>=20){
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
      if(d%40===10&&gap>12){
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
  }
  // Heritage tram on the piazza siding, away from the active lanes.
  if(!origin&&start>=0&&start%960===0&&zone!==5){
    const {box}=frame(start+71,15)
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
    if(origin!==sightIslands[i]||start!==at+80)continue
    const offset=sightOffsets[i]
    const {box,ring,tree,arch}=frame(at+105,offset,i===0?0:-Math.sign(offset)*(i===6?.04:.25))
    if(i>=8){
      monument(i,frame(at+105,offset,-Math.sign(offset)*.32))
    }else if(i===0){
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
  if(junction(crossing)===crossing&&bridge(crossing,origin)){
    for(const dir of [-1,1]){
      for(let l=576;l<824;l+=4){
        const {box}=frame(crossing,l+2)
        box(0,-1,dir*6.4,4.02,1.08,1.42,stone)
        box(0,.96,dir*6.8,4.02,.15,.16,iron)
        box(0,.07,dir*6.8,.15,.98,.15,iron)
      }
    }
  }
  if(!origin&&start===cityLength-80){
    const {box}=frame(cityLength,0)
    for(const x of [-5.1,5.1])box(x,0,0,.41,6,.41,iron)
    box(0,5.3,0,10.65,.94,.39,iron)
    for(let k=0;k<24;k++)box((k-11.5)*.43,5.34+(k%2)*.43,-.21,.43,.43,.04,marble)
  }
  // Towers repeat the same footprint through many floors. Project each
  // centimetre of a footprint once, and discard the cache with this batch.
  const tmp=new T.Vector3(),positions=new Map()
  for(let i=0;i<b.pos.length;i+=3){
    const key=Math.round(b.pos[i]*100)*2000000+Math.round(b.pos[i+2]*100)
    const cached=positions.get(key)
    if(cached!==undefined){
      b.pos[i]=b.pos[cached];b.pos[i+2]=b.pos[cached+2]
    }else{
      world(-b.pos[i+2],b.pos[i],0,tmp)
      b.pos[i]=tmp.x;b.pos[i+2]=tmp.z
      positions.set(key,i)
    }
  }
  for(const {point} of sites)world(-point.z,point.x,point.y-3,point)
  const packet=b.packet(),geo=new T.BufferGeometry()
  for(const k of ['position','normal','tone','uv'])geo.setAttribute(k,new T.BufferAttribute(packet[k],k==='uv'?2:3))
  geo.setIndex(new T.BufferAttribute(packet.index,1))
  const mesh=new T.Mesh(geo,material)
  mesh.userData.plots=plots
  mesh.userData.own=true
  mesh.name='Milano '+start
  if(forest&&sites.length)forest.add(mesh,sites)
  return mesh
}

// A shared water plane continues beyond both ends and both beaches.
export function ocean(material){
  const b=new Batch(),p=(x,z)=>new T.Vector3(x,2.78,z)
  b.face(p(-6000,4000),p(6000,4000),p(6000,-28000),p(-6000,-28000),glass,4)
  for(const island of islets){
    const [x,z,w]=island
    const point=(i,f,y)=>{
      const [u,v]=rim(island,i)
      return new T.Vector3(x+(u-x)*f,y,z+(v-z)*f)
    }
    for(let i=0;i<32;i++){
      b.face(point(i,1,2.79),point(i+1,1,2.79),point(i+1,.9,3.7),point(i,.9,3.7),cream,7)
      b.face(point(i,.9,3.7),point(i+1,.9,3.7),point(i+1,0,w*.085+5),point(i,0,w*.085+5),green)
    }
    if(w>200){
      b.box(new T.Vector3(x,w*.085+12,z),5,18,5,0,chalk)
      b.box(new T.Vector3(x,w*.085+21,z),6,2,6,0,brick)
    }
  }
  for(const [x,z,w,h] of piers){
    b.box(new T.Vector3(x,3,z),w,.72,h,0,stone)
    if(h>w)for(let k=0;k<5;k++){
      const mooring=z-h*.38+k*h*.18
      b.box(new T.Vector3(x+34,3.08,mooring),52,.42,3,0,terracotta)
      b.box(new T.Vector3(x+40,3.36,mooring+9),21,1.73,6,0,marble)
      b.box(new T.Vector3(x+39,5,mooring+9),10,2,4,0,glass)
      b.box(new T.Vector3(x+43,10,mooring+9),.21,15,.21,0,iron)
    }
  }
  const packet=b.packet(),geo=new T.BufferGeometry()
  for(const key of ['position','normal','tone','uv'])geo.setAttribute(key,new T.BufferAttribute(packet[key],key==='uv'?2:3))
  geo.setIndex(new T.BufferAttribute(packet.index,1))
  return new T.Mesh(geo,material)
}

// Compressed landmark silhouettes fit the same setback as the piazzas.
function monument(i,{box,ring,arch}){
  const limestone=[.82,.75,.62],copper=[.13,.29,.23],ochre=[.87,.72,.47],rose=[.62,.27,.16],concrete=[.56,.45,.36]
  if(i===8){
    // Milano Centrale: a long stone front, three great portals and iron halls.
    box(0,0,4,40,17,18,limestone,1)
    box(0,17,4,42,1.4,19,chalk)
    box(0,18.4,4,26,6,14,limestone)
    box(0,24.4,4,28,1.2,15,chalk)
    for(const x of [-11,0,11]){
      box(x,0,-5.2,7,9,.5,shade)
      arch(x,9,-5.5,3.5,.9,chalk)
    }
    for(const x of [-17.5,-5.5,5.5,17.5])ring(x,0,-6,.8,16,.7,chalk,10)
    for(const x of [-19,19]){
      box(x,17,-3,4,6,4,limestone)
      ring(x,23,-3,2.4,3,0,stone,4)
    }
    for(const x of [-13,0,13])ring(x,18,20,7,6,0,iron,12)
  }else if(i===9){
    // Sant'Ambrogio: gabled brick front, loggia arches and two unequal towers.
    box(0,0,6,18,13,22,rose,1)
    for(let k=0;k<6;k++)box(0,13+k*.9,6,18-k*3,.9,22,terracotta)
    for(const x of [-6,0,6]){
      box(x,0,-5.2,4,5,.4,shade)
      arch(x,5,-5.4,2,.6,limestone)
      box(x,8,-5.2,3,2.6,.4,shade)
      arch(x,10.6,-5.4,1.5,.5,limestone)
    }
    for(const [x,h] of [[-12.5,23],[12.5,31]]){
      box(x,0,-1,6,h,6,rose)
      for(let y=6;y<h;y+=6)box(x,y,-1,6.4,.4,6.4,limestone)
      box(x,h-4,-4.1,2.4,2.6,.3,shade)
      ring(x,h,-1,4.3,3.4,0,terracotta,4)
    }
  }else if(i===10){
    // Torre Velasca: a slim shaft carrying its wider head on slanted struts.
    box(0,0,0,13,48,13,concrete,1)
    for(let y=4;y<48;y+=4)box(0,y,0,13.5,.3,13.5,limestone)
    for(const x of [-7.4,-2.5,2.5,7.4])for(const z of [-7.4,7.4]){
      for(let k=0;k<6;k++)box(x,42+k,z*(.9+k*.03),.55,1.2,.7,concrete)
    }
    box(0,48,0,17,19,17,concrete,1)
    box(0,67,0,18,.8,18,limestone)
    box(0,67.8,0,11,5,11,concrete,1)
    ring(0,72.8,0,7,4,0,copper,4)
  }else{
    // La Scala: rusticated porch, columned upper floor, pediment and fly tower.
    box(0,0,5,30,15,20,ochre,1)
    box(0,15,5,31,.8,21,chalk)
    box(0,0,-7,20,5.5,5,limestone)
    for(const x of [-6.5,0,6.5]){
      box(x,0,-9.6,3.6,3.2,.3,shade)
      arch(x,3.2,-9.8,1.8,.5,chalk)
    }
    for(const x of [-9,-5.4,-1.8,1.8,5.4,9])ring(x,5.5,-5.6,.55,7.5,.48,chalk,10)
    for(let k=0;k<6;k++)box(0,13+k*.6,-5.4,20-k*3.3,.6,1.4,chalk)
    box(0,15.8,8,20,5,12,ochre)
    for(let k=0;k<4;k++)box(0,20.8+k*.9,8,21-k*5,.9,13,copper)
  }
}
