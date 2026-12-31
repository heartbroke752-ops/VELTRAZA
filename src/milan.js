import * as T from 'three'
import {elevation,piers} from './lagoon.js'
import {common} from './light.js'
import {Batch} from './road.js'
import {CHUNK,roadPoint as world,random,stageAt} from './route.js'
import {facades} from './milan-detail.js'
import {quarter,along,roadSteps,roadWidth,outskirts} from './quarters.js'
import {fountain,parkLink,headland,islandAt,cityLength,bridge,spacing,sightIslands,sightOffsets,sights,junction,shore} from './city-route.js'

// The block shares materials and textures across all visible streets.
export function cityMaterial(uniforms){
  return new T.ShaderMaterial({uniforms:{...uniforms,poolOrigin:{value:world(fountain.d,fountain.l)},wallAtlas:{value:facades()}},side:T.DoubleSide,
    vertexShader:`
    attribute vec3 tone;
    varying vec3 P,N,C;
    varying vec2 detail;
    void main(){
      #ifdef USE_INSTANCING
        P=(instanceMatrix*vec4(position,1.)).xyz;
        N=normalize(mat3(instanceMatrix)*normal);
        C=normal.y>.5?vec3(.42,.16,.08):vec3(.85,.71,.55);
        detail=vec2(1.,0.);
      #else
        P=position;N=normal;C=tone;detail=uv;
      #endif
      gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
    fragmentShader:common+`
    uniform sampler2D wallAtlas,schist;
    uniform vec3 poolOrigin;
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
      }else if(kind>11.5){
        float leaf=hash21(floor(P.xz*19.+P.y*14.));
        c*=.72+.52*leaf+.17*sin(P.z*9.+P.x*6.);
      }else if(kind>9.5){
        vec2 q=P.xz-poolOrigin.xz;
        vec3 eye=safeNorm(cameraPosition-P);
        float foam=0.;
        if(kind<10.5){
          // Fold the twelve impacts into a single sector. Each landing
          // emits circular wave fronts that decay across the basin.
          float a=mod(atan(q.y,q.x)+.2617994,.5235988)-.2617994;
          vec2 sector=length(q)*vec2(cos(a),sin(a));
          float r=min(distance(sector,vec2(2.35,0.)),distance(sector,vec2(3.85,0.)));
          float rings=sin(26.*r-6.5*clock)*exp(-1.35*r);
          float wave=sin(q.x*8.+clock*1.8+sin(q.y*5.))+cos(q.y*11.-clock*2.);
          n=normalize(vec3(.064*wave+.16*rings,1.,.08*cos(q.x*5.+q.y*9.-clock*2.2)+.13*rings));
          foam=(1.-smoothstep(.04,.44+.07*wave,r))*(.6+.4*hash21(floor(q*41.+clock*13.)));
          c=vec3(.026,.265,.278)+vec3(.012,.042,.052)*(wave+.8*rings);
        }else{
          float streak=sin(detail.y*68.-clock*21.+sin(P.y*9.));
          n=normalize(n+.13*vec3(streak,sin(42.*detail.y-17.*clock),-streak));
          c=mix(vec3(.11,.32,.37),vec3(.64,.86,.87),.51+.28*streak);
          foam=smoothstep(.79,1.,fract(detail.y))*.54;
        }
        vec3 ray=reflect(-eye,n);
        float fresnel=.045+.88*pow(1.-sat(dot(n,eye)),5.);
        vec3 reflected=mix(vec3(.075,.15,.12),fogTint(ray),smoothstep(-.11,.2,ray.y));
        float spec=pow(sat(dot(ray,sun)),120.);
        vec3 water=mix(c*(bounce+keyLight*.52),reflected,fresnel);
        water=mix(water,vec3(.86,.96,.98),foam)+keyLight*spec*1.8;
        gl_FragColor=vec4(aerial(water,P),1.);
        return;
      }else if(kind>8.5){
        vec2 uv=vec2(.83*P.x+.39*P.z+.52*P.y,P.z-.37*P.x+.81*P.y);
        vec4 coarse=texture2D(schist,uv*.19),fine=texture2D(schist,uv*1.24);
        vec3 grain=vec3(fine.r-.5,coarse.g-.5,fine.g-.5);
        n=normalize(n+.52*(grain-n*dot(grain,n)));
        float moss=smoothstep(.46,.85,coarse.a*.62+fine.a*.24+max(0.,n.y)*.22);
        c=mix(C,vec3(.107,.147,.056),moss)*(.38+.78*coarse.b+.48*fine.b);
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
    for(let l=shore;l<spacing-shore;l+=10){
      const v=(u,z)=>roadPoint(start+z,u,.004)
      for(let z=0;z<80;z+=16)b.face(v(l,z),v(l+10,z),v(l+10,z+16),v(l,z+16),stone,5)
      if(l%20===0)frame(start+16,l).tree(0,0,0,1.45)
    }
  }
  const region=islandAt(origin)
  for(const dir of [-1,1]){
    const end=dir<0?region.from:region.to
    if(start!==(dir<0?end:end-CHUNK))continue
    const v=(l,t,h)=>roadPoint(end+dir*headland(l,origin,dir)*t,l,h)
    for(let l=-shore;l<shore;l+=25){
      b.face(v(l,0,-.04),v(l+25,0,-.04),v(l+25,.94,.03),v(l,.94,.03),stone,5)
      b.face(v(l,.94,.03),v(l+25,.94,.03),v(l+25,1,-.22),v(l,1,-.22),cream,7)
      if(l%100===0&&Math.abs(l)<530){
        const d=end+dir*headland(l,origin,dir)*.52
        frame(d,l).tree(0,0,0,1.74)
      }
    }
  }
  const crossing=start+40
  const {streets,homes,junctions,rocks,rails}=quarter(start,origin)
  const upland=origin===-2800&&start>=3680
  for(const p of quarter(start,origin).trees){
    const {tree,ring}=frame(p.d,p.l-origin)
    tree(0,0,0,p.k)
    if(p.bed){
      ring(0,-.07,0,1.55,.17,1.49,stone,8)
      ring(0,.10,0,1.49,.04,0,green,8,12)
      for(const side of [-1,1]){
        ring(0,.1,side*.8,.57,.48,.43,[.066,.245,.052],6,12)
        ring(0,.58,side*.8,.43,.19,0,[.14,.34,.067],6,12)
      }
    }
  }
  // Fractured rock spurs use the same schist texture as Silverlake.
  for(const {d,l,r,h} of rocks){
    const tint=.135+rng()*.14
    const rim=Array.from({length:8},(_,i)=>{
      const a=i*tau/8,rad=r*(.78+.21*rng())
      return [0,1,2,3].map(k=>{
        const radius=rad*[1,.91,.64,.03][k]
        const height=k?h*[0,.37,.83,1][k]*(k===3?1:.82+rng()*.26):-r*.55
        return roadPoint(d+Math.cos(a)*radius,l-origin+Math.sin(a)*radius,height)
      })
    })
    for(let i=0;i<8;i++)for(let k=0;k<3;k++){
      const a=rim[i],z=rim[(i+1)%8],c=tint*(.7+.42*rng())
      b.face(a[k],z[k],z[k+1],a[k+1],[c,c*.91,c*.8],9)
    }
  }
  for(const {e,t,side,d,l} of rails){
    const v=(u,y,w=0)=>{
      const p=along(e,u,side*(e.w+1.05+w))
      return roadPoint(p.d,p.l-origin,y)
    }
    const {box}=frame(d,l-origin,along(e,t+2.5).angle)
    box(0,-.28,0,.16,1.18,.16,iron)
    for(const [y,z,w,a,color] of [[.44,.61,0,-.11,stone],[.61,.72,-.11,0,iron],[.72,.9,0,-.11,stone],[.9,.94,-.11,.04,chalk]])
      b.face(v(t,y,w),v(t+5,y,w),v(t+5,z,a),v(t,z,a),color)
    if(t%20===14)box(-side*.11,.79,0,.08,.14,.28,cream,3)
  }
  // Continuous ground with sand only on the exposed banks.
  const dx=upland?10:25,dz=upland?8:20
  for(let l=-shore;l<shore;l+=dx)for(let z=0;z<80;z+=dz){
    const beach=Math.abs(l+dx*.5)>600&&!parkLink(start,l<0?origin-spacing:origin)
    const v=(a,c)=>roadPoint(start+z+a,l+c,upland?-.14:-.06)
    b.face(v(0,0),v(0,dx),v(dz,dx),v(dz,0),beach?[.82,.63,.37]:upland?[.135,.226,.065]:stone,beach?7:upland?0:5)
  }
  for(const {e,lo,hi} of streets){
    if(e.kind==='bridge')continue
    for(const side of [-1,1]){
      const v=(t,w,h)=>{const p=along(e,t,(w-e.w+roadWidth(e,t))*side);return roadPoint(p.d,p.l-origin,h)}
      const count=roadSteps(e,lo,hi)
      for(let i=0;i<count;i++){
        const t=lo+(hi-lo)*i/count,end=i===count-1?hi:lo+(hi-lo)*(i+1)/count,w=e.w
        if(upland&&start>=3760){
          b.face(v(t,w,-.03),v(end,w,-.03),v(end,w+2,-.09),v(t,w+2,-.09),[.21,.185,.132],9)
          continue
        }
        const verge=5-3*outskirts(start+40,origin)
        const curb=t>e.a.trim+5&&end<e.length-e.b.trim-5?.063:-.022
        b.face(v(t,w,curb),v(end,w,curb),v(end,w+verge,curb),v(t,w+verge,curb),stone,5)
        if(curb>0)b.face(v(t,w,-.05),v(t,w,curb),v(end,w,curb),v(end,w,-.05),chalk)
      }
    }
  }
  for(const n of junctions){
    if(!n.circle)continue
    const {ring,tree}=frame(n.d,n.l-origin)
    ring(0,0,0,4.2,.091,4.2,stone,24)
    ring(0,.091,0,4.2,.12,4,chalk,24)
    ring(0,.215,0,4,0,0,chalk,24)
    ring(0,.22,0,3.7,.03,0,green,24)
    tree(0,.25,0,1.48)
  }
  for(const p of homes){
    const {d,l,n,angle,width}=p
    const {tree}=frame(d,l-origin,angle)
    if(p.style<.09){tree(0,0,0,1.18+rng()*.6);continue}
    const styles=outskirts(d,l)>.35?[5,2,3,9,8]:zone===3?[4,7,8,10,4,11]:
      p.court?[0,1,6,7,11]:[0,1,2,3,6,7,8,9,10,11,5,0]
    const model=styles[n%styles.length]
    const h=width*[1.24,1.08,.79,.87,1.97,.94,1.34,1.55,.75,.92,1.12,1.36][model]
    plots.push({...p,model,h})
  }
  if(!origin){
    for(const side of [-1,1])for(let d=start+10;d<start+80;d+=40){
      if(junctions.some(n=>n.signal&&Math.abs(n.d-d)<14))continue
      const {box}=frame(d,side*5.75)
      box(0,0,0,.15,5.9,.15,iron)
      box(-side*.65,5.82,0,1.48,.14,.38,chalk,3)
    }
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
      for(let l=576;l<824;l+=8){
        const {box}=frame(crossing,l+4)
        box(0,-1,dir*6.4,8.02,1.08,1.42,stone)
        box(0,.96,dir*6.8,8.02,.15,.16,iron)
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
    b.pos[i+1]+=elevation(-b.pos[i+2],b.pos[i])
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
  if(!origin&&start===Math.floor(fountain.d/CHUNK)*CHUNK)addFountain(b)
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

// Build in world space so the boulevard projection cannot shear the bowls.
function addFountain(b){
  const o=world(fountain.d,fountain.l),marble=[.92,.84,.68],water=[.025,.51,.62],spray=[.61,.94,1]
  const point=(a,r,y,w=0)=>new T.Vector3(o.x+r*Math.cos(a)-w*Math.sin(a),o.y+y,o.z+r*Math.sin(a)+w*Math.cos(a))
  function turn(profile,tone,kind=0){
    for(let i=0;i<36;i++){
      const a=i*Math.PI/18,z=(i+1)*Math.PI/18
      for(let j=1;j<profile.length;j++){
        const u=profile[j-1],v=profile[j]
        b.face(point(a,...u),point(a,...v),point(z,...v),point(z,...u),tone,kind)
      }
    }
  }
  turn([[14,.006],[.01,.006]],marble,5)
  turn([[12,.012],[11.6,.012]],[.13,.29,.23])
  turn([[8,0],[8,.18],[7.5,.18],[7.5,.35],[7,.35],[6.83,.96],[7,1],[7,1.21],[6.46,1.21],[6.46,.86]],marble)
  turn([[6.47,1],[1,1]],water,10)
  turn([[1.7,.96],[1.7,1.35],[.74,1.72],[.6,2.53],[2.68,3.24],[2.76,3.47],[.46,3.47],[.32,4.55],[1.37,4.96],[1.4,5.16],[.01,5.16]],marble)
  turn([[.65,2.28],[.72,2.4],[.65,2.52]],gold)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    for(const [r,end,h,lift,y] of [[5.85,2.35,1,2.45,1],[1.32,2.32,5.16,.32,3.47],[2.72,3.85,3.47,.35,1]]){
      // Parabolic jet with a cross section perpendicular to its tangent.
      // The water narrows as it accelerates on its descent.
      const jet=(t,k)=>{
        const dr=end-r,dy=2*(y-h)*t+lift*4*(1-2*t)
        const speed=Math.hypot(dr,dy),width=(h===1?.069:.09)*(1-.31*t)
        const across=width*Math.sin(k),rise=width*Math.cos(k)/speed
        return point(a,r+dr*t-dy*rise,h+(y-h)*t*t+lift*4*t*(1-t)+dr*rise,across)
      }
      const steps=h===1?16:10
      for(let j=0;j<=steps;j++){
        const t=j/steps
        for(let k=0;k<5;k++){
          const idx=b.vertex(jet(t,k*tau/5),11,t,spray)
          if(j){
            const next=k===4?idx-4:idx+1
            b.quad(idx-5,next-5,next,idx)
          }
        }
      }
    }
  }
}

// A shared water plane continues beyond both ends and both beaches.
export function ocean(material){
  const b=new Batch(),p=(x,z)=>new T.Vector3(x,2.78,z)
  b.face(p(-6000,4000),p(6000,4000),p(6000,-28000),p(-6000,-28000),glass,4)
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
