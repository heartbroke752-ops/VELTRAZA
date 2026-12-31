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
  [1440,'Milano Centrale','The great stone station front and its arched halls stand on the right.'],
  [2560,'Basilica di Sant’Ambrogio','Look left for the brick basilica and its two square bell towers.'],
  [3520,'Torre Velasca','The tower that widens near the top rises on the right.'],
  [4160,'Teatro alla Scala','Look left for the opera house with its arched porch.']
]

export const fountain={d:2700,l:22,arrival:2650,radius:7}
export const cityLength=5760,spacing=1400
// The five districts share a common street survey but have staggered shorelines.
export const islands=[
  {x:-2800,from:2880,to:5440,name:'San Luca'},
  {x:-1400,from:1440,to:5280,name:'Brera'},
  {x:0,from:0,to:cityLength,name:'Milano'},
  {x:1400,from:800,to:4480,name:'Porta Romana'},
  {x:2800,from:2240,to:4480,name:'Isola'}
]
export const islandAt=l=>islands[Math.max(0,Math.min(4,Math.round(l/spacing)+2))]
export const sightIslands=[0,0,0,0,0,0,0,0,1400,-1400,-2800,2800]
export const sightOffsets=[-36,31,-43,30,-37,42,48,44,44,-39,30,-42]
export const highlights=[0,8,9,10,11]
export function parkLink(d,x){
  return x===-1400&&d>=islands[1].from&&d<islands[1].to&&(d<2720||d>=4080)
}
export const avenue=96,blockLength=160,firstJunction=40,lastJunction=5640
export const junction=d=>Math.max(firstJunction,Math.min(lastJunction,firstJunction+blockLength*Math.round((d-firstJunction)/blockLength)))
// Survey offsets are projected to world metres in lagoon.js.
export const shore=625
export const exploring=s=>milan&&(s.mode==='drive'||s.mode==='pair')

export function bridge(j,left){
  const right=left+spacing
  if(left< -2800||right>2800||j<firstJunction||j>lastJunction)return false
  const a=islandAt(left),b=islandAt(right)
  if(parkLink(j,left))return true
  if(left===-2800)return [3080,3400,4040,4680,5000].includes(j)
  return j>=Math.max(a.from,b.from)+40&&j<Math.min(a.to,b.to)-40&&((j-firstJunction)/blockLength+left/spacing)%3===0
}

// Short promenades beyond the end of each promenade and a few small ferry piers.
export function headland(l,x,dir){
  const phase=x/spacing+dir*2.5
  const taper=Math.max(0,1-(l/shore)**2)
  return .18*taper*(217+98*Math.sin(.008*l+phase)+65*Math.sin(.015*l-phase)+31*Math.cos(.033*l+phase))
}
