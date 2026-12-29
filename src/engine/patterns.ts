import {V,max,min,abs,clamp,lerp,sin,cos,PI,step,bell,type Vec} from './math'
import type {Rig} from './human'
// A measuring table made by intersecting the bind cage with horizontal planes. It is
// independent of UV layout: the cutter uses its silhouette and arc lengths, not body triangles.
export class Section {
 front:Vec[]=[];back:Vec[]=[];w=0;lo=20;hi=-20;inner:number
 constructor(pts:Vec[]){
  const sorted=pts.sort((a,b)=>a.x-b.x);this.inner=sorted[0].x;for(const p of sorted){this.w=max(this.w,p.x);this.lo=min(this.lo,p.z);this.hi=max(this.hi,p.z)}
  for(const s of [-1,1]){const edge=s>0?this.front:this.back
   for(const b of sorted){while(edge.length>1){const x=edge[edge.length-2],a=edge[edge.length-1];if(((a.x-x.x)*(b.z-a.z)-(a.z-x.z)*(b.x-a.x))*s<0)break;edge.pop()}edge.push(b)}
  }
 }
 at(x:number,side:number){const list=side>0?this.front:this.back
  for(let j=1;j<list.length;j++)if(list[j].x>=x){const a=list[j-1],b=list[j];return lerp(a.z,b.z,clamp((x-a.x)/max(.000001,b.x-a.x)))}return list.at(-1)?.z??0
 }
}
export class Tailor {
 table:Section[]=[];minY=-1.8;stride=.065;pit:number;waist:number;shoulder:number;chest:number
 shoulderSlices:Section[]=[];legSlices:Section[]=[];fork=0
 private sleeveRadii=new Float32Array(25)
 private gradeArm:number
 constructor(public r:Rig){const {positions:p,t}=r;this.shoulder=r.h;this.pit=r.h-1.04;this.waist=r.h*.349;this.chest=r.h-.99
  // At expanded sizes the circumference depends on several overlapping
  // morphs. Measure the actual arm along its two bones, before garment ease.
  const a=r.p.shape
  this.gradeArm=step(86,151,max(a.biceps??50,a.muscle,a.arms??50,a.armLength??50,a.weight*.81))
  if(this.gradeArm){
   const shoulder=r.shoulder,elbow=r.at('lowerarm01_L'),upper=elbow.clone().sub(shoulder),lower=r.at('wrist_L').clone().sub(elbow)
   for(let i=0;i<t.head.n;i++){
    if(p[i].x<0||t.reg[i]!==4&&t.reg[i]!==5)continue
    const top=t.reg[i]===4,bone=top?upper:lower,q=p[i].clone().sub(top?shoulder:elbow)
    const u=q.dot(bone)/bone.lengthSq(),v=top?.52*u:.52+.48*u
    if(v<.095||v>1)continue
    const radius=q.addScaledVector(bone,-u).length()
    for(let j=0;j<=24;j++)this.sleeveRadii[j]=max(this.sleeveRadii[j],radius*bell((v-j/24)/.182))
   }
  }
  // Keep the medial thigh contours separate instead of spanning both legs with the pelvic hull.
  this.minY-=this.stride*Math.ceil((this.minY-r.ankle.y+.18)/this.stride)
  const input:Vec[][]=Array.from({length:Math.ceil((r.h+1.2-this.minY)/this.stride)},()=>[])
  const shoulderInput:Vec[][]=Array.from({length:max(58,Math.ceil(r.shoulder.x/.044)+3)},()=>[])
  for(let k=0;k<t.faces.length;k++){
    const i=t.faces[k],reg=t.reg[i],a=p[i],b=p[t.faces[(k&~3)+(k+1)%4]]
    if([1,2,4].includes(reg)&&a.y>r.h-1.65&&a.y<r.h+1.25){
     for(let j=max(0,Math.ceil(min(a.x,b.x)/.044));j<shoulderInput.length&&j*.044<max(a.x,b.x);j++){
       const u=(j*.044-a.x)/(b.x-a.x)
       shoulderInput[j].push(new V(lerp(a.z,b.z,u)-r.shoulder.z,0,lerp(a.y,b.y,u)-r.h+.64))
     }
    }
    if(![1,2,3,7,8,9].includes(reg)||a.x<-.01)continue
    if(reg===2&&abs(a.x)<.006)this.fork=min(this.fork,a.y)
    for(let j=max(0,Math.ceil((min(a.y,b.y)-this.minY)/this.stride));j<input.length&&this.minY+j*this.stride<max(a.y,b.y);j++){
     const q=a.clone().lerp(b,(this.minY+j*this.stride-a.y)/(b.y-a.y));input[j].push(q,new V(-q.x,q.y,q.z))
    }
  }
  for(const pts of input){
   this.table.push(pts.length>1?new Section(pts):this.table.at(-1)!)
   const half=pts.filter(q=>q.x>=0)
   this.legSlices.push(half.length>1?new Section(half):this.legSlices.at(-1)!)
  }
  for(const pts of shoulderInput)this.shoulderSlices.push(pts.length>2?new Section(pts):this.shoulderSlices.at(-1)!)
 }
 sleeve(f:number,base:number){
  const u=24*clamp(f),i=min(23,Math.floor(u)),r=this.sleeveRadii
  const measured=lerp(r[i],r[i+1],u-i)+.044
  return base+max(0,measured-base)*this.gradeArm*step(.056,.21,f)
 }
 // Ray distance along the front, crown and back of a shoulder section, in the sagittal plane.
 girth(x:number,angle:number,side:number){
  const u=clamp(x/.044,0,this.shoulderSlices.length-1.001),idx=Math.floor(u),a=side*cos(angle),b=sin(angle)
  const measure=(p:Section)=>{let r=0
   for(const list of [p.front,p.back])for(let j=1;j<list.length;j++){
    const l=list[j-1],m=list[j],t0=a*l.z-b*l.x,t1=a*m.z-b*m.x
    if(t0*t1>0||abs(t1-t0)<1e-5)continue
    r=max(r,lerp(l.x*a+l.z*b,m.x*a+m.z*b,t0/(t0-t1)))
   }
   return r||.66
  }
  return lerp(measure(this.shoulderSlices[idx]),measure(this.shoulderSlices[idx+1]),u-idx)
 }
 sample(y:number){const v=clamp((y-this.minY)/this.stride,0,this.table.length-1.0001),i=Math.floor(v);const a=this.table[i],b=this.table[i+1],s=v-i,w=lerp(a.w,b.w,s)
  // Interpolate at matching fractions of each section, so both edges land on the same seam.
  return {w,top:lerp(a.hi,b.hi,s),bottom:lerp(a.lo,b.lo,s),at:(x:number,f:number)=>lerp(a.at(x/w*a.w,f),b.at(x/w*b.w,f),s)}
 }
 bodice(u:number,y:number,s:number,f:number,ease:number){const section=this.sample(y),a=u*PI/2,e=sin(a),w=section.w
  const flank=(section.top+section.bottom+f*(section.top-section.bottom)*cos(a))*.5
  const z=lerp(section.at(w*e,f),flank,u**5)
  return new V(s*(w+ease)*e,y,z+f*ease*cos(a))}
 hip(u:number,y:number,s:number,f:number,ease:number){const sec=this.sample(y),w=sec.w,r=(sec.top-sec.bottom)*.5,center=sec.top-r,a=u*PI*.5,shape=sin(a);return new V(s*(w+ease)*shape,y,lerp(center+f*r*cos(a),sec.at(w*shape,f),.43)+f*cos(a)*ease)}
 leg(y:number){
  const v=clamp((max(y,this.r.ankle.y+.09)-this.minY)/this.stride,0,this.legSlices.length-1.0001),i=Math.floor(v),f=v-i
  const a=this.legSlices[i],b=this.legSlices[i+1]
  return {inner:lerp(a.inner,b.inner,f),outer:lerp(a.w,b.w,f),lo:lerp(a.lo,b.lo,f),hi:lerp(a.hi,b.hi,f),
   at:(u:number,side:number)=>lerp(a.at(lerp(a.inner,a.w,u),side),b.at(lerp(b.inner,b.w,u),side),f)}
 }
}
