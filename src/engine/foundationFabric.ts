import * as T from 'three'
import {C,sin,cos,abs,TAU,rand,step} from './math'
import {pixels,texture,surfaceFinish} from './materials'
import {textiles} from '../baseLayers'
import type {Item} from '../model'

// Periodic yarn displacement and matching micro normals. Lace is embroidered
// over an opaque lining, including in GLB viewers that handle alpha differently.
function relief(kind:string,u:number,v:number){
  const plain=.18*cos(40*u+sin(38*v))+.17*sin(48*v)
  switch(kind){
    case 'Rib knit':return .49*cos(15*u)+.18*cos(30*u)+.17*cos(22*v+2*sin(15*u))
    case 'Power knit':return .24*cos(29*u)+.28*cos(24*v+1.7*cos(15*u))
    case 'Waffle knit':return .57*(cos(14*u)+cos(15*v))+.22*cos(55*v)
    case 'Merino':return .43*cos(24*u+2*cos(22*v))+.14*cos(13*v)
    case 'Lace':{
      const a=u*4+.52*cos(5*v),b=5*v+.4*sin(4*u),r=Math.hypot(sin(a),sin(b))
      const petal=.61+.22*cos(6*Math.atan2(sin(b),sin(a)))
      return .3-1.45*step(.12,.026,abs(r-petal))-.81*step(.16,.09,r)-.56*step(.1,.025,abs(sin(4*u+sin(5*v))))+.19*sin(u*38)*cos(v*35)
    }
    case 'Pinstripe':return .14*cos(37*u)-1.39*step(.43,.32,abs(sin(5*u)))+.27*cos(40*v)
    case 'Performance':return .32*cos(21*(u+v))+.13*sin(41*v)
    case 'Microfiber':return .145*sin(41*u)*sin(28*v)
    case 'Satin':case 'Silk':return .096*cos(u*51)+.09*cos(54*v+3*sin(u))
    default:return plain
  }
}
function yarn(kind:string,normal=false){
  const n=256,scale=kind==='Lace'||kind==='Pinstripe'?83:31
  return texture('Forma '+kind+(normal?' relief':' weave'),ctx=>{
    const rnd=rand(119),du=TAU/n
    pixels(ctx,n,(x,y)=>{
      const u=x*du,v=y*du,z=relief(kind,u,v),noise=(rnd()-.5)*(kind==='Merino'?30:12)
      if(normal)return [128+65*(z-relief(kind,u+du,v)),128+65*(z-relief(kind,u,v+du)),246]
      const grey=231+z*scale+noise
      return [grey,grey,grey]
    })
  },n,!normal)
}
export function knit(g:Item,c=g.color,kind=g.fabric){
  const tex=textiles[kind]??textiles.Cotton,shine=kind==='Silk'||kind==='Satin'
  const shade=new C(c),mat=new T.MeshPhysicalMaterial({color:shade,side:T.DoubleSide,vertexColors:true,
    roughness:surfaceFinish(tex.rough,g.roughness),sheen:shine?.73:kind==='Merino'?.4:.12,
    sheenColor:shade.clone().lerp(new C('#fffaf1'),shine?.32:.15),sheenRoughness:surfaceFinish(shine?.31:.75,g.roughness),
    map:yarn(kind),normalMap:yarn(kind,true),normalScale:new T.Vector2(.46,.46).multiplyScalar(((g.thickness??tex.mm)/tex.mm)**.44)})
  mat.name=kind+' · '+g.name;return mat
}
