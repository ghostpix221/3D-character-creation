import * as T from 'three'
import {V,clamp,step,max,min,type Vec} from './math'
import type {Rig} from './human'
import {Envelope} from './envelope'
import {Cloth} from './cloth'
import {SoftTissue} from './tissue'
import {triple} from '../ranges'
export type Field='hair'
// Groom guides are separate from the world-space XPBD garment mesh.
export class Dynamics {
 readonly cloth:Cloth
 chains:Chain[]=[]; bindings:{geometry:T.BufferGeometry;rest:Float32Array;weights:Float32Array;long:boolean}[]=[]
 colliders:{center:Vec;radius:Vec}[]=[]
 readonly surface:Envelope;readonly lining:Envelope
 constructor(public r:Rig,private form=false){this.cloth=new Cloth(r);this.surface=new Envelope(r.h-5.6);this.lining=new Envelope(r.h-5.6)}
 addBody(center:Vec,radius:Vec){this.colliders.push({center,radius})}
 contact(p:Vec,clearance:number){for(const {center:c,radius:a}of this.colliders){const rx=a.x+clearance,ry=a.y+clearance,rz=a.z+clearance;const x=(p.x-c.x)/rx,y=(p.y-c.y)/ry,z=(p.z-c.z)/rz;const d=x*x+y*y+z*z;if(d>0&&d<1){const v=1/Math.sqrt(d);p.set(c.x+x*rx*v,c.y+y*ry*v,c.z+z*rz*v)}}return this.surface.intersect(p,clearance)}
 chain(path:Vec[],kind:Field,freedom:number,stiff=.55){this.chains.push(new Chain(path,kind,freedom,stiff));return this.chains.length-1}
 bind(geometry:T.BufferGeometry,weights:Float32Array){
  const rest=Float32Array.from(geometry.attributes.position.array)
  const long=rest.some((v,i)=>i%3===1&&v< -2.38)
  this.bindings.push({geometry,rest,weights,long})
 }
 resetSurface(){this.r.tissue?.restore();this.r.tissue=undefined;this.cloth.reset()}
 reset(){this.resetSurface();for(const chain of this.chains)chain.reset();for(const m of this.bindings){const attr=m.geometry.attributes.position;attr.array.set(m.rest);attr.needsUpdate=true}}
 stepBody(dt:number,forward=0){
  const {r}=this,{physics,tissue}=r.p
  if(!this.form&&physics&&tissue.enabled&&tissue.intensity>0&&r.body){
   r.tissue??=new SoftTissue(r)
   r.tissue.step(dt,forward)
  }else if(r.tissue){r.tissue.restore();r.tissue=undefined}
  this.cloth.step(dt,forward)
 }
 tick(dt:number,forward=0){
  this.stepBody(dt,forward)
  if(!this.r.p.physics){this.drapeTips();return}
  const n=max(1,min(6,Math.ceil(dt*75)))
  for(const c of this.chains)c.step(this,dt/n,n)
  this.drapeTips(true)
 }
 // Below the pelvis, length is attached entirely to the root bone. Evaluate
 // its floor plane each pose, including paused scrubbing. Bend the overrun
 // along the floor without accumulating offsets into the fitted rest mesh.
 drapeTips(animate=false){
  const r=this.r,mat=r.skeleton.boneMatrices!,j=r.id.root*16,scale=1/r.scale
  const nx=mat[j+1]*scale,ny=mat[j+5]*scale,nz=mat[j+9]*scale,level=mat[j+13]*scale
  for(const m of this.bindings){
   if(!animate&&!m.long)continue
   const attr=m.geometry.attributes.position,w=m.weights,p=attr.array,rest=m.rest
   for(let k=0;k<rest.length;k+=3){
    const tail=m.long&&rest[k+1]< -2.38
    if(!animate&&!tail)continue
    let x=rest[k],y=rest[k+1],z=rest[k+2]
    const guide=this.chains[w[k]],v=w[k+2]
    if(v&&guide){
     const u=clamp(w[k+1])*(guide.delta.length-1),i=min(guide.delta.length-2,Math.floor(u)),a=guide.delta[i],b=guide.delta[i+1],f=u-i
     x+=v*(a.x+(b.x-a.x)*f);y+=v*(a.y+(b.y-a.y)*f);z+=v*(a.z+(b.z-a.z)*f)
    }
    if(tail){
     const drop=.16-(nx*x+ny*y+nz*z+level)
     if(drop>0){
      const bend=drop*drop/(.147+drop)
      x+=nx*bend;y+=ny*bend;z+=(nz-.9)*bend
     }
    }
    p[k]=x;p[k+1]=y;p[k+2]=z
   }
   attr.needsUpdate=true
  }
 }
}
class Chain {
 nodes:Vec[];prior:Vec[];delta:Vec[];length:number[]=[];last:Vec|null=null;vel=new V()
 constructor(public path:Vec[],public kind:Field,public freedom:number,public stiffness:number,readonly layer=false){this.nodes=path.map(x=>x.clone());this.prior=path.map(x=>x.clone());this.delta=path.map(()=>new V());this.length=path.map((x,i)=>i?x.distanceTo(path[i-1]):0)}
 reset(){this.last=null;this.vel.set(0,0,0);this.nodes.forEach((v,i)=>{v.copy(this.path[i]);this.prior[i].copy(v);this.delta[i].set(0,0,0)})}
 step(sim:Dynamics,dt:number,n:number){const r=sim.r,hair=this.kind==='hair',anchor=this.path[0].clone().applyMatrix4(new T.Matrix4().fromArray(r.skeleton.boneMatrices,(hair?r.id.head:r.id.spine04)*16)),moved=this.last?anchor.clone().sub(this.last):new V();this.last=anchor
  // Live edits to the material must not throw away the moving guide or its velocity.
  const {gravity=50,damping=55,bending=50}=r.p.hair.values
  const stiffness=this.stiffness*triple(bending,.46,.011),retain=.975-.0022*damping
  const force=moved.clone().sub(this.vel).multiplyScalar(-.5*this.freedom/n).clampLength(0,.038);this.vel.copy(moved);force.y-=dt*dt*(hair?gravity*.35:18)*this.freedom
  const d=new V(),b=new V();for(let run=0;run<n;run++){
   for(let i=1;i<this.nodes.length;i++){
    const q=this.nodes[i],start=this.path[i],old=this.prior[i];d.copy(q).sub(old).multiplyScalar(retain);old.copy(q);q.add(d).addScaledVector(force,i/this.nodes.length);q.lerp(start,.036+.12*stiffness)
   }
   for(let k=0;k<3;k++)for(let i=1;i<this.nodes.length;i++){
    const curr=this.nodes[i],prev=this.nodes[i-1];d.copy(curr).sub(prev);const L=d.length();d.multiplyScalar(.74*(L-this.length[i])/(L+.0001));curr.addScaledVector(d,i===1?-1:-.66);if(i>1)prev.addScaledVector(d,.34)
    if(i>1){b.copy(this.path[i]).sub(this.path[i-1]).add(prev);curr.lerp(b,.025+.045*stiffness)}
    if(hair)sim.contact(curr,.018);else if(this.layer)sim.lining.intersect(curr,.047)
    const maxMove=(hair?.245+.014*max(0,this.nodes.length-13):.082)*this.freedom*step(0,this.nodes.length*.68,i);d.copy(curr).sub(this.path[i]).clampLength(0,maxMove)
    if(!hair){const normal=b.set(this.path[i].x,0,this.path[i].z).normalize();d.addScaledVector(normal,max(0,-.018-d.dot(normal)))}
    curr.copy(this.path[i]).add(d);this.delta[i].copy(d)
   }
  }
 }
}
