// A separate route is selected before the shared physics tables are built.
const route=new URLSearchParams(globalThis.location?.search).get('map')
export const milan=route==='milan'||(route===null&&globalThis.location?.pathname==='/')
export const mapSuffix=milan?'-milan':''
export const districts=['Duomo','Castello Sforzesco','Arco della Pace','Porta Nuova','CityLife','Navigli']
export const sights=[
  [0,'Duomo di Milano','Marble pinnacles and the golden Madonnina rise over the piazza.'],
  [640,'Galleria Vittorio Emanuele II','Look right for the vaulted entrance and glass dome.'],
  [4000,'Castello Sforzesco','The red brick curtain wall meets the clock tower.'],
  [8000,'Arco della Pace','Drive towards the three arches beside Parco Sempione.'],
  [12000,'Bosco Verticale','Look up at the planted terraces in Porta Nuova.'],
  [16000,'CityLife','Three towers frame the western skyline.'],
  [18080,'San Siro','Red roof beams sit above the stadium’s spiral towers.'],
  [20000,'Naviglio Grande','Follow the canal and its arched footbridges.']
]

// Streets use the same distance and lateral coordinates as the driving
// simulation. Keep all map, geometry and collision queries on this grid.
export const avenue=96,blockLength=160,firstJunction=40,lastJunction=23880
export const junction=d=>Math.max(firstJunction,Math.min(lastJunction,firstJunction+blockLength*Math.round((d-firstJunction)/blockLength)))
// Symmetrical offsets cancel bend area. 24 km × 1.25 km = 30 km².
export const shore=625,coast=570,avenues=[-coast,-410,-250,-avenue,0,avenue,250,410,coast]
export function avenueAt(l){
  let nearest=0
  for(const a of avenues)if(Math.abs(l-a)<Math.abs(l-nearest))nearest=a
  return nearest
}
export const streetDistance=(d,l)=>Math.min(Math.abs(l-avenueAt(l)),Math.abs(d-junction(d)))
export const exploring=s=>milan&&(s.mode==='drive'||s.mode==='pair')
