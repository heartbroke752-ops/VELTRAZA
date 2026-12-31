import {paintCity} from './atlas-art.js'
import {contourStation,surveyAt,piers} from './lagoon.js'
import {roadPoint,heading,LENGTH,sections,clamp} from './route.js'
import {fountain,parkLink,headland,islands,spacing,islandAt,sightIslands,highlights,sightOffsets,shore,sights} from './city-route.js'
import {roads,nodes,lots,quarter,itinerary,nearestStreet,traceStreet,traceLeg} from './quarters.js'
import {clampMark} from './world-map.js'

// Rotate the actual road survey into landscape orientation, without folding it.
const angle=-.07,c=Math.cos(angle),s=Math.sin(angle)
export function project(d,l=0){
  const {x,z}=roadPoint(d,l)
  return [x*c-z*s,x*s+z*c]
}
export function unproject(x,y){
  return surveyAt(x*c+y*s,y*c-x*s)
}
export function nearest(x,y){
  return clampMark(Math.round(unproject(x,y).d))
}
export function atlasMarkup(menu,bookmark,event){
  const button=(id,label)=>'<button data-action="'+id+'">'+label+'</button>'
  const flag=!event&&menu.markAt()!=null
  return '<canvas id="routeMap" aria-label="Milan street map"></canvas>'+
    '<header><b>LAGUNA</b><span>'+islandAt(menu.app.state.l).name+'</span></header>'+
    '<aside>'+(!event?'<details><summary>Locations</summary><nav>'+button('beach','Lido beach')+button('lookouts','Scenic starts')+sections.map((v,i)=>button('sector-'+i,v.name)).join('')+(bookmark?button('bookmark','Saved drive'):'')+'</nav></details>':'')+button('back','Close ×')+'</aside>'+
    '<div class="monuments"><strong>LANDMARKS</strong>'+highlights.map((id,n)=>'<button data-action="site-'+id+'" '+(event?'disabled':'')+'><i>0'+(n+1)+'</i>'+sights[id][1]+'</button>').join('')+(!event?'<button id="fountain"><i>◉</i>Fontana Centrale</button><button id="ridge"><i>△</i>Monte Verde</button>':'')+'</div>'+
    '<section><button id="overview" aria-label="Entire city">▦</button><button id="plus" aria-label="Zoom in">+</button><button id="minus" aria-label="Zoom out">−</button><button id="homeMap" aria-label="Center on car">◎</button></section>'+
    '<footer><span id="mapStatus"></span>'+(flag?button('mapGo','Drive there')+button('mapJump','Jump there')+button('mapClear','Clear'):'')+'</footer>'
}
// A repeatable multiscale relief tile keeps zooming and panning registered
// to the survey. No satellite downloads or position-dependent requests.
let relief
function terrain(ctx){
  if(!relief){
    relief=document.createElement('canvas')
    relief.width=relief.height=512
    const c=relief.getContext('2d'),image=c.createImageData(512,512)
    const field=new Float32Array(512*512)
    let seed=8021
    for(let n=4;n<=512;n*=2){
      const noise=Float32Array.from({length:n*n},()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5)
      const at=(x,y)=>noise[(x%n)+n*(y%n)]
      for(let i=0;i<field.length;i++){
        const x=i%512*n/512,y=(i>>9)*n/512,a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b
        field[i]+=((at(a,b)*(1-u)+at(a+1,b)*u)*(1-v)+(at(a,b+1)*(1-u)+at(a+1,b+1)*u)*v)*Math.pow(n,-.19)
      }
    }
    for(let i=0;i<field.length;i++){
      const h=field[i],light=58*(h-field[(i+513)%field.length]),rock=Math.max(0,h-.32)*108
      image.data.set([39+34*h+rock+light,69+42*h+rock*.57+light,49+12*h+rock+light,255],i*4)
    }
    c.putImageData(image,0,0)
  }
  const pattern=ctx.createPattern(relief,'repeat')
  pattern.setTransform(new DOMMatrix().scale(3.6))
  return pattern
}
export function bindAtlas(menu,canvas){
  const state=menu.app.state,event=state.racing||state.competing
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),root=menu.root
  let w,h,k,x,y
  const pins=[]
  const view=menu.atlasView??={zoom:.032,overview:true,center:project(LENGTH/2,0)}
  const screen=(d,l)=>{const [a,b]=project(d,l);return [x+a*k,y+b*k]}
  function paint(){
    w=canvas.clientWidth;h=canvas.clientHeight
    const ratio=Math.min(2,devicePixelRatio)
    canvas.width=w*ratio;canvas.height=h*ratio
    const land=terrain(ctx)
    const base=Math.min(w/448,h/318)
    if(view.overview){
      const left=w<520?0:w<701?130:198
      view.zoom=Math.min((w-left-70)/9800,(h-150)/6450)/base
      view.center=[-685,-2720]
      view.center[0]-=left/(base*view.zoom*2)
      if(w<520)view.center[1]+=24/(base*view.zoom)
    }
    k=base*view.zoom
    x=w/2-view.center[0]*k;y=h/2-view.center[1]*k
    ctx.setTransform(ratio,0,0,ratio,0,0)
    const flag=event?null:menu.markAt()
    root.querySelector('#mapStatus').textContent=event?'Event in progress':flag==null?'Drag to pan   ·   Tap a street to set a waypoint':menu.mapStatus()
    const sea=ctx.createRadialGradient(w*.5,h*.48,0,w*.5,h*.48,Math.max(w,h)*.69)
    sea.addColorStop(0,'#073953');sea.addColorStop(.74,'#031e39');sea.addColorStop(1,'#01152d')
    ctx.fillStyle=sea;ctx.fillRect(0,0,w,h)
    ctx.save()
    ctx.translate(x,y);ctx.scale(k,k)
    ctx.lineJoin='round'
    ctx.save()
    ctx.rotate(angle)
    ctx.fillStyle='#a6977b'
    for(const [x,z,w,h] of piers)ctx.fillRect(x-w/2,z-h/2,w,h)
    ctx.restore()
    function stroke(p,color,width){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(p)
    }
    ctx.lineJoin=ctx.lineCap='round'
    const unit=Math.max(1,Math.min(2.1,1/k))
    if(k<.3)paintCity(ctx,land)
    else{
    const mid=nearest(...view.center),range=Math.hypot(w,h)*1.8/k+620

    for(const {x:origin,from,to} of islands){
    const lo=Math.max(from,Math.floor((mid-range)/20)*20),hi=Math.min(to,mid+range)
    if(hi<=lo)continue
    for(const dir of [-1,1]){
      const end=dir<0?from:to
      ctx.beginPath()
      for(let l=-shore;l<=shore;l+=25)ctx.lineTo(...project(end+dir*headland(l,origin,dir),origin+l))
      for(let l=shore;l>=-shore;l-=25)ctx.lineTo(...project(end,origin+l))
      ctx.closePath()
      ctx.fillStyle=land;ctx.fill()
      ctx.strokeStyle='#ecd5a3';ctx.lineWidth=13;ctx.stroke()
    }
    for(const [extent,color] of [[shore,'#dcc797'],[609,land]]){
      ctx.beginPath()
      for(let d=lo;d<hi;d+=16)ctx.lineTo(...project(d,origin-extent))
      for(let l=-extent;l<extent;l+=16)ctx.lineTo(...project(hi,origin+l))
      for(let d=hi;d>lo;d-=16)ctx.lineTo(...project(d,origin+extent))
      for(let l=extent;l>=-extent;l-=16)ctx.lineTo(...project(lo,origin+l))
      ctx.closePath()
      if(extent===shore){
        for(const [r,tint] of [[220,'#007b9d20'],[112,'#00a3bc36'],[58,'#16d6d873'],[21,'#adf8efbc']]){
          ctx.lineWidth=r;ctx.strokeStyle=tint;ctx.stroke()
        }
      }
      ctx.fillStyle=color;ctx.fill()
    }
    }
    // Connected promenades cover the inner bank highlights.
    for(const {x:origin,from,to} of islands)
    for(let d=from;d<to;d+=80)if(parkLink(d,origin)){
      ctx.beginPath()
      for(let l=shore-25;l<=spacing-shore+25;l+=5)ctx.lineTo(...project(d,origin+l))
      for(let l=spacing-shore+25;l>=shore-25;l-=5)ctx.lineTo(...project(d+80,origin+l))
      ctx.fillStyle=land;ctx.fill()
    }
    // Contours follow the two sides of the raised cosine ridge.
    for(let level=2;level<88;level+=7){
      ctx.beginPath()
      for(const side of [-1,1])for(let i=0;i<=100;i++){
        const span=1740*Math.acos(Math.sqrt(level/88))/Math.PI
        const d=4570+side*span*(2*i/100-1)
        const ridge=-2800
        const maxHeight=88*Math.sin(Math.PI*(d-3700)/1740)**2
        const r=Math.acos(clamp(2*level/maxHeight-1,-1,1))/Math.PI
        const l=ridge+(side<0?-3425-ridge:-2230-ridge)*r
        let station=d
        for(let step=0;step<5;step++)station+=d-contourStation(station,l)
        ctx.lineTo(...project(station,l))
      }
      ctx.closePath();ctx.fillStyle=level===2?'#1b411e22':'#89b77c05';ctx.fill()
      ctx.strokeStyle='#a2d9a02c';ctx.lineWidth=Math.max(1,.72/k);ctx.stroke()
    }
    if(k>.16){
      ctx.fillStyle='#66986e'
      for(const {x,from,to} of islands)for(let j=from;j<to;j+=80){
        if(Math.abs(j-mid)>range)continue
        for(const p of quarter(j,x).trees){
          ctx.beginPath();ctx.arc(...project(p.d,p.l),3.1*p.k,0,2*Math.PI);ctx.fill()
        }
      }
    }
    const palette=['#997762','#ad9d88','#737270','#c6aa8c','#837264','#70665f']
    const tiles=palette.map(()=>new Path2D())
    for(const p of lots){
      if(p.style<.09||Math.abs(p.d-mid)>range)continue
      const [u,v]=project(p.d,p.l)
      if(Math.abs(x+k*u-w/2)>w/2+65||Math.abs(y+k*v-h/2)>h/2+65)continue
      const tile=tiles[p.n%tiles.length]
      if(k<.13){
        const r=Math.min(17,p.width*.74)
        tile.rect(u-r,v-r,2*r,2*r)
      }else{
        const a=Math.cos(p.angle),b=Math.sin(p.angle)
        for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const q=project(p.d+(a*i*p.width-b*j*p.depth)/2,p.l+(b*i*p.width+a*j*p.depth)/2)
          if(i===-1&&j===-1)tile.moveTo(...q)
          else tile.lineTo(...q)
        }
        tile.closePath()
      }
    }
    tiles.forEach((tile,i)=>{ctx.fillStyle=palette[i];ctx.fill(tile)})
    const paths=[new Path2D(),new Path2D(),new Path2D()]
    function trace(path,a,b){
      path.moveTo(...project(a.d,a.l))
      traceStreet(a,b,k<.2?16:4,(d,l)=>path.lineTo(...project(d,l)))
    }
    for(const e of roads)if(Math.abs(e.a.d-mid)<range+500)
      trace(paths[e.kind==='street'?e.w<4?0:1:2],e.a,e.b)
    paths.forEach((p,i)=>stroke(p,'#192429',(10+i*4)*unit))
    paths.forEach((p,i)=>stroke(p,['#beaF99','#e3d9c6','#fff1cf'][i],(6+i*4)*unit))
    for(const n of nodes)if(n.circle){
      ctx.beginPath();ctx.arc(...project(n.d,n.l),Math.max(7,1/k),0,Math.PI*2)
      ctx.fillStyle='#496541';ctx.fill();ctx.lineWidth=Math.max(3,.7/k);ctx.strokeStyle='#efd294';ctx.stroke()
    }
    }
    if(flag!=null){
      const route=new Path2D(),points=itinerary(state,{d:flag,l:menu.markLane||0})
      route.moveTo(...project(points[0].d,points[0].l))
      for(let i=1;i<points.length;i++)traceLeg(points[i-1],points[i],points[i+1],4,(d,l)=>route.lineTo(...project(d,l)))
      stroke(route,'#092f38',Math.max(7*unit,6/k));stroke(route,'#52f8ce',Math.max(4*unit,3.4/k))
    }
    ctx.restore()
    function dot(a,b,r,color){
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);ctx.fill()
    }
    function label(a,b,name,color){
      ctx.font=w>900?'bold 15px Arial':'bold 12px Arial';ctx.textAlign='center'
      ctx.lineWidth=5;ctx.strokeStyle='#081016';ctx.strokeText(name,a,b)
      ctx.fillStyle=color;ctx.fillText(name,a,b)
    }
    if(k>.24)for(const side of [-1,1]){
      const [u,v]=screen(mid,islandAt(state.l).x+side*604)
      label(u,v,'L I D O   B E A C H','#fff8da')
    }
    pins.length=0
    if(!event){
      const [u,v]=screen(fountain.d,fountain.l)
      pins.push({a:u,b:v,id:-2,width:55})
      dot(u,v,9,'#102334');dot(u,v,6,'#58dcff');dot(u,v,3,'#fff')
      label(u,v+23,'Fontana Centrale','#92eaff')
      const [a,b]=screen(4280,-2800)
      pins.push({a,b,id:-1,width:48})
      dot(a,b,9,'#102b23')
      ctx.fillStyle='#a0e896';ctx.beginPath()
      ctx.moveTo(a,b-6);ctx.lineTo(a+6,b+4);ctx.lineTo(a-6,b+4);ctx.fill()
      label(a,b+23,'Monte Verde','#b5eaa5')
    }
    for(const [id,[d,name]] of sights.entries()){
      if(k<.22&&!highlights.includes(id))continue
      const [a,b]=screen(d+105,sightIslands[id]+sightOffsets[id])
      if(a<0||a>w||b<0||b>h)continue
      pins.push({a,b,id,width:name.length*3.25})
      dot(a,b,9,'#161c22');dot(a,b,5,'#ffcd32')
      label(a,b-19,w<700&&k<.055?'0'+(highlights.indexOf(id)+1):name,'#fff4ce')
    }
    if(flag!=null){
      const [a,b]=screen(flag,menu.markLane||0)
      dot(a,b,10,'#171320');dot(a,b,7,'#52f8ce')
      if(flag!==4280||menu.markLane!==-2800)label(a,b-16,'WAYPOINT','#9dffeb')
    }
    const [a,b]=screen(state.d,state.l)
    dot(a,b,24,'#39e6d42e');dot(a,b,14,'#091719')
    ctx.save();ctx.translate(a,b);ctx.rotate(angle+heading(state.d,state.l)+state.yaw)
    ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(9,9);ctx.lineTo(0,5);ctx.lineTo(-9,9);ctx.closePath()
    ctx.fillStyle='#58f7df';ctx.fill();ctx.restore()
    label(a,Math.min(b+33,h-55),'YOU','#64ffe8')
    const bottom=w<611&&flag!=null?112:84
    ctx.save();ctx.translate(43,bottom===112?h-168:h-141);ctx.rotate(angle)
    ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(-6,8);ctx.lineTo(0,4);ctx.lineTo(6,8);ctx.fill()
    ctx.restore()
    label(65,h-bottom-62,'N','#fff')
    const meters=[10,20,50,100,200,500,1000].find(v=>v*k>=46)||1000
    ctx.fillStyle='#fff';ctx.fillRect(23,h-bottom,meters*k,2)
    label(23+meters*k/2,h-bottom-7,meters+' m','#fff')
  }
  const pointers=new Map()
  let moved=false,last
  function zoom(f,a=w/2,b=h/2){
    view.overview=false
    const old=view.zoom
    view.zoom=clamp(old*f,.011,3.4)
    view.center[0]+=(a-w/2)/k*(1-old/view.zoom)
    view.center[1]+=(b-h/2)/k*(1-old/view.zoom)
    paint()
  }
  canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0014),e.clientX,e.clientY)}
  canvas.onpointerdown=e=>{
    root.querySelector('details')?.removeAttribute('open')
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,[e.clientX,e.clientY])
    moved=pointers.size>1;last=null
  }
  canvas.onpointermove=e=>{
    const p=pointers.get(e.pointerId)
    if(!p)return
    const dx=e.clientX-p[0],dy=e.clientY-p[1]
    if(!moved&&Math.hypot(dx,dy)<5)return
    view.overview=false;moved=true;pointers.set(e.pointerId,[e.clientX,e.clientY])
    if(pointers.size===2){
      const [[a,b],[u,v]]=pointers.values(),dist=Math.hypot(a-u,b-v)
      if(last)zoom(dist/last,(a+u)/2,(b+v)/2)
      last=dist
    }else{
      view.center[0]-=dx/k;view.center[1]-=dy/k;paint()
    }
  }
  canvas.onpointercancel=e=>pointers.delete(e.pointerId)
  canvas.onpointerup=e=>{
    pointers.delete(e.pointerId)
    if(!moved&&!event){
      const pin=pins.find(({a,b,width,id})=>Math.hypot(e.clientX-a,e.clientY-b)<15||Math.abs(e.clientX-a)<width&&Math.abs(e.clientY-b+(id<0?-23:19))<10)
      if(pin){if(pin.id===-2)piazza();else if(pin.id===-1)ridge();else menu.act('site-'+pin.id);return}
      const {d,l}=unproject((e.clientX-x)/k,(e.clientY-y)/k)
      const island=islandAt(l)
      if(Math.abs(l-island.x)>shore||d<island.from||d>=island.to)return
      const snap=nearestStreet(d,l)
      menu.markLane=snap.l
      menu.mark=snap.d
      menu.placed()
    }
  }
  function piazza(){
    menu.mark=fountain.arrival;menu.markLane=0;menu.placed()
  }
  const plaza=root.querySelector('#fountain')
  if(plaza)plaza.onclick=piazza
  function ridge(){
    menu.mark=4280;menu.markLane=-2800;menu.placed()
  }
  const summit=root.querySelector('#ridge')
  if(summit)summit.onclick=ridge
  root.querySelector('#plus').onclick=()=>zoom(1.4)
  root.querySelector('#minus').onclick=()=>zoom(1/1.4)
  root.querySelector('#overview').onclick=()=>{view.overview=true;paint()}
  root.querySelector('#homeMap').onclick=()=>{view.overview=false;view.center=project(state.d,state.l);view.zoom=1;paint()}
  const observer=new ResizeObserver(paint)
  observer.observe(canvas)
  paint()
  return {paint,zoom,dispose:()=>observer.disconnect()}
}
