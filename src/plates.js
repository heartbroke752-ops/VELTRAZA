// VELTRAZA photo gallery: original road-car identities replaced with our own fictional lineup.
import {asset} from './asset.js'
export const plates=[
  [2,'Starting Grid','Silverlake Run',.45],
  [8,'VELTRAZA VORTEX R','Pinewood Forest',.40],
  [5,'VELTRAZA APEX GT','Eagle Summit',.52],
  [1,'VELTRAZA VORTEX R','Pinewood Forest',.53],
  [3,'VELTRAZA APEX GT','Eagle Summit',.56],
  [6,'VELTRAZA STRIKE 82','Eagle Summit',.50],
  [7,'VELTRAZA VORTEX R','Pinecrest',.45],
  [4,'VELTRAZA APEX GT','Eagle Summit',.57],
  [9,'VELTRAZA VORTEX R','Eagle Summit',.51]
]
const key='veltraza-gallery-plates'
export function showPlates(loader){
  const frames=loader.querySelectorAll('.plate')
  const note=loader.querySelector('.photoNote')
  if(frames.length!==2||!note)return ()=>{}
  const car=loader.querySelector('#plateName'),place=loader.querySelector('#platePlace')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let front=0,timer,closed=false,index=0
  try{index=Number(localStorage.getItem(key))||0}catch{}
  if(!Number.isInteger(index)||index<0||index>=plates.length)index=0
  const queue=ms=>{if(!closed)timer=setTimeout(advance,ms)}
  function remember(){try{localStorage.setItem(key,String((index+1)%plates.length))}catch{}}
  async function advance(){
    if(closed||loader.hidden||loader.classList.contains('done'))return
    if(document.hidden){queue(980);return}
    const frame=frames[1-front]
    const [id,name,region,crop]=plates[index]
    frame.fetchPriority='low'
    frame.src=asset('./plates/'+id+'.webp')
    frame.style.objectPosition=(100*crop)+'% 50%'
    try{await frame.decode()}catch{index=(index+1)%plates.length;queue(1610);return}
    if(closed)return
    remember();frame.classList.add('visible');frames[front].classList.remove('visible');front=1-front
    if(!reduced)note.animate?.([{opacity:0},{opacity:1}],{duration:540,easing:'ease-out'})
    car.textContent=name;place.textContent=region
    index=(index+1)%plates.length
    queue(reduced?6300:4380)
  }
  if(index===0){remember();index=1;frames[0].addEventListener('error',()=>{clearTimeout(timer);queue(0)},{once:true});queue(frames[0].complete&&!frames[0].naturalWidth?0:3880)}else queue(0)
  return ()=>{closed=true;clearTimeout(timer);setTimeout(()=>{for(const frame of frames)frame.removeAttribute('src')},580)}
}
