import * as T from 'three'
import {V,C,Surface,abs,cos,sin,TAU,rand,spline,step,lerp,max,min,type Vec} from './math'
import {solid, irisTexture} from './materials'
import type {Rig} from './human'
import {soften,triple} from '../ranges'
export function face(r:Rig){const {p,t}=r,random=rand(619);const hair=new Surface(),brows=new Surface(),water=new Surface(),eyes=new Surface(),catchlight=new Surface(),spots=new Surface(),head=r.id.head,iris=irisTexture(p),params=p.shape
 const faceTriangles:number[]=[]
 for(let i=0;i<t.faces.length;i+=4){const [a,b,c,d]=t.faces.subarray(i,i+4);const v=r.positions[a];if(t.reg[a]===0&&v.z>r.eye.z-.28&&v.y>r.eye.y-.68)faceTriangles.push(a,b,c,a,c,d)}
 const cast=(x:number,y:number)=>{
  let z=-10;for(let j=0;j<faceTriangles.length;j+=3){const a=r.positions[faceTriangles[j]],b=r.positions[faceTriangles[j+1]],c=r.positions[faceTriangles[j+2]];if((x-a.x)*(x-b.x)>0&&(x-a.x)*(x-c.x)>0)continue
  const d=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(abs(d)<.000001)continue;const l=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/d,m=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/d;if(l>=0&&m>=0&&l+m<=1)z=max(z,l*a.z+m*b.z+(1-l-m)*c.z)}return z
 }
 for(const side of [1,-1]){
  const lid=t.head.lids[side===1?0:1].map(i=>r.positions[i]), top=lid.slice(0,12),bottom=[...lid.slice(11),lid[0]],o=lid[4].clone().lerp(lid[18],.387);o.x=side*(abs(lid[0].x)+abs(lid[10].x))*.5;o.z=lid[4].z-.008
  function globe(x:number,y:number){const u=x-o.x,v=y-o.y;return o.z-u*side*.104-2.95*u*u-3*v*v}
  const eyelid=(line:Vec[],x:number)=>{let best=line[0];for(let j=1;j<line.length;j++){
    const a=line[j-1],b=line[j];if((x-a.x)*(x-b.x)<=0&&abs(a.x-b.x)>.0001)return lerp(a.y,b.y,(x-a.x)/(b.x-a.x));if(abs(b.x-x)<abs(best.x-x))best=b
  }return best.y}
  eyes.grid(36,15,(i,j)=>{const x=lerp(lid[0].x-side*.009,lid[10].x+side*.005,i),y=lerp(eyelid(bottom,x)-.006,eyelid(top,x)+.006,j);const pos=new V(x,y,globe(x,y));const light=step(.03,.39,i)*step(.98,.73,i)*step(1,.54,j)
    eyes.add(pos,(x-o.x)/.262+.5,(y-o.y)/.262+.5,.24+.59*light,head)},side<0)
  for(const [xx,yy,size]of [[-.017,.015,.009],[.023,.009,.0035]]){ const x=o.x+xx,y=min(eyelid(top,x)-.009,o.y+yy);catchlight.grid(9,1,(u,v)=>{const dx=x+cos(u*TAU)*size*v,dy=y+sin(u*TAU)*size*v;catchlight.add(new V(dx,dy,globe(dx,dy)+.0035),0,0,1,head)}) }
  hair.thread(top.map(q=>q.clone().add(new V(0,.002,.005))),k=>.0017+sin(k*Math.PI)*.007,1,head,5)
  water.thread(bottom.slice(1,13).map(q=>q.clone().add(new V(0,.002,.002))),k=>.001+sin(k*Math.PI)*.0026,1,head,5)
  for(let j=0;j<92;j++){const low=j>=62,a=low?(j-62)/30:j/62,root=spline(low?bottom:top,.17+.77*a),size=triple(params.lash,.021,.00077)*(low?.31:.92)*(.55+.51*random())*sin(Math.PI*(a*.78+.12));const end=root.clone().add(new V(side*(low?1-a:a)*size*.78,(low?-1:1)*size*.65,size*.86));hair.thread([root,root.clone().lerp(end,.5).add(new V(0,-size*.18,size*.32)),end],k=>(.00015+.002*(1-k))*(low?.7:1),1,head,3)}
  const browPath:Vec[]=[]
  const height=soften(soften((params.eyebrows-50)*.0018,-.067,-.109),.09,.212)
  for(let i=0;i<=34;i++){
   const u=i/34,x=side*(abs(o.x)-.157+.432*u),dy=.146+height+sin(Math.PI*u*.955)*.048-.023*u+.008*sin(8*u+3.1)+(params.browAngle-50)*.0018*(u-.5)
   const y=o.y+soften(soften(dy,.131,.094),.326,.422),z=cast(x,y);if(z>0)browPath.push(new V(x,y,z+.008))
  }
  const breadth=(u:number)=>soften(.019+.00073*params.browWeight,.14,.227)*(1-.26*u)*step(1.05,.666,u)*(.23+.77*step(-.02,.13,u))
  if(browPath.length>2){
   brows.grid(30,4,(u,v)=>{const q=spline(browPath,u);q.y+=(v-.5)*breadth(u)*.82;q.z=max(cast(q.x,q.y)+.005,q.z-.004);brows.add(q,u,v,1.2+.38*random(),head)})
   for(let k=0;k<117;k++){const t0=random()*.96,thick=breadth(t0),y0=(random()-.5)*thick;const path=Array.from({length:3},(_,j)=>{const u=j/2,v=spline(browPath,t0+u*(.036+.092*t0));v.y+=y0+(u-.5)*.023*(1-t0);v.z+=random()*.004;return v});brows.thread(path,f=>.0004+.0021*sin((f*.84+.04)*Math.PI),.72+.81*random(),head,3)}
  }
  for(let k=0;k<params.freckles*1.65;k++){const x=side*random()*.53,y=o.y-.11-random()*.18,z=cast(x,y);if(z<0)continue;const radius=.002+random()*.006;spots.grid(5,1,(u,v)=>spots.add(new V(x+v*radius*cos(u*TAU),y+v*radius*sin(u*TAU),z+.004),0,0,.7,head))}
 }
 const eyeMat=new T.MeshPhysicalMaterial({map:iris,vertexColors:true,side:T.DoubleSide,roughness:.37,clearcoat:.92,clearcoatRoughness:.1,ior:1.376});r.mesh('Eyes · sclera, iris and cornea',eyes.geometry(),eyeMat)
 const glare=new T.MeshBasicMaterial({color:'#fffefa',side:T.DoubleSide});r.mesh('Corneal glints',catchlight.geometry(),glare).castShadow=false
 r.mesh('Lashes',hair.geometry(),solid('#211817'));r.mesh('Tear line',water.geometry(),solid('#bc7965',.23));r.mesh('Brows',brows.geometry(),solid(new C(p.hair.root).lerp(new C('#482c20'),.54).getHex()))
 if(spots.length)r.mesh('Freckles',spots.geometry(),solid('#a66347'))
}
