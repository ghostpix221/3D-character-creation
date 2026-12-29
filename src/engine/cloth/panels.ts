import * as T from 'three'
import {clamp,lerp,max,min,step} from '../math'
import type {Item} from '../../model'
import {patternBook} from '../../baseLayers'
import {block,shortSleeve} from '../../fashion'
import type {Rig} from '../human'

export type Cut='torso'|'legs'|'skirt'|'sleeve'|'strap'|'hood'
export type Patch={first:number;cols:number;rows:number;cut:Cut;split?:number;lined?:boolean;edges?:{layer:number;first:number;v:number;sides:number}[]}
export type Face={geo:T.BufferGeometry;rest:Float32Array}
export type Piece={layers:Face[];patches:Patch[];item:Item;group:T.Group;draft?:Float32Array}
export type Knot={vertex:number;piece:number;reach:number;area:number;skirt:number;edge:number;waist:number}
export type Stencil={ids:Int32Array;weights:Float32Array;face:Face;frame?:ReturnType<typeof makeFrame>}
// Across the lap a single coarse cell can contain weights for both knees.
// Interpolate the *solved points* in one world frame before inverse skinning,
// instead of mixing displacements expressed in incompatible joint frames.
function makeFrame({geo,rest}:Face){
  const {skinIndex,skinWeight}=geo.attributes
  const map={rest,ids:Uint16Array.from(skinIndex.array,id=>16*id),weights:Float32Array.from(skinWeight.array)}
  return {map,posed:new Float32Array(rest.length),inverse:new Float32Array(rest.length*3)}
}
const length=(p:Float32Array,i:number,j:number)=>Math.sqrt((p[i]-p[j])**2+(p[i+1]-p[j+1])**2+(p[i+2]-p[j+2])**2)

// The grid is a subset of the actual visible pattern vertices. Use the same
// sample positions on both sides of a seam, including the two armhole arcs.
function samples(n:number,stride:number,split=0,reverse=false){
  const out=[0]
  for(const end of split&&split<n?[split,n]:[n]){
    const begin=out.at(-1)!,total=end-begin,count=Math.ceil(total/stride)
    for(let i=1;i<=count;i++)out.push(begin+(reverse&&begin===split?total-Math.round(total*(count-i)/count):Math.round(total*i/count)))
  }
  return out
}
function lookup(a:number[]){
  let j=0
  return Array.from({length:a.at(-1)!+1},(_,i)=>{
    if(i>a[j+1])j++
    return {j,w:(i-a[j])/(a[j+1]-a[j])}
  })
}
function properties(g:Item,cut:Cut,u:number,v:number,y:number){
  const id=block(g.id),base=patternBook[g.id],fit=g.fit*.01,fitted=['active','lace','tank','brief','bike'].includes(id)||base&&!base.relaxed
  let reach=0,skirt=0,edge=0,waist=0
  switch(cut){
    case 'skirt':
      skirt=step(.055,.948,v)
      reach=step(.023,.203,v)*(.029+(.29+.17*fit)*v**1.45)
      if(v<.051)reach=0
      edge=v===1?1:0;waist=1-step(0,.18,v);break
    case 'torso':{
      const dress=g.slot==='dress',coat=id==='coat'
      const fabric=fitted?.009+fit*.013:g.slot==='outer'?.051+.047*fit:.037+.052*fit
      const tail=step(.69,0,v)
      const shoulder=step(.999,.74,v)
      reach=(.007+fabric*(.237+.88*tail)+Number(coat)*tail*.087)*shoulder
      if(!fitted)reach+=.012*step(.81,.99,u)*step(.95,.72,v)
      if(dress)reach*=.19+.81*step(0,.137,v)
      if(base?.strap)reach*=.54+.46*step(0,.19,v)
      if(!v||v===1)edge=1
      break
    }
    case 'sleeve':{
      const long=!shortSleeve(g.id)
      const cuff=long?step(.84,1,v):0
      reach=(.026+step(0,.27,v)*(fitted?.002:.011+.025*fit))*(1-.68*cuff)
      if(v===1)edge=1;break
    }
    case 'legs':{
      waist=1-step(0,.14,v)
      const free=step(.023,.197,v),short=id==='shorts'||base?.lower==='boxer'
      const leg=step(-.54,-2,y),loose=short?.042:.029+.039*fit
      reach=free*(fitted?.009+.007*fit:lerp(.018,loose,leg))
      if(v===1)edge=1;break
    }
    case 'hood':reach=.048*step(0,.46,v);edge=v===1?1:0;break
    case 'strap':reach=.005*step(1,.71,v);break
  }
  if(cut==='torso'&&v>.997)reach=0
  return {reach,skirt,edge,waist}
}

// Accessories on the cloth inherit the nearest panel's local displacement,
// not the nearest bone. Lining pairs use exactly the same interpolation chart.
function attachTrim(stencils:Stencil[],knots:Knot[],start:number){
  const cell=.226,key=(x:number,y:number,z:number)=>x+128*y+16384*z
  const bins=new Map<number,number[]>(),q=stencils[0].face.rest
  for(let j=start;j<knots.length;j++){
    const k=knots[j].vertex*3,b=key(Math.floor(q[k]/cell),Math.floor(q[k+1]/cell),Math.floor(q[k+2]/cell))
    if(!bins.has(b))bins.set(b,[])
    bins.get(b)!.push(j)
  }
  const near=new Int32Array(4),dist=new Float64Array(4)
  for(const {ids,weights,face} of stencils){
    const p=face.rest
    for(let i=0,k=0;i<ids.length;i+=4,k+=3){
      if(ids[i]!==-1)continue
      const x=p[k],y=p[k+1],z=p[k+2],b=key(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell))
      dist.fill(Infinity);near.fill(start)
      const test=(j:number)=>{
        const v=knots[j].vertex*3,d=(x-q[v])**2+(y-q[v+1])**2+(z-q[v+2])**2
        if(d>=dist[3])return
        let a=3
        while(a>0&&d<dist[a-1]){dist[a]=dist[a-1];near[a]=near[a-1];a--}
        dist[a]=d;near[a]=j
      }
      for(let l=-1;l<=1;l++)for(let n=-1;n<=1;n++)for(let m=-1;m<=1;m++){
        const group=bins.get(b+key(l,n,m));if(group)for(let v=0;v<group.length;v++)test(group[v])
      }
      if(!isFinite(dist[0]))for(let j=start;j<knots.length;j++)test(j)
      let sum=0
      for(let j=0;j<4;j++){ids[i+j]=near[j];sum+=weights[i+j]=1/(dist[j]+.00016)**1.32}
      for(let j=0;j<4;j++)weights[i+j]/=sum
    }
  }
}

export function cutPanels(pieces:Piece[],stride:number,scale:number){
  const knots:Knot[]=[],charts:Stencil[][]=[],segments:number[]=[],triples:number[]=[],faces:number[]=[]
  const positions:number[]=[],skin:number[]=[],weights:number[]=[]
  for(let index=0;index<pieces.length;index++){
    const {layers,patches,item:g}=pieces[index],start=knots.length
    const stencils:Stencil[]=layers.map(face=>({ids:new Int32Array(face.rest.length*4/3).fill(-1),weights:new Float32Array(face.rest.length*4/3),face}))
    if(patches.some(p=>p.cut==='skirt'))for(const stencil of stencils)stencil.frame=makeFrame(stencil.face)
    charts.push(stencils)
    const {ids,weights:coeff}=stencils[0],{geo,rest:q}=layers[0],attr=geo.attributes
    const weld=new Map<string,number>(),ties=new Set<number>(),selvedge=new Map<string,number>()
    const keyAt=(k:number)=>Math.round(q[k]*4500)+':'+Math.round(q[k+1]*4500)+':'+Math.round(q[k+2]*4500)
    for(const {first,cols,rows,cut,split,lined,edges} of patches){
      const xs=samples(cols,cut==='skirt'?min(2,stride):stride,cut==='sleeve'?cols/2:0,cut==='sleeve')
      const ys=samples(rows,cut==='skirt'?min(2,stride):stride,split)
      // A coarse cell straddling the knee or elbow cuts the inside of a
      // flexed limb. Spend vertices around these hinges even on Fast.
      const elbow=cut==='sleeve'&&!shortSleeve(g.id)
      if(stride>1&&(elbow||cut==='legs')){
        for(let j=ys.length-1;j>0;j--){
          const mid=(ys[j]+ys[j-1])/2,height=q[(first+Math.round(mid)*(cols+1))*3+1]
          const bendZone=elbow?Math.abs(mid/rows-.538)<.14:Math.abs(height+4.11)<.98
          if(bendZone&&ys[j]-ys[j-1]>1)ys.splice(j,0,Math.round(mid))
        }
      }
      const grid=ys.map(y=>xs.map(x=>{
        const vertex=first+y*(cols+1)+x,k=vertex*3
        const key=keyAt(k)
        const bands=properties(g,cut,x/cols,y/rows,q[k+1]),prev=weld.get(key)
        if(prev!==undefined){knots[prev].reach=min(knots[prev].reach,bands.reach);return prev}
        const j=knots.length;weld.set(key,j);knots.push({vertex,piece:index,area:0,...bands});positions.push(q[k],q[k+1],q[k+2])
        for(let l=vertex*4;l<vertex*4+4;l++){
          skin.push(attr.skinIndex.array[l]*16);weights.push(attr.skinWeight.array[l])
        }
        return j
      }))
      const span=(a:number,b:number)=>length(q,knots[a].vertex*3,knots[b].vertex*3)*scale
      const tie=(a:number,b:number,shear:boolean)=>{
        if(a===b)return
        const key=min(a,b)*1000000+max(a,b)
        if(ties.has(key))return
        ties.add(key)
        const d=span(a,b)
        if(d>.00017)segments.push(a,b,d,+shear)
      }
      const fold=(a:number,b:number,c:number)=>{
        const x=span(a,b),y=span(b,c),sum=x+y
        if(min(x,y)<.001||a===c)return
        const f=x/sum,mid=knots[b].vertex*3,left=knots[a].vertex*3,right=knots[c].vertex*3
        let norm=0
        for(let d=0;d<3;d++)norm+=(q[mid+d]-lerp(q[left+d],q[right+d],f))**2
        triples.push(a,b,c,f,Math.sqrt(norm)*scale,clamp(sum/.043,.38,2.5))
      }
      // Long-range extension limits propagate tension from a distant shoulder
      // or waistband without adding a compressive spring across a folded panel.
      const tensile=(run:number[])=>{
        let spanSum=0
        const arclength=run.map((node,i)=>{if(i)spanSum+=span(run[i-1],node);return spanSum})
        if(cut==='skirt'){
          // Carry takeoff tension from the fixed waistband down each gore.
          // Use the cut length, not a straight chord: the hem can still
          // rise and fold under compression without stretching on launch.
          for(let j=2;j<run.length;j++)segments.push(run[0],run[j],arclength[j],2)
          return
        }
        for(let d=4;d<run.length;d*=2)for(let j=0;j+d<run.length;j+=d>>2){
          const a=run[j],b=run[j+d],dist=arclength[j+d]-arclength[j]
          if(a!==b&&dist>.043)segments.push(a,b,dist,2)
        }
      }
      for(let i=0;i<xs.length;i++)tensile(grid.map(row=>row[i]))
      for(let i=0;i<grid.length;i++)for(let j=0;j<xs.length;j++){
        const row=grid[i],p=row[j]
        if(j)tie(row[j-1],p,false)
        if(i)tie(grid[i-1][j],p,false)
        if(j>1)fold(row[j-2],row[j-1],p)
        if(i>1)fold(grid[i-2][j],grid[i-1][j],p)
        if(i&&j){
          const a=grid[i-1][j-1],b=grid[i-1][j],d=row[j-1]
          tie(a,p,true);tie(b,d,true)
          const area=(span(a,b)+span(d,p))*(span(a,d)+span(b,p))/16
          for(const k of [a,b,p,d])knots[k].area+=area
          faces.push(a,b,p,d)
        }
      }
      const lx=lookup(xs),ly=lookup(ys)
      for(const edge of edges??[]){
        const chart=stencils[edge.layer],row=edge.v*rows,i=ly[Math.floor(row)].j,v=(row-ys[i])/(ys[i+1]-ys[i])
        for(let x=0;x<=cols;x++)for(let l=0;l<edge.sides;l++){
          const k=(edge.first+x*edge.sides+l)*4,{j,w:u}=lx[x]
          chart.ids.set([grid[i][j],grid[i][j+1],grid[i+1][j],grid[i+1][j+1]],k)
          chart.weights.set([(1-u)*(1-v),u*(1-v),(1-u)*v,u*v],k)
        }
      }
      for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
        const k=(first+y*(cols+1)+x)*4,{j,w:u}=lx[x],{j:i,w:v}=ly[y]
        ids[k]=grid[i][j];ids[k+1]=grid[i][j+1];ids[k+2]=grid[i+1][j];ids[k+3]=grid[i+1][j+1]
        coeff[k]=(1-u)*(1-v);coeff[k+1]=u*(1-v);coeff[k+2]=(1-u)*v;coeff[k+3]=u*v
        // A dart or underarm seam can end between two solver rows. Share the
        // displacement chart along its entire sewn edge, not just its knots.
        if(!x||x===cols||!y||y===rows){
          const key=keyAt(k/4*3),prev=selvedge.get(key)
          if(prev===undefined)selvedge.set(key,k)
          else for(let a=0;a<4;a++){ids[k+a]=ids[prev+a];coeff[k+a]=coeff[prev+a]}
        }
        if(lined){const match=k+(cols+1)*(rows+1)*4;for(let a=0;a<4;a++){ids[match+a]=ids[k+a];coeff[match+a]=coeff[k+a]}}
      }
    }
    attachTrim(stencils,knots,start)
  }
  return {knots,charts,segments:new Float32Array(segments),triples:new Float32Array(triples),faces:new Int32Array(faces),
    rest:new Float32Array(positions),ids:new Uint16Array(skin),weights:new Float32Array(weights)}
}
export type ClothNet=ReturnType<typeof cutPanels>
export type SkinMap={rest:Float32Array;ids:Uint16Array;weights:Float32Array}

// Skeleton matrices already include the character's uniform metres/unit scale.
// Optionally save the inverse linear map, so world-space simulation is written
// back to the existing, skinned vertices without applying the pose twice.
export function skinWorld(r:Rig,map:SkinMap,out:Float32Array,inverse?:Float32Array){
  const bones=r.skeleton.boneMatrices!,{ids,rest,weights}=map
  for(let k=0,start=0;k<rest.length;k+=3,start+=4){
    let a=0,b=0,c=0,d=0,e=0,f=0,g=0,h=0,i=0,tx=0,ty=0,tz=0
    for(let t=start;t<start+4;t++){
      const w=weights[t];if(!w)continue
      const j=ids[t]
      a+=w*bones[j];b+=w*bones[j+4];c+=w*bones[j+8];tx+=w*bones[j+12]
      d+=w*bones[j+1];e+=w*bones[j+5];f+=w*bones[j+9];ty+=w*bones[j+13]
      g+=w*bones[j+2];h+=w*bones[j+6];i+=w*bones[j+10];tz+=w*bones[j+14]
    }
    const x=rest[k],y=rest[k+1],z=rest[k+2]
    out[k]=a*x+b*y+c*z+tx;out[k+1]=d*x+e*y+f*z+ty;out[k+2]=g*x+h*y+i*z+tz
    if(!inverse)continue
    const v=k*3,s=e*i-f*h,t=f*g-i*d,u=d*h-e*g,den=a*s+b*t+c*u
    if(Math.abs(den)<.18*r.scale**3){
      const m=1/(r.scale*r.scale)
      inverse[v]=a*m;inverse[v+1]=d*m;inverse[v+2]=g*m
      inverse[v+3]=b*m;inverse[v+4]=e*m;inverse[v+5]=h*m
      inverse[v+6]=c*m;inverse[v+7]=f*m;inverse[v+8]=i*m
    }else{
      inverse[v]=s/den;inverse[v+1]=(c*h-b*i)/den;inverse[v+2]=(b*f-c*e)/den
      inverse[v+3]=t/den;inverse[v+4]=(a*i-c*g)/den;inverse[v+5]=(c*d-a*f)/den
      inverse[v+6]=u/den;inverse[v+7]=(b*g-a*h)/den;inverse[v+8]=(a*e-b*d)/den
    }
  }
}
