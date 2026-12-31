import {milan,sights,islandAt,sightIslands} from './city-route.js'
import {stageAt,sections} from './route.js'

// Scenic stops along the VELTRAZA mountain and coastal route.
export const lookouts=(milan?sights:[
  [2226,'Silverlake Village','Follow the waterfront past the bell tower and stone houses.'],
  [2984,'Island Fortress','Look left across the water from the viaduct to the old island fortress.'],
  [4068,'Forest Falls','The cascade drops into the creek on the right, beyond the timber rail.'],
  [8180,'Pinecrest Square','Pass the church and fountain in the old village centre.'],
  [8708,'Old Harbour','Look toward the boats and the vaulted boatyard on the left.'],
  [14068,'Skyline Viaduct','Drive out of the trees onto the long crossing above the upper valley.'],
  [17168,'Summit Cable Line','Watch the cabins cross above the snowy pass.'],
  [18160,'Highland Observatory','Look left at the moving telescope inside the zinc dome.'],
  [20813,'Golden Coast Crossing','Take the elevated curve along the sunset coast.'],
  [23910,'Starpoint Lighthouse','Roll into the final bend beside the lighthouse and its turning beacon.']
]).map(([d,name,description],id)=>({d,name,description,section:milan&&sightIslands[id]?islandAt(sightIslands[id]).name:sections[stageAt(d)].name}))
