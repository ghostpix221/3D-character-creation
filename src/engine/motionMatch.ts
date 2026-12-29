import {V,Q,clamp,lerp,max,min,step} from './math'
import {clipFor,library,samples,stride,unitFor,sole,type Motion} from './motionLibrary'
import {duration,pose} from './animation'
import type {Rig} from './human'

const limbs=['foot_L','foot_R','wrist_L','wrist_R']
const cycles=library.filter(m=>m.loop)
const square=(x:number)=>x*x
export type Trajectory={x:number;z:number}
const ground=(r:Rig,foot:string)=>{
 const b=r.b(foot)
 return b.matrixWorld.elements[13]/r.scale-sole(r,b.getWorldQuaternion(new Q()))
}
const floor=(r:Rig)=>min(ground(r,limbs[0]),ground(r,limbs[1]))
const frame=(r:Rig)=>({q:r.bones.map(b=>b.quaternion.clone()),root:r.root.position.clone(),floor:floor(r),lateral:r.lateral})
type Blend={name:string;phase:number;mirror:boolean;time:number;span:number;speed:number;snapshot:ReturnType<typeof frame>;frozen:boolean}

/** Match the displayed, retargeted skeleton, not the last requested time.
 * This also supports interrupting a blend, or leaving a procedural action. */
export class MotionMatch {
 private point=new Float32Array(12)
 private velocity=new Float32Array(12)
 private stance=[0,0];private pelvis=new V();private facing=new V()
 private ready=false;private speed=0
 private blend?:Blend
 reset(){this.blend=undefined;this.ready=false}
 // Per-take extents, sampled on fitted rigs as percentages of stature.
 // Interpolate only across a transition, never zoom on every footfall.
 reach(name:string){
  const extents=(n:string)=>clipFor.get(n)?.reach??[22,100,22,26]
  const next=extents(name),b=this.blend
  return b?extents(b.name).map((v,i)=>lerp(v,next[i],step(0,b.span,b.time))):next
 }
 private record(r:Rig,dt:number){
  const unit=unitFor(r),prev=this.ready&&dt>0
  this.pelvis.copy(r.root.position).divideScalar(unit)
  this.facing.set(0,0,1).applyQuaternion(r.root.quaternion)
  for(let j=0;j<limbs.length;j++){
   const e=r.b(limbs[j]).matrixWorld.elements
   for(let u=0;u<3;u++){
    const k=3*j+u,n=e[12+u]/(r.scale*unit)-this.pelvis.getComponent(u)
    this.velocity[k]=prev?clamp((n-this.point[k])/(30*dt),-23,23):0;this.point[k]=n
   }
   if(j<2)this.stance[j]=step(2.15,.25,ground(r,limbs[j])/unit)
  }
  this.ready=true
 }
 // Explicit actions are intent filters: search all phases of a cycle, but
 // only the lead-in of a one-shot. Steering searches the full set of gaits.
 pick(request:Motion|Trajectory){
  const guided='x' in request,reflect=guided&&request.x<0,sign=reflect?-1:1
  const candidates=guided?cycles:[request],db=samples()
  let best=Infinity,clip=candidates[0],at=0
  if(this.ready&&db)for(const m of candidates){
   const end=m.frames-1,limit=m.loop?end:min(8,end),base=m.first*stride
   for(let j=0;j<limit;j++){
    const k=base+stride*j,prev=j?k-stride:m.loop?base+stride*(end-1):k,next=k+stride
    let cost=m.loop?0:25*j*j
    if(guided){
     // Future root displacements in cm at 0.2, 0.5 and 0.8 s, unwrapping
     // the end of a take so a step crossing the seam is still eligible.
     for(const h of [6,15,24]){
      const to=base+((j+h)%end)*stride,wrap=j+h>=end?1:0
      const delta=(c:number)=>(db[to+c]-db[k+c]+wrap*(db[base+end*stride+c]-db[base+c]))/8
      cost+=1.8*(square(sign*delta(3)-request.x*h/30)+square(delta(5)-request.z*h/30))
     }
     if(cost>=best)continue
    }
    const x=db[k+24]/16384,y=db[k+25]/16384,z=db[k+26]/16384,w=db[k+27]/16384
    const fx=sign*2*(w*y+x*z),fz=1-2*(x*x+y*y)
    cost+=guided?1200*(fx*fx+square(1-fz)):135*(square(fx-this.facing.x)+square(fz-this.facing.z))
    cost+=.56*square(db[k+1]/64-this.pelvis.y)
    for(let e=0;e<4&&cost<best;e++){
     const target=reflect?e^1:e,foot=e<2
     if(foot)cost+=186*square(this.stance[e]-db[k+20+target]/1024)
     for(let axis=0;axis<3;axis++){
      const src=e*3+axis,dst=6+target*3+axis,s=axis?1:sign
      const d=this.point[src]-s*db[k+dst]/64
      const v=this.velocity[src]-s*(db[next+dst]-db[prev+dst])/(prev===k?64:128)
      cost+=(foot?.28:.057)*d*d+(foot?3.3:.46)*v*v
     }
    }
    if(cost<best){best=cost;clip=m;at=j/end}
   }
  }
  return {motion:clip.name,phase:at,mirrored:reflect}
 }
 begin(r:Rig,name:string,phase:number,mirror:boolean){
  const frozen=!!this.blend
  this.blend={name,phase,mirror,time:0,speed:this.speed,snapshot:frame(r),frozen,span:.208+.19*step(9,53,Math.abs(this.pelvis.y-90))}
 }
 apply(r:Rig,name:string,phase:number,dt:number,mirror:boolean){
  const prev=this.blend
  if(prev)prev.time+=dt
  if(!prev||prev.time>=prev.span){
   this.blend=undefined;this.speed=pose(r,name,phase,false,mirror)
  }else{
   // Advance both takes through the overlap. On rapid changes the outgoing
   // source is the interrupted composite rather than either endpoint.
   const from=prev.snapshot
   if(!prev.frozen){
    const s=prev.phase+dt/duration[prev.name]
    prev.phase=clipFor.get(prev.name)?.loop===false?min(s,1):s%1
    prev.speed=pose(r,prev.name,prev.phase,false,prev.mirror)
    from.q.forEach((q,j)=>q.copy(r.bones[j].quaternion));from.root.copy(r.root.position);from.floor=floor(r);from.lateral=r.lateral
   }
   const t=step(0,prev.span,prev.time)
   this.speed=lerp(prev.speed,pose(r,name,phase,false,mirror),t)
   r.lateral=lerp(from.lateral,r.lateral,t)
   const target=lerp(from.floor,floor(r),t)
   r.root.position.lerp(from.root,1-t)
   from.q.forEach((q,j)=>r.bones[j].quaternion.slerp(q,1-t))
   r.group.updateMatrixWorld(true)
   // Correct the change in support height caused by interpolating rotations.
   const gap=floor(r)
   r.root.position.y+=max(-gap,clamp(target-gap,-.65,.65))
   r.group.updateMatrixWorld(true);r.skeleton.update()
  }
  if(!dt)r.lateral=0
  this.record(r,dt)
  return this.speed
 }
}
