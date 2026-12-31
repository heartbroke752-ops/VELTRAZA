import {surveyAt,islets,rim,piers} from './lagoon.js'
import {roadPoint,heading,LENGTH,sections,clamp} from './route.js'
import {diagonals,diagonalAt,alleyDistance,through,circleAt,cutStreet,parkLink,headland,islands,spacing,islandAt,avenueAt,bridge,sightIslands,highlights,sightOffsets,channel,waterways,bankAt,avenues,coast,shore,firstJunction,lastJunction,blockLength,sights} from './city-route.js'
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
    '<div class="monuments"><strong>LANDMARKS</strong>'+highlights.map((id,n)=>'<button data-action="site-'+id+'" '+(event?'disabled':'')+'><i>0'+(n+1)+'</i>'+sights[id][1]+'</button>').join('')+'</div>'+
    '<section><button id="overview" aria-label="Entire city">▦</button><button id="plus" aria-label="Zoom in">+</button><button id="minus" aria-label="Zoom out">−</button><button id="homeMap" aria-label="Center on car">◎</button></section>'+
    '<footer><span id="mapStatus"></span>'+(flag?button('mapGo','Drive there')+button('mapJump','Jump there')+button('mapClear','Clear'):'')+'</footer>'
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
    const base=Math.min(w/448,h/318)
    if(view.overview){
      const left=w<520?0:w<701?130:198
      view.zoom=Math.min((w-left-35)/11600,(h-108)/7600)/base
      view.center=[390,-3150]
      view.center[0]-=left/(base*view.zoom*2)
      if(w<520)view.center[1]+=24/(base*view.zoom)
    }
    k=base*view.zoom
    x=w/2-view.center[0]*k;y=h/2-view.center[1]*k
    ctx.setTransform(ratio,0,0,ratio,0,0)
    const flag=event?null:menu.markAt()
    root.querySelector('#mapStatus').textContent=event?'Event in progress':flag==null?'Drag to pan   ·   Tap a street to set a waypoint':menu.mapStatus()
    ctx.beginPath()
    for(let a=x%64;a<w;a+=64){ctx.moveTo(a,0);ctx.lineTo(a,h)}
    for(let b=y%64;b<h;b+=64){ctx.moveTo(0,b);ctx.lineTo(w,b)}
    ctx.strokeStyle='#cbe3ed0b';ctx.stroke()
    ctx.save()
    ctx.translate(x,y);ctx.scale(k,k)
    ctx.fillStyle='#6f7cb0'
    ctx.fillRect(-20000,-20000,40000,40000)
    ctx.save()
    ctx.rotate(angle)
    for(const island of islets){
      ctx.beginPath()
      for(let i=0;i<32;i++)ctx.lineTo(...rim(island,i))
      ctx.closePath();ctx.fillStyle='#9bbd68';ctx.fill()
      ctx.strokeStyle='#d5bf80';ctx.lineWidth=10;ctx.stroke()
    }
    ctx.fillStyle='#a6977b'
    for(const [x,z,w,h] of piers)ctx.fillRect(x-w/2,z-h/2,w,h)
    ctx.restore()
    const mid=nearest(...view.center),range=Math.hypot(w,h)*1.8/k+620

    const step=k<.3?48:10
    const minor=new Path2D(),path=new Path2D(),main=new Path2D(),spans=new Path2D()
    function line(p,a,b,l){
      p.moveTo(...project(a,l))
      for(let d=a+step;d<b;d+=step)p.lineTo(...project(d,l))
      p.lineTo(...project(b,l))
    }
    function transverse(p,d,l,r){
      p.moveTo(...project(d,l))
      const delta=Math.sign(r-l)*(k<.25?34:5)
      for(let v=l+delta;(v-r)*delta<0;v+=delta)p.lineTo(...project(d,v))
      p.lineTo(...project(d,r))
    }
    for(const {x:origin,from,to} of islands){
    for(let d=from;d<to;d+=80)if(parkLink(d,origin)){
      ctx.beginPath()
      for(let l=shore;l<=spacing-shore;l+=5)ctx.lineTo(...project(d,origin+l))
      for(let l=spacing-shore;l>=shore;l-=5)ctx.lineTo(...project(d+80,origin+l))
      ctx.fillStyle='#8fae62';ctx.fill()
    }
    const lo=Math.max(from,Math.floor((mid-range)/20)*20),hi=Math.min(to,mid+range)
    if(hi<=lo)continue
    for(const dir of [-1,1]){
      const end=dir<0?from:to
      ctx.beginPath()
      for(let l=-shore;l<=shore;l+=25)ctx.lineTo(...project(end+dir*headland(l,origin,dir),origin+l))
      for(let l=shore;l>=-shore;l-=25)ctx.lineTo(...project(end,origin+l))
      ctx.closePath()
      ctx.fillStyle='#8fae62';ctx.fill()
      ctx.strokeStyle='#c8ad78';ctx.lineWidth=14;ctx.stroke()
    }
    for(const l of avenues)line(l?path:main,lo,hi,l+origin)
    for(let j=firstJunction;j<=lastJunction;j+=blockLength){
      if(j<lo||j>hi)continue
      for(let i=1;i<avenues.length;i++){
        const l=origin+avenues[i-1]
        if(!cutStreet(j,l))transverse(path,j,l,origin+avenues[i])
      }
      if(bridge(j,origin))transverse(spans,j,origin+coast,origin+spacing-coast)
    }
    // Draw the beaches and open sea beneath the road network.
    for(const side of [-1,1]){
      for(const [edge,outer,color] of [[0,coast+7,k<.32?'#d58a74':'#263638'],[582,shore,'#a5926a'],[coast+7,582,'#566764']]){
        ctx.beginPath()
        for(let d=lo;d<hi;d+=20)ctx.lineTo(...project(d,origin+side*edge))
        for(let l=edge;l<outer;l+=20)ctx.lineTo(...project(hi,origin+side*l))
        for(let d=hi;d>lo;d-=20)ctx.lineTo(...project(d,origin+side*outer))
        for(let l=outer;l>=edge;l-=20)ctx.lineTo(...project(lo,origin+side*l))
        ctx.closePath();ctx.fillStyle=color;ctx.fill()
      }
    }
    ctx.lineWidth=28;ctx.strokeStyle='#7484bb'
    for(const l of waterways){
      ctx.beginPath()
      for(let d=lo;d<=hi;d+=10)ctx.lineTo(...project(d,origin+bankAt(d,l,origin)))
      ctx.stroke()
    }
    ctx.fillStyle='#6f7cb0'
    for(let d=Math.floor(lo/80)*80;d<hi;d+=80)if(channel(d,origin)){
      ctx.beginPath()
      for(let l=-shore;l<=shore;l+=25)ctx.lineTo(...project(d,origin+l))
      for(let l=shore;l>=-shore;l-=25)ctx.lineTo(...project(d+80,origin+l))
      ctx.fill()
    }
    // Project every corner to follow the curved blocks even at street zoom.
    const district=origin/spacing+2
    const roof=['#e08a70','#d57966','#e59a78','#cf8272','#dd9078'][district]
    function parcel(d,l,r,depth,color){
      if(Math.abs(l)>175&&alleyDistance(d,origin+(l+r)/2)<depth+6)return
      ctx.beginPath()
      for(const [u,v] of [[-depth,l],[-depth,r],[depth,r],[depth,l]])
        ctx.lineTo(...project(d+u,origin+v))
      ctx.fillStyle=color;ctx.fill()
    }
    for(let d=lo;d+10<hi;d+=20){
      if(channel(d+10,origin)||Math.abs(d+10-firstJunction)%blockLength<=10||Math.abs(d+10-firstJunction)%blockLength>=blockLength-10)continue
      for(const side of [-1,1]){
        if(k<.3){
          if(d%80!==0)continue
          for(const l of [38,125,224,287,379,444,535]){
            const shade=((d/80+district+l)*7)%13
            parcel(d+30,side*(l-21),side*(l+19),29,shade<2?'#59765a':shade<6?roof:'#825444')
          }
        }else{
          for(const l of [14,42,65,109,210,265,382,423,540])
            parcel(d+10,side*l,side*(l+17),8,roof)
        }
      }
    }
    }
    function stroke(p,color,width){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(p)
    }
    ctx.lineJoin=ctx.lineCap='round'
    const unit=Math.max(1,Math.min(1.9,1/k))
    for(const e of diagonals){
      minor.moveTo(...project(e.j,e.l))
      for(let d=e.j+8;d<=e.j+160;d+=8)minor.lineTo(...project(d,diagonalAt(d,e)))
    }
    stroke(minor,'#2e2520',12*unit)
    stroke(minor,'#ecce9f',7*unit)
    stroke(spans,'#d9d2c4',5*unit)
    stroke(path,'#101619',11*unit);stroke(main,'#101619',14*unit)
    stroke(path,'#98a4aa',7*unit);stroke(main,'#e6ecea',10*unit)
    if(k>.6)stroke(main,'#84949a',.85)
    for(const e of diagonals)for(const [j,l] of [[e.j,e.l],[e.j+160,e.r]]){
      if(!circleAt(j,l))continue
      ctx.beginPath();ctx.arc(...project(j,l),Math.max(7,1.4/k),0,Math.PI*2)
      ctx.fillStyle='#446044';ctx.fill();ctx.lineWidth=Math.max(3,1/k);ctx.strokeStyle='#efd294';ctx.stroke()
    }
    if(flag!=null){
      const route=new Path2D()
      let lane=avenueAt(state.l),at=state.d
      const target=menu.markLane||0
      const move=d=>{
        line(route,Math.min(at,d),Math.max(at,d),lane)
        at=d
      }
      function cross(next,link){
        let pick,cost=Infinity
        for(let j=firstJunction;j<=lastJunction;j+=blockLength){
          const {from,to}=islandAt(lane)
          if(!through(j,islandAt(lane).x)||!through(j,islandAt(next).x))continue
          if(j<from||j>=to||link&&!bridge(j,Math.min(islandAt(lane).x,islandAt(next).x)))continue
          const score=Math.abs(j-at)*1.1+Math.abs(j-flag)
          if(score<cost){pick=j;cost=score}
        }
        move(pick);transverse(route,pick,lane,next);lane=next
      }
      while(islandAt(lane)!==islandAt(target))cross(islandAt(lane).x+Math.sign(target-lane)*spacing,true)
      if(lane!==target)cross(target,false)
      move(flag)
      stroke(route,'#7438cf',7*unit);stroke(route,'#c18aff',4*unit)
    }
    ctx.restore()
    function dot(a,b,r,color){
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(a,b,r,0,Math.PI*2);ctx.fill()
    }
    function label(a,b,name,color){
      ctx.font='bold 12px Arial';ctx.textAlign='center'
      ctx.lineWidth=4;ctx.strokeStyle='#10171d';ctx.strokeText(name,a,b)
      ctx.fillStyle=color;ctx.fillText(name,a,b)
    }
    if(k>.24)for(const side of [-1,1]){
      const [u,v]=screen(mid,islandAt(state.l).x+side*604)
      label(u,v,'L I D O   B E A C H','#fff8da')
    }
    pins.length=0
    for(const [id,[d,name]] of sights.entries()){
      if(k<.22&&!highlights.includes(id))continue
      const [a,b]=screen(d+105,sightIslands[id]+sightOffsets[id])
      if(a<0||a>w||b<0||b>h)continue
      pins.push({a,b,id,width:name.length*3.25})
      dot(a,b,9,'#161c22');dot(a,b,5,'#ffcd32')
      label(a,b-16,w<700&&k<.055?'0'+(highlights.indexOf(id)+1):name,'#fff4ce')
    }
    if(flag!=null){
      const [a,b]=screen(flag,menu.markLane||0)
      dot(a,b,10,'#171320');dot(a,b,7,'#c18aff')
      label(a,b-16,'WAYPOINT','#e3caff')
    }
    const [a,b]=screen(state.d,state.l)
    dot(a,b,24,'#39e6d42e');dot(a,b,14,'#091719')
    ctx.save();ctx.translate(a,b);ctx.rotate(angle+heading(state.d,state.l)+state.yaw)
    ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(9,9);ctx.lineTo(0,5);ctx.lineTo(-9,9);ctx.closePath()
    ctx.fillStyle='#58f7df';ctx.fill();ctx.restore()
    label(a,b+33,'YOU','#64ffe8')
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
      const pin=pins.find(({a,b,width})=>Math.hypot(e.clientX-a,e.clientY-b)<15||Math.abs(e.clientX-a)<width&&Math.abs(e.clientY-b+20)<10)
      if(pin){menu.act('site-'+pin.id);return}
      const {d,l}=unproject((e.clientX-x)/k,(e.clientY-y)/k)
      const island=islandAt(l)
      if(Math.abs(l-island.x)>shore||d<island.from||d>=island.to)return
      menu.markLane=avenueAt(l)
      menu.mark=clamp(d,island.from+6,island.to-8)
      menu.placed()
    }
  }
  root.querySelector('#plus').onclick=()=>zoom(1.4)
  root.querySelector('#minus').onclick=()=>zoom(1/1.4)
  root.querySelector('#overview').onclick=()=>{view.overview=true;paint()}
  root.querySelector('#homeMap').onclick=()=>{view.overview=false;view.center=project(state.d,state.l);view.zoom=1;paint()}
  const observer=new ResizeObserver(paint)
  observer.observe(canvas)
  paint()
  return {paint,zoom,dispose:()=>observer.disconnect()}
}
