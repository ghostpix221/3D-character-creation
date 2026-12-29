import {clamp,max,min} from '../math'
import type {Rig} from '../human'
import {skinWorld,type ClothNet,type SkinMap} from './panels'
import {LapBarrier} from './lap'

// Compact bins for points in metre space. Stamp instead of clearing half a
// million slots each substep. The exact squared-distance test rejects aliases.
const size=1<<18,mask=size-1
const offsets=Int32Array.from(Array.from({length:27},(_,k)=>k%3-1+128*(Math.floor(k/3)%3-1)+16384*(Math.floor(k/9)-1)))
const hash=(x:number,y:number,z:number)=>Math.floor(x)+128*Math.floor(y)+16384*Math.floor(z)
class Bins {
  stamp=new Uint32Array(size);first=new Int32Array(size);next:Int32Array;now=0
  constructor(n:number){this.next=new Int32Array(n)}
  add(id:number,key:number){const k=key&mask;this.next[id]=this.stamp[k]===this.now?this.first[k]:-1;this.stamp[k]=this.now;this.first[k]=id}
}

// Use the original, unmasked subdivision cage. Its outer points are on the
// fitted skin, including the breast, abdomen, seat and shoulder contours. A
// centre surfel on wider quads fills the much longer thigh and shin faces.
export class BodyField {
  private map:SkinMap;private quads:Int32Array;private centers:Uint8Array
  private vertices:number[]=[]
  private next:Float32Array;private last:Float32Array;private ready=false
  private bins:Bins
  readonly lowerBody:number[]=[]
  pos:Float32Array;normal:Float32Array;move:Float32Array
  constructor(private r:Rig){
    const {t}=r,attr=r.body!.geometry.attributes,ids:number[]=[],weights:number[]=[],q:number[]=[],faces:number[]=[],middle:number[]=[]
    const lookup=new Map<number,number>()
    const add=(i:number)=>{
      const id=t.links[4*i],prior=lookup.get(id);if(prior!==undefined)return prior
      const k=q.length;lookup.set(id,k)
      this.vertices.push(3*i)
      q.push(attr.position.getX(i),attr.position.getY(i),attr.position.getZ(i))
      // A width cutoff incorrectly discards the outer thigh on a wider rig.
      // Select the pelvis and legs by anatomy so lowered hands stay outside.
      const region=t.reg[id]
      if((region===2||region===3||region>=7)&&q[k+1]<.4*r.h)this.lowerBody.push(k)
      for(let j=0;j<4;j++){ids.push(attr.skinIndex.array[4*i+j]*16);weights.push(attr.skinWeight.array[4*i+j])}
      return k
    }
    let count=0
    for(let i=0;i<t.index.length;i+=24){
      const v=t.index[i],region=t.reg[t.links[v*4]]
      if(!region||region===9&&attr.position.getY(v)<r.ankle.y-.28||region===6&&Math.abs(attr.position.getX(v))>r.at('wrist_L').x+.31)continue
      const a=add(v),b=add(t.index[i+6]),c=add(t.index[i+12]),d=add(t.index[i+18]);faces.push(a,b,c,d)
      const wide=((q[a]-q[c])**2+(q[a+1]-q[c+1])**2+(q[a+2]-q[c+2])**2)*r.scale**2>.00093
      middle.push(+wide);if(wide)count++
    }
    this.map={rest:new Float32Array(q),ids:new Uint16Array(ids),weights:new Float32Array(weights)}
    this.quads=new Int32Array(faces);this.centers=new Uint8Array(middle)
    const n=q.length+count*3
    this.next=new Float32Array(q.length);this.last=new Float32Array(q.length)
    this.pos=new Float32Array(n);this.normal=new Float32Array(n);this.move=new Float32Array(n);this.bins=new Bins(n)
  }
  capture(n:number){
    const {last,next,move,quads,centers,normal}=this
    // Refresh the material points before skinning so contact velocities
    // include both the skeleton and the deforming tissue beneath the cloth.
    const p=this.r.body!.geometry.attributes.position.array,q=this.map.rest
    for(let i=0,k=0;i<this.vertices.length;i++,k+=3){
      const v=this.vertices[i];q[k]=p[v];q[k+1]=p[v+1];q[k+2]=p[v+2]
    }
    last.set(next);skinWorld(this.r,this.map,next)
    if(!this.ready){last.set(next);this.ready=true}
    for(let i=0;i<last.length;i++)move[i]=(next[i]-last[i])/n
    // Recompute geometric normals on the actually posed cage, not rigid capsules.
    normal.fill(0);let k=next.length
    for(let i=0;i<quads.length;i+=4){
      const a=quads[i],b=quads[i+1],c=quads[i+2],d=quads[i+3]
      const x=next[c]-next[a],y=next[c+1]-next[a+1],z=next[c+2]-next[a+2]
      const u=next[d]-next[b],v=next[d+1]-next[b+1],w=next[d+2]-next[b+2]
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
      for(let j=i;j<i+4;j++){const l=quads[j];normal[l]+=nx;normal[l+1]+=ny;normal[l+2]+=nz}
      if(centers[i/4]){
        normal[k]=nx;normal[k+1]=ny;normal[k+2]=nz
        for(let j=0;j<3;j++)move[k+j]=.25*(move[a+j]+move[b+j]+move[c+j]+move[d+j])
        k+=3
      }
    }
    for(let j=0;j<normal.length;j+=3){
      const len=1/Math.sqrt(normal[j]**2+normal[j+1]**2+normal[j+2]**2+1e-22)
      normal[j]*=len;normal[j+1]*=len;normal[j+2]*=len
    }
  }
  raster(f:number){
    const {pos,normal,last,next,quads,centers,bins}=this
    for(let i=0;i<last.length;i++)pos[i]=last[i]+(next[i]-last[i])*f
    let k=last.length
    for(let i=0;i<quads.length;i+=4)if(centers[i/4]){
      const a=quads[i],b=quads[i+1],c=quads[i+2],d=quads[i+3]
      for(let j=0;j<3;j++)pos[k++]=(pos[a+j]+pos[b+j]+pos[c+j]+pos[d+j])*.25
    }
    bins.now++
    for(let i=0;i<pos.length;i+=3)if(normal[i]||normal[i+1]||normal[i+2])bins.add(i,hash(pos[i]*26,pos[i+1]*26,pos[i+2]*26))
  }
  nearest(x:number,y:number,z:number){
    const {pos,bins}=this,key=hash(26*x,26*y,26*z)
    let dist=.00147,best=-1
    for(let n=0;n<27;n++){
      const k=(key+offsets[n])&mask
      if(bins.stamp[k]!==bins.now)continue
      for(let j=bins.first[k];j!==-1;j=bins.next[j]){
        const d=(x-pos[j])**2+(y-pos[j+1])**2+(z-pos[j+2])**2
        if(d<dist){dist=d;best=j}
      }
    }
    return best
  }
  // Slip over a bending joint can change the closest skin patch after the
  // final friction impulse. Keep the best clearance, not the last iterate
  // between two opposing surfaces. A sewn pin has much less travel.
  separate(p:Float32Array,k:number,pin:boolean){
    const {pos:s,normal:n}=this,x0=p[k],y0=p[k+1],z0=p[k+2],limit=pin?.004:.018
    let x=x0,y=y0,z=z0,best=-Infinity,u=0,v=0,w=0
    for(let pass=0;pass<5;pass++){
      const j=this.nearest(x,y,z)
      if(j<0)break
      const a=n[j],b=n[j+1],c=n[j+2],height=(x-s[j])*a+(y-s[j+1])*b+(z-s[j+2])*c
      if(height>best){p[k]=x;p[k+1]=y;p[k+2]=z;best=height}
      if(height>=.00099)break
      // Inside a crease, slide along the first plane rather than pushing
      // back through it to get clear of the second.
      const oppose=min(0,a*u+b*v+c*w),delta=min(limit,.001-height)/max(.04,1-oppose*oppose)
      x+=(a-oppose*u)*delta;y+=(b-oppose*v)*delta;z+=(c-oppose*w)*delta
      u=a;v=b;w=c
      if((x-x0)**2+(y-y0)**2+(z-z0)**2>limit*limit)break
    }
  }
}

export type ContactProps={inv:Float32Array;gap:Float32Array;radius:Float32Array;friction:Float32Array;rank:Uint8Array}
export class Contacts {
  body:BodyField
  readonly lap?:LapBarrier
  private bins:Bins;private nearest:Int32Array;private lower:Int32Array
  private pressure:Float32Array;private clothNormals:Float32Array;private bindNormals:Float32Array
  private pairs=new Int32Array(2048);private pairLength=0
  bodyHits=0;selfHits=0;layerHits=0
  constructor(private r:Rig,private net:ClothNet,private prop:ContactProps){
    const n=net.knots.length;this.body=new BodyField(r);this.bins=new Bins(n)
    if(net.knots.some(k=>k.skirt>0))this.lap=new LapBarrier(r,net,this.body.lowerBody,prop.inv)
    this.nearest=new Int32Array(n);this.lower=new Int32Array(n);this.pressure=new Float32Array(n)
    this.bindNormals=new Float32Array(3*n);this.clothNormals=new Float32Array(3*n)
    net.knots.forEach(({piece,vertex},i)=>{
      const a=net.charts[piece][0].face.geo.attributes.normal
      this.bindNormals[3*i]=a.getX(vertex);this.bindNormals[3*i+1]=a.getY(vertex);this.bindNormals[3*i+2]=a.getZ(vertex)
    })
  }
  frame(n:number,inverse:Float32Array){
    this.body.capture(n);this.bodyHits=this.selfHits=this.layerHits=0
    if(this.net.charts.length<2)return
    const q=this.bindNormals,p=this.clothNormals,m=inverse
    for(let k=0;k<p.length;k+=3){
      const t=k*3,x=q[k],y=q[k+1],z=q[k+2]
      const a=m[t]*x+m[t+3]*y+m[t+6]*z,b=m[t+1]*x+m[t+4]*y+m[t+7]*z,c=m[t+2]*x+m[t+5]*y+m[t+8]*z
      const s=1/Math.sqrt(a*a+b*b+c*c+1e-12);p[k]=a*s;p[k+1]=b*s;p[k+2]=c*s
    }
  }
  prepare(p:Float32Array,f:number){
    const {body,bins,net,prop,nearest,lower,pressure,clothNormals:n}=this,{radius,rank,inv}=prop
    body.raster(f);bins.now++;this.pairLength=0;pressure.fill(0);lower.fill(-1)
    if(this.lap){this.lap.raster(body.pos);this.lap.solve(p,prop.gap,false)}
    const scale2=this.r.scale**2,rest=net.rest
    for(let i=0,k=0;i<inv.length;i++,k+=3){
      const x=p[k],y=p[k+1],z=p[k+2]
      nearest[i]=inv[i]?body.nearest(x,y,z):-1
      bins.add(i,hash(38*x,38*y,38*z))
    }
    for(let i=0,k=0;i<inv.length;i++,k+=3){
      const x=p[k],y=p[k+1],z=p[k+2],key=hash(38*x,38*y,38*z)
      let best=.000665
      for(let b=0;b<27;b++){
        const cell=(key+offsets[b])&mask
        if(bins.stamp[cell]!==bins.now)continue
        for(let j=bins.first[cell];j>=0;j=bins.next[j]){
          if(j>=i&&rank[j]>=rank[i])continue
          const l=3*j,d=(x-p[l])**2+(y-p[l+1])**2+(z-p[l+2])**2
          if(rank[i]!==rank[j]&&n[k]*n[l]+n[k+1]*n[l+1]+n[k+2]*n[l+2]>.15){
            if(rank[j]<rank[i]&&d<best){best=d;lower[i]=j}
            continue
          }
          const gap=radius[i]+radius[j]
          if(j>=i||d>gap*gap*1.33||!inv[i]&&!inv[j])continue
          if(rank[i]===rank[j]&&((rest[k]-rest[l])**2+(rest[k+1]-rest[l+1])**2+(rest[k+2]-rest[l+2])**2)*scale2<max(.00041,2.56*gap*gap))continue
          if(this.pairLength>=this.pairs.length){const bigger=new Int32Array(this.pairs.length*2);bigger.set(this.pairs);this.pairs=bigger}
          this.pairs[this.pairLength++]=i;this.pairs[this.pairLength++]=j
        }
      }
    }
  }
  // Unilateral separation: no attraction across the contact gap. Resolve
  // non-neighbours in pairs, then ordered layers and the moving skin.
  solve(p:Float32Array,start:Float32Array,frictionPass:boolean){
    const {pairs,prop,nearest,lower,pressure,clothNormals}=this,{inv,radius,friction,gap}=prop
    for(let k=0;k<this.pairLength;k+=2){
      const a=pairs[k],b=pairs[k+1],i=a*3,j=b*3,d=radius[a]+radius[b]
      const x=p[i]-p[j],y=p[i+1]-p[j+1],z=p[i+2]-p[j+2],l=x*x+y*y+z*z
      if(l>=d*d||l<1e-14)continue
      const dl=.87*(d/Math.sqrt(l)-1)/(inv[a]+inv[b])
      const r=dl*inv[a],s=dl*inv[b]
      p[i]+=x*r;p[i+1]+=y*r;p[i+2]+=z*r;p[j]-=x*s;p[j+1]-=y*s;p[j+2]-=z*s
      if(frictionPass){
        // Tangential impulse at a fold. Only dissipate relative slip, never
        // momentum shared by the two pieces of moving fabric.
        const u=p[i]-start[i]-p[j]+start[j],v=p[i+1]-start[i+1]-p[j+1]+start[j+1],w=p[i+2]-start[i+2]-p[j+2]+start[j+2]
        const dot=(x*u+y*v+z*w)/l,tx=u-dot*x,ty=v-dot*y,tz=w-dot*z
        const drag=min(1/(inv[a]+inv[b]),.5*(friction[a]+friction[b])*dl*Math.sqrt(l/(tx*tx+ty*ty+tz*tz+1e-14)))
        const fa=inv[a]*drag,fb=inv[b]*drag
        p[i]-=fa*tx;p[i+1]-=fa*ty;p[i+2]-=fa*tz;p[j]+=fb*tx;p[j+1]+=fb*ty;p[j+2]+=fb*tz
      }
      this.selfHits++
    }
    const {pos:s,normal:n,move}=this.body
    for(let i=0,k=0;i<inv.length;i++,k+=3){
      if(!inv[i])continue
      const b=lower[i]
      if(b!==-1){
        const l=b*3,x=clothNormals[l],y=clothNormals[l+1],z=clothNormals[l+2]
        const h=(p[k]-p[l])*x+(p[k+1]-p[l+1])*y+(p[k+2]-p[l+2])*z
        const push=min(.012,.39*(gap[i]+gap[b])+.0023-h)
        if(push>0){
          const w=frictionPass?.27*friction[i]:0
          p[k]+=x*push+w*(p[l]-start[l]-p[k]+start[k])
          p[k+1]+=y*push+w*(p[l+1]-start[l+1]-p[k+1]+start[k+1])
          p[k+2]+=z*push+w*(p[l+2]-start[l+2]-p[k+2]+start[k+2]);this.layerHits++
        }
      }
      // Stretch projection may carry the vertex around a kneecap or across a
      // hash cell. Re-query the posed surface at the end of the substep.
      const j=frictionPass?this.body.nearest(p[k],p[k+1],p[k+2]):nearest[i]
      if(j>=0){
        const x=n[j],y=n[j+1],z=n[j+2]
        const h=(p[k]-s[j])*x+(p[k+1]-s[j+1])*y+(p[k+2]-s[j+2])*z
        if(h<gap[i]){
          const force=min(frictionPass?.021:.013,gap[i]-h)
          p[k]+=x*force;p[k+1]+=y*force;p[k+2]+=z*force
          pressure[i]+=force;this.bodyHits++
        }
        if(frictionPass&&pressure[i]){
          const a=p[k]-start[k]-move[j],b=p[k+1]-start[k+1]-move[j+1],c=p[k+2]-start[k+2]-move[j+2]
          const dot=a*x+b*y+c*z,u=a-dot*x,v=b-dot*y,w=c-dot*z
          const drag=clamp(friction[i]*pressure[i]/Math.sqrt(u*u+v*v+w*w+1e-12))
          p[k]-=u*drag;p[k+1]-=v*drag;p[k+2]-=w*drag
        }
      }
      if(p[k+1]<gap[i]){
        // Static friction may stop slip but must never reverse velocity.
        const slip=Math.hypot(start[k]-p[k],start[k+2]-p[k+2])
        const drag=min(1,friction[i]*(gap[i]-p[k+1])/(slip+1e-12))
        p[k+1]=gap[i];p[k]+=(start[k]-p[k])*drag;p[k+2]+=(start[k+2]-p[k+2])*drag
      }
    }
    this.lap?.solve(p,gap,frictionPass)
    if(frictionPass&&this.r.tissue)for(let i=0;i<inv.length;i++){
      if(!inv[i]||pressure[i]>0)this.body.separate(p,3*i,!inv[i])
    }
  }
}
