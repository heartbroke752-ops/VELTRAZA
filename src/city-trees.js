import * as T from 'three'
import {growth} from './nature.js'
import {crown} from './scatter.js'
import {plantMaterials} from './vegetation.js'

// Share Silverlake's branch geometry, foliage atlas, wind and distance fade.
export class CityTrees {
  constructor(habitat,u){
    this.models=habitat.slice(0,3)
    this.poster=growth(17)
    this.material=plantMaterials(u).mat
  }
  add(root,sites){
    const matrix=new T.Matrix4(),color=new T.Color()
    const batch=(geometry,items,proxy)=>{
      if(!items.length)return
      const mesh=new T.InstancedMesh(geometry,this.material,items.length)
      mesh.userData={cityTree:true,proxy}
      // The shader uses the last matrix row for its atlas and fade metadata.
      // The parent road chunk handles distance culling.
      mesh.frustumCulled=!proxy
      items.forEach(({point,d,k,id,angle,tint},i)=>{
        const h=k*.41,w=k*.34
        if(proxy){
          const [width,height]=crown[id]
          matrix.makeScale(w*width,h*height,h)
          matrix.elements[7]=4*id+Math.floor(angle*2/Math.PI)
          matrix.elements[15]=d
        }else{
          matrix.makeRotationY(angle).scale(new T.Vector3(w,h,w))
        }
        matrix.setPosition(point)
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,color.setRGB(.88+.34*tint,.96,1-.12*tint))
      })
      if(!proxy){
        const bounds=new T.Box3()
        for(const site of items)bounds.expandByPoint(site.point)
        // Beyond 53 m the shader draws only the lightweight crowns.
        mesh.userData.near=bounds.expandByScalar(64)
      }
      root.add(mesh)
    }
    // Cull branches by neighbourhood rather than submitting a whole district.
    const groups=new Map()
    for(const site of sites){
      const {x,z}=site.point
      const key=(Math.floor(x/160)*1000+Math.floor(z/160))*3+site.id
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push(site)
    }
    for(const group of groups.values())batch(this.models[group[0].id],group,false)
    batch(this.poster,sites,true)
  }
}
