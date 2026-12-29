import * as T from 'three'
import type {Item} from '../model'
import type {Rig} from './human'
import {min,max} from './math'
import {normals} from './curves'
import {mechanics} from '../clothMaterial'
import {Solver} from './cloth/xpbd'
import {skinWorld,type Piece,type Patch} from './cloth/panels'
export type {Patch} from './cloth/panels'
export type {Metrics} from './cloth/xpbd'

// Use the GPU for the small wrinkles below the simulation grid scale. The
// compression field comes from solved warp/weft lengths; there is no clock or
// procedural animation in the shader. The silhouette is actual vertex motion.
function weaveShader(mesh:T.Mesh,display:{value:number}){
  const geometry=mesh.geometry,mat=mesh.material as T.MeshPhysicalMaterial
  geometry.setAttribute('fabricLoad',new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2).setUsage(T.DynamicDrawUsage))
  mat.onBeforeCompile=shader=>{
    shader.uniforms.showLoad=display
    shader.vertexShader='attribute vec2 fabricLoad; varying vec2 loadField;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      loadField = fabricLoad;`)
    shader.fragmentShader='uniform float showLoad; varying vec2 loadField;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      #ifdef USE_MAP
        vec2 yarn = vMapUv;
        float variation = sin(5.7*yarn.y+3.9*yarn.x+sin(yarn.x*7.2));
        float bias = sin(yarn.x*4.1-yarn.y*3.8)+.63*sin(yarn.y*11.4+yarn.x*7.3);
        float grain = yarn.y*47.0 + sin(yarn.x*6.0+yarn.y*8.0)*2.1 + 6.7*variation + bias*3.2;
        float crest = sin(grain)+.32*sin(1.85*grain+.54*sin(23.0*yarn.x));
        float crease = smoothstep(.018,.138,loadField.x-.52*loadField.y);
        float foldHeight = .00029 * crest * crease * (.76+.24*bias) * (1.0-smoothstep(.89,2.9,fwidth(grain)));
        vec3 tx = dFdx(-vViewPosition), ty = dFdy(-vViewPosition);
        vec3 bx = cross(ty,normal), by = cross(normal,tx);
        float det = dot(tx,bx);
        vec3 bump = sign(det)*(dFdx(foldHeight)*bx+dFdy(foldHeight)*by);
        normal = normalize(normal - bump / max(abs(det),1e-9));
      #endif`).replace('#include <opaque_fragment>',`
      if(showLoad>.5){
        float stress = clamp((loadField.y-loadField.x)*7.4,-1.0,1.0);
        vec3 heat = mix(vec3(.38,.69,.52), stress<0.0?vec3(.012,.13,.86):vec3(1.,.1,.016),sqrt(abs(stress)));
        outgoingLight = heat * (.4+.66*max(0.,dot(normal,normalize(vec3(-.5,.73,1.)))));
      }
      #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey=()=> 'forma-fabric-strain'
}

export class Cloth {
  readonly rest=new WeakMap<T.BufferGeometry,Float32Array>()
  readonly pieces:Piece[]=[]
  readonly display={value:0}
  solver?:Solver
  private clean=true
  private kick=false
  software=false
  constructor(private r:Rig){}
  attach(group:T.Group,item:Item,patches:Patch[]){
    const layers=group.children.filter((child):child is T.Mesh=>child instanceof T.Mesh).map((mesh,i)=>{
      const geo=mesh.geometry,rest=Float32Array.from(geo.attributes.position.array)
      this.rest.set(geo,rest)
      if(geo.attributes.position instanceof T.BufferAttribute)geo.attributes.position.setUsage(T.DynamicDrawUsage)
      if(i===0)weaveShader(mesh,this.display)
      return {geo,rest}
    })
    this.pieces.push({item,patches,layers,group});this.metadata(group,item)
  }
  private metadata(group:T.Group,g:Item){group.userData.physics={...mechanics(g),motion:g.motion}}
  update(){
    for(const x of this.pieces){
      const g=this.r.p.outfit[x.item.slot];if(g?.id===x.item.id){x.item=g;this.metadata(x.group,g)}
    }
    this.solver?.configure()
  }
  reset(){
    this.solver=undefined;this.kick=false
    if(this.clean)return
    for(const {layers} of this.pieces)for(const {geo,rest} of layers){
      const pos=geo.attributes.position;pos.array.set(rest);pos.needsUpdate=true
      const load=geo.attributes.fabricLoad
      if(load){load.array.fill(0);load.needsUpdate=true;normals(geo,geo.index!.array)}
    }
    this.clean=true
  }
  gust(){if(this.solver)this.solver.gust();else this.kick=true}
  step(dt:number,forward=0){
    if(!this.pieces.length||!this.r.p.physics||!this.r.body||!dt)return
    if(!this.solver){
      const auto=!this.r.p.quality||this.r.p.quality==='Auto'
      const fast=this.software||typeof navigator!=='undefined'&&navigator.hardwareConcurrency<5
      this.solver=new Solver(this.r,this.pieces,auto?fast?'Fast':'Balanced':this.r.p.quality!,auto)
      if(this.kick){this.solver.gust();this.kick=false}
    }
    const solver=this.solver
    solver.advance(min(1/15,max(.001,dt)),forward)
    const {net,offsets,strain}=solver
    for(const charts of net.charts)for(const chart of charts){
      const {face:{geo,rest},ids,weights,frame}=chart,attr=geo.attributes.position,pos=attr.array as Float32Array,load=geo.attributes.fabricLoad
      if(frame)skinWorld(this.r,frame.map,frame.posed,frame.inverse)
      // Exact indices on simulation nodes, bilinear on unsampled panel points.
      // The same field moves lining, trims, buttons, hems and stitch paths.
      for(let i=0,k=0;i<ids.length;i+=4,k+=3){
        const a=3*ids[i],b=3*ids[i+1],c=3*ids[i+2],d=3*ids[i+3],wa=weights[i],wb=weights[i+1],wc=weights[i+2],wd=weights[i+3]
        if(frame){
          const p=solver.pos,r=net.rest,m=frame.inverse,q=frame.posed
          const x=wa*p[a]+wb*p[b]+wc*p[c]+wd*p[d]-q[k]
          const y=wa*p[a+1]+wb*p[b+1]+wc*p[c+1]+wd*p[d+1]-q[k+1]
          const z=wa*p[a+2]+wb*p[b+2]+wc*p[c+2]+wd*p[d+2]-q[k+2]
          for(let j=0;j<3;j++){
            const l=k*3+j*3,residual=rest[k+j]-(wa*r[a+j]+wb*r[b+j]+wc*r[c+j]+wd*r[d+j])
            pos[k+j]=rest[k+j]+residual+x*m[l]+y*m[l+1]+z*m[l+2]
          }
        }else for(let j=0;j<3;j++)pos[k+j]=rest[k+j]+wa*offsets[a+j]+wb*offsets[b+j]+wc*offsets[c+j]+wd*offsets[d+j]
        if(load)for(let j=0;j<2;j++)load.array[i/2+j]=wa*strain[a+j]+wb*strain[b+j]+wc*strain[c+j]+wd*strain[d+j]
      }
      attr.needsUpdate=true;geo.boundingBox=null;geo.boundingSphere=null
      if(load){
        load.needsUpdate=true
        // Across moving knees the inverse-skinned panel is not the visible
        // fold. Compute its normals in the posed frame, then undo skinning.
        if(frame)skinWorld(this.r,{...frame.map,rest:pos},frame.posed)
        normals(geo,geo.index!.array,frame?.posed,frame?.inverse)
      }
    }
    this.clean=false
  }
}
