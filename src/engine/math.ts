import * as T from 'three'
import {setPreviewIndex} from './lod'
export const V=T.Vector3, C=T.Color, Q=T.Quaternion, PI=Math.PI, TAU=PI*2
export type Vec=T.Vector3
export const {sin,cos,abs,sqrt,pow,max,min,exp,atan2}=Math
export const clamp=(n:number,a=0,b=1)=>min(b,max(a,n))
export const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
export const step=(a:number,b:number,v:number)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
export const bell=(t:number)=>exp(-t*t)
export const rand=(seed:number)=>()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
export const sideName=(s:number)=>s>0?'_L':'_R'
export function spline(pts:Vec[],t:number){const k=clamp(t)*(pts.length-1),i=min(Math.floor(k),pts.length-2),u=k-i,v=u*u,w=v*u;return pts[i].clone().multiplyScalar(1-2.5*v+1.5*w).addScaledVector(pts[i+1],.5*u+2*v-1.5*w).addScaledVector(pts[max(i-1,0)],-.5*u+v-.5*w).addScaledVector(pts[min(i+2,pts.length-1)],-.5*v+.5*w)}
export type Weights=number|number[]
export class Surface {
 p:number[]=[]; c:number[]=[]; uv:number[]=[]; idx:number[]=[]; ids:number[]=[]; sw:number[]=[]; fast:number[]=[]
 get length(){return this.p.length/3}
 add(v:Vec,x:number,y:number,col:T.Color|number=1,bone:Weights=0){const n=this.length;this.p.push(v.x,v.y,v.z);this.uv.push(x,y);if(typeof col==='number')this.c.push(col,col,col);else this.c.push(col.r,col.g,col.b)
   if(typeof bone==='number'){this.ids.push(bone,0,0,0);this.sw.push(1,0,0,0)}else{const sum=(bone[1]||0)+(bone[3]||0)+(bone[5]||0)+(bone[7]||0)||1;for(let i=0;i<8;i+=2){this.ids.push(bone[i]||0);this.sw.push((bone[i+1]||0)/sum)}}return n}
 quad(a:number,b:number,c:number,d:number,flip=false){ if(flip)this.idx.push(a,d,b,b,d,c);else this.idx.push(a,b,d,b,c,d) }
 coarse(a:number,b:number,c:number,d:number,flip=false){ if(flip)this.fast.push(a,d,b,b,d,c);else this.fast.push(a,b,d,b,c,d) }
 grid(w:number,h:number,fn:(u:number,v:number)=>void,flip=false){ const a=this.length;for(let j=0;j<=h;j++)for(let i=0;i<=w;i++) {fn(i/w,j/h);const b=a+j*(w+1)+i;if(i*j)this.quad(b-w-2,b-w-1,b,b-1,flip)}
  const dx=w<13?1:w>30?3:2,dy=h<13?1:h>40?3:2
  for(let j=0;j<h;j+=dy)for(let i=0;i<w;i+=dx){const v=a+j*(w+1)+i,x=min(w-i,dx),y=(w+1)*min(h-j,dy);this.coarse(v,v+x,v+x+y,v+y,flip)}
 }
 thread(path:Vec[],radius:number|((f:number)=>number),shade:T.Color|number,bind:Weights|((p:Vec)=>Weights),sides=5){let normal=new V(0,0,1);let dist=0
   for(let j=0;j<path.length;j++){
     const pos=path[j],q=j/(path.length-1),tan=path[min(j+1,path.length-1)].clone().sub(path[max(j-1,0)]).normalize();if(abs(normal.dot(tan))>.98)normal.set(1,0,0);const across=new V().crossVectors(tan,normal).normalize();normal=new V().crossVectors(across,tan).normalize();const size=typeof radius==='number'?radius:radius(q);const b=typeof bind==='function'?bind(pos):bind
     if(j)dist+=pos.distanceTo(path[j-1]);const m=this.length
     for(let k=0;k<sides;k++){const a=TAU*k/sides,v=pos.clone().addScaledVector(normal,cos(a)*size).addScaledVector(across,sin(a)*size);this.add(v,k/sides,dist,shade,b)}
     if(j)for(let k=0;k<sides;k++){const l=(k+1)%sides;this.quad(m+k-sides,m+l-sides,m+l,m+k)}
     if(j&&(j%2===0||j===path.length-1))for(let k=0;k<sides;k+=sides>5?2:1){const l=(k+(sides>5?2:1))>=sides?0:k+(sides>5?2:1),n=m-sides*(j%2===0?2:1);this.coarse(n+k,n+l,m+l,m+k)}
   }
 }
 geometry(){const g=new T.BufferGeometry();g.setIndex(this.idx);g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.ids,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(this.sw,4));g.computeVertexNormals();setPreviewIndex(g,this.fast);return g}
}
