// A separate route is selected before the shared physics tables are built.
export const milan=new URLSearchParams(globalThis.location?.search).get('map')==='milan'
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
