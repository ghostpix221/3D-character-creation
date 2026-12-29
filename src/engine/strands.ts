import * as T from 'three'
import {V,TAU,clamp,cos,sin,min,max,lerp,rand,step} from './math'
import {keratin} from './keratin'
import {setPreviewIndex} from './lod'
import type {Groom,Frame} from './groom'
import {soften,triple} from '../ranges'

// A master lock is combed once. Its children have their own centre lines but
// share the lock's transported frame, scalp attachment and motion guide.
export type Clump={
  rows:(Frame & {radius:number;t:number;tone:number;flex:number})[]
  kind:'lock'|'wisp'|'coil'|'plait'|'edge'|'stubble'
  guide:number;depth:number;seed:number;rootBlend?:number
}
const rates={lock:39,wisp:17,coil:16,plait:26,edge:7,stubble:6}

export function strands(g:Groom,group:T.Group,clumps:Clump[]){
  const {a,scalp}=g,density=a.density*.01,strength=soften(a.clumping*.01,.81,1.038),size=a.clumpSize*.01
  const halfWidth=triple(a.strandWidth,.00062,.000019)
  // Primary locks already become more numerous with density. Split the
  // remaining growth among their children and budget full, continuous hairs.
  const childRate=.425+.927*soften(density,1,2.65)
  const perClump=size<1?2.4+15*size*size:17.4+30*(size-1)/(1+.362*(size-1))
  // Allocate by lock girth and arc resolution, not by screen area. Keep the
  // same children when orbiting, exporting or changing a material parameter.
  let demand=0,maxSteps=0
  const counts=clumps.map(({kind,rows})=>{
    const width=rows[Math.round((rows.length-1)*.42)].radius
    const girth=kind==='stubble'?1:clamp(Math.sqrt(width/(kind==='lock'?.09:.066)),.55,1.29)
    // Braids and coils narrow as more of them share a given scalp area.
    // Restore that loss in the number of child strands, not their width.
    const pack=kind==='plait'?.087:kind==='coil'?.066:.005
    const n=rates[kind]*girth*childRate*(1+pack*max(0,density-1))
    demand+=n*rows.length;maxSteps=max(maxSteps,rows.length)
    return n
  })
  const full=triple(a.density,96000,1910)*(1+.029*max(0,density-1)+g.extra*(1-density/3))
  const budget=g.preview?min(full,61000+22000*density):full
  const scale=min(1,budget/max(1,demand))
  let points=0,count=0
  counts.forEach((v,i)=>{
    const n=counts[i]=max(3,Math.round(v*scale));points+=n*clumps[i].rows.length;count+=n
  })
  if(!points)return
  // Two edges per sample. The physical tapered strip is portable on its own;
  // the live shader turns it about its centre line to resolve subpixel hairs.
  const vertices=points*2,xyz=()=>new Float32Array(3*vertices)
  const position=xyz(),normal=xyz(),color=xyz(),tangent=new Float32Array(4*vertices),uv=new Float32Array(2*vertices)
  const ids=new Uint16Array(4*vertices),weights=new Float32Array(4*vertices)
  const motion=clumps.some(c=>c.guide>=0)?xyz():null
  const triangles=new Uint32Array((points-count)*6),preview:number[]=[]
  const pointsOf=()=>Array.from({length:maxSteps},()=>new V())
  const line=pointsOf(),out=pointsOf(),side=new V(),axis=new V(),face=new V(),up=new V(),cross=new V()
  let vertex=0,index=0,groups=0
  clumps.forEach(({rows,kind,depth,guide,seed,rootBlend=0},id)=>{
    const steps=rows.length-1,n=counts[id],round=kind==='plait'||kind==='coil'
    const buzz=kind==='stubble',baby=kind==='edge',short=baby||buzz,fine=kind==='wisp'||short
    const length=rows[steps].span,texture=step(.16,1.32,length)
    const sub=max(1,Math.round(n/perClump))
    const key=(seed*0x100000000)^Math.imul(id+7,223937)
    const random=rand(key),bundle=rand(key^0x3a682aba)
    const noise=()=>2*random()-1
    // Secondary clumps share a bend, a part of the length variation and a
    // pigment. Root samples remain spread out when the ends pull together.
    const tufts=Array.from({length:sub},(_,j)=>({
      x:2*(j+.24+.52*bundle())/sub-1,phase:bundle()*TAU,frequency:6+bundle()*6,
      drift:.08+.15*bundle(),tint:.88+.255*bundle(),trim:bundle()*.085
    }))
    groups+=sub
    for(let j=0;j<n;j++){
      const tuft=tufts[Math.floor(j*sub/n)],lane=2*(j+.5+.44*noise())/n-1
      const phase=TAU*random(),turn=(10+random()*12)*(.28+.72*texture),swirl=noise(),spread=noise()
      const origin=baby?.096*random():0
      const fly=(short?0:g.fly)*random()**6,frizz=(.043+.068*g.fly+.28*fly)*(round?1.46:1)*(.32+.68*texture)
      const level=.925+.253*random(),finish=1-(tuft.trim+.084*random())*(round?.215:buzz?1.97:1)*(.65+.007*a.layers)
      const thick=halfWidth*(.705+.541*random())*(baby?.406:buzz?.79:fine?.872:1)*soften(1-.445*fly,.55,.18)
      const tint=tuft.tint*(.465+.721*random())*(1+.017*a.highlights*random()**7),taper=.75+.126*random()
      for(let i=0;i<=steps;i++){
        const u=i/steps,f=lerp(origin,finish,u),s=f*steps,k=min(steps-1,Math.floor(s)),w=s-k
        const b=rows[k],c=rows[k+1],p=line[i]
        // Cubic guide interpolation avoids the corners that appear if every
        // strand changes direction exactly at a shared simulation sample.
        const u2=w*w,u3=w*u2
        p.copy(b.p).multiplyScalar(1-2.5*u2+1.5*u3).addScaledVector(c.p,.5*w+2*u2-1.5*u3)
          .addScaledVector(rows[max(0,k-1)].p,u2-.5*(u3+w)).addScaledVector(rows[min(steps,k+2)].p,.5*(u3-u2))
        up.lerpVectors(b.n,c.n,w);cross.lerpVectors(b.across,c.across,w)
        const open=step(0,.106,f),gather=strength*step(.018,short?.9:.45,u)
        const wave=sin(f*tuft.frequency*(.36+.64*texture)+tuft.phase),strand=sin(f*turn+phase)
        // A 3 mm tuft is not a long lock compressed into a few segments.
        // Use a single shallow fan at the hairline and on clipped ends.
        if(short){
          const radius=lerp(b.radius,c.radius,w)*level,bend=sin(f*Math.PI)
          const x=lerp(lane,tuft.x,gather*.71)+bend*(.112*swirl+.064*wave)
          p.addScaledVector(cross,radius*x*.78).addScaledVector(up,radius*(.093*spread+.127*bend))
          out[i].copy(up).addScaledVector(cross,.24*x)
          continue
        }
        const arc=lerp(lane,tuft.x,gather*.935)+open*(tuft.drift*wave*(.61+.0078*a.wave)+frizz*(strand+.45*swirl*sin(33*f+phase)))
        const angle=arc*(round?Math.PI:fine?.64:1.42)
        const radius=lerp(b.radius,c.radius,w),swell=1+.076*wave*open+.039*strand
        const width=radius*level*swell*(1-(round?.081:.234)*gather)*(.47+.53*open)/(1+.002*max(0,a.clumping-100)*open)
        const lift=width*depth*cos(angle)+radius*open*(.105*spread+.057*sin(turn*f+phase+2))
        const stray=(.19*g.fly+.99*fly)*sin(Math.PI*u)*radius*(round?.418:.879)
        // Combed-back locks start in a flat patch of follicles, then turn
        // into a convex bundle. Stagger growth through the skin along it.
        const fan=rootBlend?step(rootBlend,0,f):0
        const lateral=lerp(width*sin(angle)*(fine?1.72:1.12),radius*(lane+.05*swirl),fan)
        p.addScaledVector(cross,lateral).addScaledVector(up,lerp(lift+stray,.016*spread-.014,fan))
        out[i].copy(up).multiplyScalar(lerp(cos(angle),1,fan)).addScaledVector(cross,(1-fan)*sin(angle)*(round?.84:fine?.46:.58))
      }
      for(let i=0;i<=steps;i++){
        const u=i/steps,f=lerp(origin,finish,u),s=f*steps,k=min(steps-1,Math.floor(s)),w=s-k
        const b=rows[k],c=rows[k+1],p=line[i]
        axis.subVectors(line[min(i+1,steps)],line[max(i-1,0)]).normalize()
        if(axis.lengthSq()<.5)axis.set(0,-1,0)
        side.crossVectors(axis,out[i])
        if(side.lengthSq()<1e-8)side.crossVectors(axis,axis.y*axis.y<.9?up.set(0,1,0):up.set(1,0,0))
        side.normalize();face.crossVectors(side,axis).normalize()
        const base=baby?.126+.874*step(0,.341,u):rootBlend?.13+.87*step(0,rootBlend,u):.38+.62*step(0,.059,u)
        const radius=thick*base*(1-.975*step(taper,1,u))
        const shade=lerp(b.tone,c.tone,w)*tint*(.95+.078*sin(9*f+phase))
        const col=g.tone(lerp(b.t,c.t,w),shade),bones=scalp.bind(p),flex=lerp(b.flex,c.flex,w)
        for(const edge of [-radius,radius]){
          const q=vertex*3,h=vertex*4
          position[q]=p.x+edge*side.x;position[q+1]=p.y+edge*side.y;position[q+2]=p.z+edge*side.z
          face.toArray(normal,q);side.toArray(tangent,h);tangent[h+3]=1;col.toArray(color,q)
          uv[vertex*2]=edge;uv[vertex*2+1]=u
          if(typeof bones==='number'){ids[h]=bones;weights[h]=1}
          else for(let l=0;l<bones.length;l+=2){ids[h+l/2]=bones[l];weights[h+l/2]=bones[l+1]}
          if(motion&&guide>=0){motion[q]=guide;motion[q+1]=f;motion[q+2]=flex}
          vertex++
        }
        if(i){
          const v=vertex-4
          triangles[index++]=v;triangles[index++]=v+1;triangles[index++]=v+2
          triangles[index++]=v+1;triangles[index++]=v+3;triangles[index++]=v+2
          // Keep whole hairs in the interaction LOD, never isolated segments.
          if((j+id)%3===0)preview.push(v,v+1,v+2,v+1,v+3,v+2)
        }
      }
    }
  })
  const geo=new T.BufferGeometry()
  geo.setIndex(new T.BufferAttribute(triangles,1))
  geo.setAttribute('position',new T.BufferAttribute(position,3).setUsage(motion?T.DynamicDrawUsage:T.StaticDrawUsage))
  geo.setAttribute('normal',new T.BufferAttribute(normal,3));geo.setAttribute('tangent',new T.BufferAttribute(tangent,4))
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.setAttribute('color',new T.BufferAttribute(color,3))
  geo.setAttribute('skinIndex',new T.BufferAttribute(ids,4));geo.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
  setPreviewIndex(geo,preview)
  if(motion)g.dyn.bind(geo,motion)
  const mesh=g.r.mesh(g.style+' · strands',geo,keratin('strands',g.rough,a.sheen,g.mid),group)
  mesh.castShadow=false;mesh.renderOrder=2
  group.userData={...group.userData,strands:count,clumps:clumps.length,subclumps:groups}
  geo.computeBoundingBox();return geo.boundingBox!
}
