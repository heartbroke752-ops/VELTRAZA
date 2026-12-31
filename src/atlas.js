import {roadPoint,heading,LENGTH,sections,clamp} from './route.js'
import {avenues,coast,shore,firstJunction,lastJunction,blockLength,sights} from './city-route.js'
import {clampMark} from './world-map.js'

// Rotate the actual road survey into landscape orientation, without folding it.
const angle=1.16,c=Math.cos(angle),s=Math.sin(angle)
export function project(d,l=0){
  const {x,z}=roadPoint(d,l)
  return [x*c-z*s,x*s+z*c]
}
const spine=Array.from({length:LENGTH/10+1},(_,i)=>project(i*10))
export function nearest(x,y){
  let best=Infinity,at=0
  for(let i=1;i<spine.length;i++){
    const [a,b]=spine[i-1],dx=spine[i][0]-a,dy=spine[i][1]-b
    const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy),0,1)
    const r=(a+t*dx-x)**2+(b+t*dy-y)**2
    if(r<best){best=r;at=(i-1+t)*10}
  }
  return clampMark(Math.round(at))
}
export function atlasMarkup(menu,bookmark,event){
  const button=(id,label)=>'<button data-action="'+id+'">'+label+'</button>'
  const flag=!event&&menu.markAt()!=null
  return '<canvas id="routeMap" aria-label="Milan street map"></canvas>'+
    '<header><b>MILANO</b><span>'+sections[Math.min(5,Math.floor(menu.app.state.d/4000))].name+'</span></header>'+
    '<aside>'+(!event?'<details><summary>Locations</summary><nav>'+button('beach','Lido beach')+button('lookouts','Scenic starts')+sections.map((v,i)=>button('sector-'+i,v.name)).join('')+(bookmark?button('bookmark','Saved drive'):'')+'</nav></details>':'')+button('back','Close ×')+'</aside>'+
    '<section><button id="plus" aria-label="Zoom in">+</button><button id="minus" aria-label="Zoom out">−</button><button id="homeMap" aria-label="Center on car">◎</button></section>'+
    '<footer><span id="mapStatus"></span>'+(flag?button('mapGo','Drive there')+button('mapJump','Jump there')+button('mapClear','Clear'):'')+'</footer>'
}
export function bindAtlas(menu,canvas){
  const state=menu.app.state,event=state.racing||state.competing
  const ctx=canvas.getContext('2d'),root=menu.root
  let w,h,k,x,y
  const view=menu.atlasView??={zoom:1,center:project(clamp(state.d+82,0,LENGTH),state.l)}
  const screen=(d,l)=>{const [a,b]=project(d,l);return [x+a*k,y+b*k]}
  function paint(){
    w=canvas.clientWidth;h=canvas.clientHeight
    const ratio=Math.min(2,devicePixelRatio)
    canvas.width=w*ratio;canvas.height=h*ratio
    k=Math.min(w/448,h/318)*view.zoom
    x=w/2-view.center[0]*k;y=h/2-view.center[1]*k
    ctx.setTransform(ratio,0,0,ratio,0,0)
    const flag=event?null:menu.markAt()
    root.querySelector('#mapStatus').textContent=event?'Event in progress':flag==null?'Drag to pan   ·   Tap to mark the main avenue':menu.mapStatus()
    ctx.beginPath()
    for(let a=x%64;a<w;a+=64){ctx.moveTo(a,0);ctx.lineTo(a,h)}
    for(let b=y%64;b<h;b+=64){ctx.moveTo(0,b);ctx.lineTo(w,b)}
    ctx.strokeStyle='#cbe3ed0b';ctx.stroke()
    ctx.save()
    ctx.translate(x,y);ctx.scale(k,k)
    const mid=nearest(...view.center),range=Math.hypot(w,h)/k+300
    const lo=Math.max(0,Math.floor((mid-range)/20)*20),hi=Math.min(LENGTH,mid+range)
    const path=new Path2D(),main=new Path2D()
    function line(p,a,b,l){
      p.moveTo(...project(a,l))
      for(let d=a+10;d<b;d+=10)p.lineTo(...project(d,l))
      p.lineTo(...project(b,l))
    }
    for(const l of avenues)line(l?path:main,lo,hi,l)
    for(let j=firstJunction;j<=lastJunction;j+=blockLength){
      if(j<lo||j>hi)continue
      path.moveTo(...project(j,-coast));path.lineTo(...project(j,coast))
    }
    // Draw the beaches and open sea beneath the road network.
    for(const side of [-1,1]){
      for(const [edge,outer,color] of [[shore,shore+range*1.5,'#123b51'],[582,shore,'#a5926a'],[coast+7,582,'#566764']]){
        ctx.beginPath()
        for(let d=lo;d<hi;d+=20)ctx.lineTo(...project(d,side*edge))
        ctx.lineTo(...project(hi,side*edge))
        for(let d=hi;d>lo;d-=20)ctx.lineTo(...project(d,side*outer))
        ctx.lineTo(...project(lo,side*outer));ctx.closePath();ctx.fillStyle=color;ctx.fill()
      }
    }
    // Stylised building footprints follow each block's tangent.
    if(k>.32)for(let d=lo;d<hi;d+=20){
      if(Math.abs(d+10-firstJunction)%blockLength<=10||Math.abs(d+10-firstJunction)%blockLength>=blockLength-10)continue
      ctx.save();ctx.translate(...project(d+10));ctx.rotate(angle+heading(d+10))
      for(const side of [-1,1])for(let i=0;i<7;i++){
        if(i===4)continue
        const v=(d/10+i*7+side*3+8)%11
        ctx.fillStyle=i===2?'#263e39':v<4?'#3e494e':'#343e44'
        ctx.fillRect(side*(12+i*19),-8,side*(13+v%5),16)
      }
      for(const side of [-1,1])for(const l of [216,276,378,436,538]){
        ctx.fillStyle='#404d50';ctx.fillRect(side*l,-8,side*16,16)
      }
      ctx.restore()
    }
    function stroke(p,color,width){
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(p)
    }
    ctx.lineJoin=ctx.lineCap='round'
    const unit=Math.max(1,1/k)
    stroke(path,'#101619',11*unit);stroke(main,'#101619',14*unit)
    stroke(path,'#98a4aa',7*unit);stroke(main,'#e6ecea',10*unit)
    if(k>.6)stroke(main,'#84949a',.85)
    if(flag!=null){
      const route=new Path2D()
      line(route,Math.min(flag,state.d),Math.max(flag,state.d),0)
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
    for(const side of [-1,1]){
      const [u,v]=screen(mid,side*604)
      label(u,v,'L I D O   B E A C H','#fff8da')
    }
    for(const [d,name] of sights){
      const [a,b]=screen(d,-38)
      dot(a,b,9,'#161c22');dot(a,b,5,'#ffcd32')
      label(a,b-16,name,'#fff4ce')
    }
    if(flag!=null){
      const [a,b]=screen(flag,0)
      dot(a,b,10,'#171320');dot(a,b,7,'#c18aff')
      label(a,b-16,'WAYPOINT','#e3caff')
    }
    const [a,b]=screen(state.d,state.l)
    dot(a,b,24,'#39e6d42e');dot(a,b,14,'#091719')
    ctx.save();ctx.translate(a,b);ctx.rotate(angle+heading(state.d)+state.yaw)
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
    const old=view.zoom
    view.zoom=clamp(old*f,.12,3.4)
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
    moved=true;pointers.set(e.pointerId,[e.clientX,e.clientY])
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
      const d=nearest((e.clientX-x)/k,(e.clientY-y)/k)
      const [a,b]=screen(d,0)
      if(Math.hypot(a-e.clientX,b-e.clientY)>k*(shore+15)+12)return
      menu.mark=d
      menu.placed()
    }
  }
  root.querySelector('#plus').onclick=()=>zoom(1.4)
  root.querySelector('#minus').onclick=()=>zoom(1/1.4)
  root.querySelector('#homeMap').onclick=()=>{view.center=project(state.d,state.l);view.zoom=1;paint()}
  const observer=new ResizeObserver(paint)
  observer.observe(canvas)
  paint()
  return {paint,zoom,dispose:()=>observer.disconnect()}
}
