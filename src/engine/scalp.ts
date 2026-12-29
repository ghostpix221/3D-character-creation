import {V,TAU,PI,clamp,cos,sin,abs,max,min,step,lerp,type Vec,type Weights} from './math'
import type {Rig} from './human'
import {soften} from '../ranges'

const cols=160,rows=76,low=-1.15,dy=(PI*.5-low)/rows,dx=TAU/cols
export const polar=(theta:number,phi:number)=>new V(sin(theta)*cos(phi),sin(phi),cos(theta)*cos(phi))
const dirs=Array.from({length:(rows+1)*cols},(_,i)=>polar(i%cols*dx,low+Math.floor(i/cols)*dy))
let cached:{key:string;field:Float32Array}|undefined

// Rasterise the *smoothed* skin into an ellipsoidal depth field. Taking the
// first intersection from inside the skull keeps the cap behind the ears.
function measure(r:Rig){
 const key=JSON.stringify([r.p.male,r.p.shape]);if(cached?.key===key)return cached.field
 const h=r.skull,geo=r.body!.geometry,p=geo.attributes.position,idx=geo.index!.array
 const samples=new Float32Array(dirs.length).fill(2),points:Vec[]=[],lon:number[]=[],lat:number[]=[]
 for(let i=0;i<p.count;i++){
  if(p.getY(i)<h.y-h.ry*1.27||abs(p.getX(i))>h.rx*1.37)continue
  const q=points[i]=new V(p.getX(i)/h.rx,(p.getY(i)-h.y)/h.ry,(p.getZ(i)-h.z)/h.rz)
  lon[i]=Math.atan2(q.x,q.z)/dx;lat[i]=(Math.atan2(q.y,Math.hypot(q.x,q.z))-low)/dy
 }
 const ab=new V(),bc=new V(),ca=new V(),n=new V()
 for(let k=0;k<idx.length;k+=3){
  const i=idx[k],j=idx[k+1],l=idx[k+2],a=points[i],b=points[j],c=points[l]
  if(!a||!b||!c||a.z>.4&&a.y<-.44)continue
  const top=max(lat[i],lat[j],lat[l]),bottom=max(0,Math.floor(min(lat[i],lat[j],lat[l]))-1)
  const upper=top>rows-6?rows:min(rows,Math.ceil(top)+1)
  let A=lon[i],B=lon[j],D=lon[l]
  if(max(A,B,D)-min(A,B,D)>cols*.5){if(A<0)A+=cols;if(B<0)B+=cols;if(D<0)D+=cols}
  const start=top>rows-6?0:Math.floor(min(A,B,D))-1,end=top>rows-6?cols-1:Math.ceil(max(A,B,D))+1
  ab.crossVectors(a,b);bc.crossVectors(b,c);ca.crossVectors(c,a);n.copy(ab).add(bc).add(ca)
  const det=a.dot(bc),s=det<0?-1:1
  for(let y=bottom;y<=upper;y++)for(let x=start;x<=end;x++){
   const at=y*cols+(x+cols)%cols,v=dirs[at]
   if(s*ab.dot(v)<-1e-7||s*bc.dot(v)<-1e-7||s*ca.dot(v)<-1e-7)continue
   const distance=det/n.dot(v)
   if(distance>.62&&distance<samples[at])samples[at]=distance
  }
 }
 for(let pass=0;pass<3;pass++){
  const prev=samples.slice()
  for(let i=0;i<prev.length;i++){
   const x=i%cols,l=i+(x? -1:cols-1),q=i+(x===cols-1?1-cols:1)
   let sum=0,w=0
   for(const j of [l,q,i-cols,i+cols])if(prev[j]<1.55){sum+=prev[j];w++}
   if(w)samples[i]=prev[i]>1.55?sum/w:lerp(prev[i],sum/w,.24)
  }
 }
 for(let i=0;i<samples.length;i++)if(!(samples[i]<1.55))samples[i]=1
 cached={key,field:samples};return samples
}

export class Scalp {
 readonly h;readonly center;private field;readonly part;readonly partLine
 constructor(private r:Rig){
  this.h=r.skull;this.center=new V(0,this.h.y,this.h.z);this.field=measure(r)
  const shift=((r.p.hair.values.parting??50)-50)*.0093
  this.part=Math.sign(shift)*soften(abs(shift),.422,.855)
  this.partLine=this.line(Math.asin(this.part/.86))
 }
 // Front peak, recessions, temporal points, sideburn, auricular notch, nape.
 line(theta:number){
  const a=abs(Math.atan2(sin(theta),cos(theta))),user=soften(((this.r.p.hair.values.hairline??50)-50)*.0028,-.243,-.366)
  const front=.534+user+.031*step(.02,.49,a)-.101*step(.57,.976,a)-.201*step(.839,1.215,a)-.071*step(1.18,1.355,a)
  const side=.14-.318*step(1.221,1.426,a)+.282*step(1.424,1.655,a)-.103*step(1.68,1.968,a)-.568*step(1.94,2.232,a)
  const rear=-.571-.217*step(2.15,2.84,a)-.019*cos(9*a)+user*.63
  return lerp(lerp(front,side,step(1.166,1.372,a)),rear,step(2.17,2.31,a))+.006*sin(theta*14+.52)+.003*sin(theta*33-.36)
 }
 dir(theta:number,v:number){return polar(theta,lerp(this.line(theta),PI*.5,v))}
 normal(d:Vec){const h=this.h;return new V(d.x/h.rx,d.y/h.ry,d.z/h.rz).normalize()}
 point(d:Vec,lift=0){
  const h=this.h,x=(Math.atan2(d.x,d.z)/dx+cols)%cols,y=clamp((Math.asin(clamp(d.y,-1,1))-low)/dy,0,rows-.0001)
  const i=Math.floor(x),j=Math.floor(y),a=j*cols+i,b=a+(i===cols-1?1-cols:1),p=this.field
  const scale=lerp(lerp(p[a],p[b],x-i),lerp(p[a+cols],p[b+cols],x-i),y-j)
  return new V(d.x*h.rx*scale,h.y+d.y*h.ry*scale,h.z+d.z*h.rz*scale).addScaledVector(this.normal(d),lift)
 }
 at(theta:number,v:number,lift=0){return this.point(this.dir(theta,v),lift)}
 // Only the nape has appreciable neck influence. Keeping roots fixed to the
 // head elsewhere lets its rotation drive the entire crown as one unit.
 bind=(q:Vec):Weights=>{
  const id=this.r.id,h=this.h,drop=h.y-q.y
  // Do not swing the entire train around the cervical pivot when looking
  // down. Hand the long sections to the torso and then the pelvis.
  if(q.y<1.15){const w=step(1.15,-2.38,q.y);return [id.head,.026*(1-w),id.spine01,.974*(1-w),id.root,w]}
  const neck=step(.142,.83,drop)*step(-.22,-.5,q.z-h.z)*step(.81,.52,abs(q.x))*.88
  const torso=step(.73,2.08,drop)*.974
  return neck||torso?[id.head,(1-neck)*(1-torso),id.neck02,neck*(1-torso),id.spine01,torso]:id.head
 }
}
