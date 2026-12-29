import {DoubleSide,MeshStandardMaterial} from 'three'
import {V,Surface,TAU,sin,cos,step,lerp} from './math'
import type {Wardrobe} from './wardrobe'
import {cutDelta} from '../ranges'

// Interchangeable dress form. The garment and its contact field use the same
// fitted body and bones as the editor. Omit facial parts from this isolated rig.
export function mannequin({r,mask}:Wardrobe){
  const mat=new MeshStandardMaterial({color:0x515660,roughness:.69,side:DoubleSide})
  mat.name='Graphite fitting form'
  const neck=r.at('neck01'),top=neck.y+.018,z=neck.z+.214
  const body=r.skin(mat,(q,region)=>region===0||q.y>top+.17||mask(q,region))
  const geo=body.geometry,{position:p,skinWeight:w,skinIndex:ids}=geo.attributes
  // Region boundaries can cross triangles. A face with even one head
  // vertex would make a spike above the neck plate on longer fitting forms.
  const triangles=geo.index!.array,kept:number[]=[]
  const head=(i:number)=>r.t.reg[r.t.links[4*i]]===0
  for(let i=0;i<triangles.length;i+=3){
    const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
    if(!head(a)&&!head(b)&&!head(c))kept.push(a,b,c)
  }
  geo.setIndex(kept)
  geo.morphAttributes={};body.morphTargetInfluences=undefined
  const rad=(r.p.male?.478:.405)*(1+cutDelta(r.p.shape.neck)*.003)
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),x=p.getX(i),d=p.getZ(i)-z
    if(y<top-.255||Math.abs(x)>.95||r.t.reg[r.t.links[4*i]]===0)continue
    const a=step(top-.255,top-.069,y),mult=rad/Math.max(.15,Math.hypot(x,d))
    p.setXYZ(i,lerp(x,x*mult,a),Math.min(y,top),z+lerp(d,d*mult*1.105,a))
    if(a===1){ids.setXYZW(i,r.id.neck01,0,0,0);w.setXYZW(i,1,0,0,0)}
  }
  // Smooth the uncovered surface into a continuous, unmarked mould.
  if(!r.p.outfit.top&&!r.p.outfit.baseTop&&!r.p.outfit.baseSuit&&!r.p.outfit.outer&&!r.p.outfit.dress){
    const smooth=new Float32Array(p.array.length),n=new Uint8Array(p.count),links:number[]=[]
    const idx=geo.index!.array
    for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++){
      const k=idx[i+j],y=p.getY(k)
      if(y<r.h-2.1||y>r.h-.23||p.getZ(k)<.56||Math.abs(p.getX(k))>1.43)continue
      links.push(k,idx[i+(j+1)%3],idx[i+(j+2)%3]);n[k]+=2
    }
    for(let pass=0;pass<12;pass++){
      smooth.fill(0)
      for(let i=0;i<links.length;i+=3){const k=links[i],a=links[i+1],b=links[i+2]
        for(let c=0;c<3;c++)smooth[3*k+c]+=p.array[3*a+c]+p.array[3*b+c]
      }
      for(let k=0;k<n.length;k++)if(n[k])for(let c=0;c<3;c++)p.array[k*3+c]=lerp(p.array[k*3+c],smooth[k*3+c]/n[k],.63)
    }
  }
  geo.computeVertexNormals()
  const band=new Surface(),profile=[[1,-.106],[1.025,-.094],[1.025,.009],[.981,.029],[.854,.029],[.85,.015],[.832,.015],[.83,.028],[0,.028]]
  band.grid(64,profile.length-1,(u,v)=>{
    const [extent,rise]=profile[Math.round(v*(profile.length-1))],radius=extent*rad
    band.add(new V(sin(u*TAU)*radius,top+rise,z+cos(u*TAU)*radius*1.105),u,v,v<.56?1:.58,r.id.neck01)
  })
  r.mesh('Form · neck plate',band.geometry(),new MeshStandardMaterial({color:0xb5a391,metalness:.82,roughness:.34,side:DoubleSide,vertexColors:true}))
}
