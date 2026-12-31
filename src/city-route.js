// A separate route is selected before the shared physics tables are built.
const route=new URLSearchParams(globalThis.location?.search).get('map')
export const milan=route==='milan'||(route===null&&globalThis.location?.pathname==='/')
export const mapSuffix=milan?'-laguna-v1':''
export const districts=['Duomo','Castello Sforzesco','Arco della Pace','Porta Nuova','CityLife','Navigli']
export const sights=[
  [0,'Milan Cathedral','Marble pinnacles and the golden Madonnina rise over the piazza.'],
  [640,'Galleria Vittorio Emanuele II','Look right for the vaulted entrance and glass dome.'],
  [960,'Castello Sforzesco','The red brick curtain wall meets the clock tower.'],
  [1920,'Arco della Pace','Drive towards the three arches beside Parco Sempione.'],
  [2880,'Bosco Verticale','Look up at the planted terraces in Porta Nuova.'],
  [3840,'CityLife','Three towers frame the western skyline.'],
  [4480,'San Siro','Red roof beams sit above the stadium’s spiral towers.'],
  [4960,'Naviglio Grande','Follow the canal and its arched footbridges.'],
  [1440,'Colosseum','The oval amphitheatre stands on the right, beyond the crossing.'],
  [2560,'Pantheon','Look left for the columned portico and the dome with an open oculus.'],
  [3520,'Leaning Tower of Pisa','Follow the avenue to the tilted marble bell tower on the right.'],
  [4160,'Cathedral of Santa Maria del Fiore','Look left for the terracotta dome and the striped bell tower.']
]

export const cityLength=5760,spacing=1400
// The five districts share a common street survey but have staggered shorelines.
export const islands=[
  {x:-2800,from:1920,to:4000,name:'San Luca'},
  {x:-1400,from:640,to:5760,name:'Trastevere'},
  {x:0,from:0,to:cityLength,name:'Milano'},
  {x:1400,from:0,to:5120,name:'Aventino'},
  {x:2800,from:1760,to:4480,name:'Firenze'}
]
export const islandAt=l=>islands[Math.max(0,Math.min(4,Math.round(l/spacing)+2))]
export const sightIslands=[0,0,0,0,0,0,0,0,1400,-1400,-2800,2800]
export const sightOffsets=[-36,31,-43,30,-37,42,48,44,44,-39,30,-42]
export const highlights=[0,8,9,10,11]
// Shared by the 3D waterfront, collision checks and both maps.
// The old port, the grand canal and the fishing inlets have different rhythms.
const cuts=[[7,17,19,21,31,37],[13,23,39,49,51,65],[5,17,31,43,55,67],[9,23,25,37,53],[27,33,35,47,61]]
export const channel=(d,x=0)=>cuts[x/spacing+2].includes(Math.floor(d/80))&&
  !sights.some(([at],id)=>x===sightIslands[id]&&Math.abs(Math.floor(d/80)*80+40-at-105)<185)
export function parkLink(d,x){
  return x===-1400&&d>=640&&d<5760&&(d<2720||d>=4080)
}
export const waterways=[-482,-167,169,328,490]
export const bankAt=(d,l,x=0)=>l+16*Math.sin(d*.006+l+x*.02)+6*Math.sin(d*.016+l*.1+x)
export const canalWidth=(d,l,x=0)=>10+5*Math.sin(d*.009+l+x)**2

// Streets use the same distance and lateral coordinates as the driving
// simulation. Keep all map, geometry and collision queries on this grid.
export const avenue=96,blockLength=160,firstJunction=40,lastJunction=5640
export const junction=d=>Math.max(firstJunction,Math.min(lastJunction,firstJunction+blockLength*Math.round((d-firstJunction)/blockLength)))
// Survey offsets are projected to world metres in lagoon.js.
export const shore=625,coast=570,avenues=[-coast,-410,-250,-avenue,0,avenue,250,410,coast]
export function avenueAt(l){
  const origin=islandAt(l).x
  l-=origin
  let nearest=0
  for(const a of avenues)if(Math.abs(l-a)<Math.abs(l-nearest))nearest=a
  return nearest+origin
}
export const streetDistance=(d,l)=>Math.min(Math.abs(l-avenueAt(l)),Math.abs(d-junction(d)),alleyDistance(d,l))
export const exploring=s=>milan&&(s.mode==='drive'||s.mode==='pair')

export const allLanes=islands.flatMap(({x})=>avenues.map(a=>a+x))
export function bridge(j,left){
  const right=left+spacing
  if(left< -2800||right>2800||j<firstJunction||j>lastJunction)return false
  const a=islandAt(left),b=islandAt(right)
  if(parkLink(j,left))return true
  if(left===-2800)return [1960,2280,2920,3560,3880].includes(j)
  return j>=Math.max(a.from,b.from)+40&&j<Math.min(a.to,b.to)-40&&((j-firstJunction)/blockLength+left/spacing)%3===0
}

// Green spits beyond the end of each promenade and a few small ferry piers.
export function headland(l,x,dir){
  const phase=x/spacing+dir*2.5
  const taper=Math.max(0,1-(l/shore)**2)
  return taper*(217+98*Math.sin(.008*l+phase)+65*Math.sin(.015*l-phase)+31*Math.cos(.033*l+phase))
}

// Keep the view from the approach to a monument free of flagpoles and planters.
export function forecourt(d,origin,side){
  return highlights.some(id=>sightIslands[id]===origin&&Math.sign(sightOffsets[id])===side&&
    d>sights[id][0]-30&&d<sights[id][0]+96)
}

// Each diagonal takes the place of a block frontage. Keep complete
// cross-town streets at bridge approaches and at regular intervals for GPS.
export const diagonals=[]
const closed=new Set(),corners=new Set(),circles=new Set()
const key=(j,l)=>j*10000+l
export const circleAt=(j,l)=>circles.has(key(j,l))
export const forkAt=(j,l)=>corners.has(key(j,l))
export const cutStreet=(j,l)=>closed.has(key(j,l))
export const through=(j,x)=>!avenues.some(a=>cutStreet(j,x+a))
for(const {x,from,to} of islands){
  for(let j=from+40;j+160<to;j+=160){
    if(channel(j+80,x))continue
    const n=(j-40)/160,seed=(n+37+x/spacing*7)*173
    for(const side of [-1,1]){
      const code=(seed*(side>0?13:17)+n*n)%31
      if(code<9)continue
      const lane=code%2?250:410
      const a=x+side*lane,b=a+side*160
      const [l,r]=code%5<2?[a,b]:[b,a]
      diagonals.push({x,j,l,r,step:(r-l)/160})
      corners.add(key(j,l));corners.add(key(j+160,r))
      if(code%3===0)circles.add(key(l===a?j:j+160,a))
      for(const at of [j,j+160]){
        if((at-40)%640===0||bridge(at,x)||bridge(at,x-spacing))continue
        closed.add(key(at,Math.min(l,r)))
      }
    }
  }
}
export const diagonalAt=(d,e)=>e.l+(d-e.j)*e.step
export function alleyDistance(d,l){
  let best=Infinity
  for(const e of diagonals){
    if(d<e.j||d>e.j+160)continue
    best=Math.min(best,Math.abs(l-diagonalAt(d,e))*Math.SQRT1_2)
  }
  return best
}
