import {V,clamp,min,max,step,sideName,type Vec} from './math'
import {normals} from './curves'
import {skinWorld,type ClothNet,type SkinMap} from './cloth/panels'
import {JoltMotion,unavailable} from './jolt'
import {Booboink,type JiggleSpring} from './booboink'
import type {Rig} from './human'

export const regions=['Chest','Abdomen','Hips','Upper arms','Thighs','Calves'] as const
type Region=typeof regions[number]

// Reduced elastic volumes. Each centre is a landmark on the fitted subdivision
// cage, driven by that point's actual blend of joints, not an animation clock.
export class Volume {
  offset=new V();velocity=new V();previous=new V();transport=new V();local=new V()
  inertia=new V();gain=0
  spring?:JiggleSpring
  limit:number
  constructor(public region:Region,public center:Vec,public axis:Vec,public width:number,public length:number,public frequency:number,public mobility:number){
    this.limit=.27*min(width,length)
  }
  confine(scale:number,clearance:number){
    const limit=this.limit*scale,d=this.offset,v=this.velocity,y=min(limit,clearance-this.previous.y)
    if(d.lengthSq()<=limit*limit&&d.y>=y)return false
    if(d.lengthSq()>limit*limit){
      d.setLength(limit);v.addScaledVector(d,-max(0,v.dot(d))/(limit*limit))
    }
    if(d.y<y){
      d.setY(0).clampLength(0,Math.sqrt(max(0,limit*limit-y*y))).setY(y);v.y=max(0,v.y)
    }
    return true
  }
  // Sparse compact support in the rest pose. Along with translation, keep
  // a radial term to redistribute compression around the moving core. The
  // field and its derivative vanish at the border, including at UV seams.
  bind(p:Float32Array,net?:ClothNet){
    const data:number[]=[],a=this.axis,c=this.center,r=1/this.width**2,l=1/this.length**2-r
    const range=max(this.width,this.length),side=Math.sign(c.x)
    for(let k=0;k<p.length;k+=3){
      const y=p[k+1]-c.y;if(Math.abs(y)>=range)continue
      const x=p[k]-c.x,z=p[k+2]-c.z,s=(a.x*x+a.y*y+a.z*z)*l
      const u=r*x+a.x*s,v=r*y+a.y*s,w=r*z+a.z*s,t=1-x*u-y*v-z*w
      if(t<=0)continue
      const medial=this.region==='Abdomen'?1:step(0,.52,side*p[k])
      // Free skirt panels respond by contact; never glue the hem to a leg.
      const weight=t*t*medial*(net?1-step(0,.55,net.knots[k/3].skirt):1)
      if(weight>1e-6)data.push(k,weight,x,y,z,u,v,w)
    }
    return Float32Array.from(data)
  }
  deform(p:Float32Array,data:Float32Array){
    if(this.spring)return this.spring.deform(p,data)
    const {x,y,z}=this.local
    for(let i=0;i<data.length;i+=8){
      const k=data[i],w=data[i+1],radial=data[i+5]*x+data[i+6]*y+data[i+7]*z
      p[k]+=w*(x+data[i+2]*radial);p[k+1]+=w*(y+data[i+3]*radial);p[k+2]+=w*(z+data[i+4]*radial)
    }
  }
}

// Budget travel once per fit. A very narrow triangle can invert even when
// all three points stay inside their individual travel limits. Bound the
// displacement gradient in its rest tangent plane, including overlaps.
function protectFaces(rest:Float32Array,index:Uint32Array,sites:Volume[],skin:Float32Array[]){
  const mask=new Uint32Array(rest.length/3),zero=new Float32Array(9),limits=sites.map(q=>q.limit)
  const basis=skin.map((data,id)=>{
    const map=new Map<number,Float32Array>()
    for(let i=0;i<data.length;i+=8){
      const vertex=data[i]/3,m=new Float32Array(9)
      // Linear response to the three unit offsets in Volume.deform.
      for(let j=0;j<9;j++)m[j]=data[i+1]*((j%4===0?1:0)+data[i+2+Math.floor(j/3)]*data[i+5+j%3])
      map.set(vertex,m);mask[vertex]|=1<<id
    }
    return map
  })
  const u=new V(),v=new V(),origin=new V()
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2],active=mask[a]|mask[b]|mask[c]
    if(!active)continue
    origin.fromArray(rest,3*a);u.fromArray(rest,3*b).sub(origin);v.fromArray(rest,3*c).sub(origin)
    const A=u.lengthSq(),B=v.lengthSq(),C=u.dot(v)
    let bound=0
    for(let j=0;j<sites.length;j++)if(active&(1<<j)){
      const m=basis[j],p=m.get(a)??zero,q=m.get(b)??zero,r=m.get(c)??zero
      // Row-sum bound on the squared gradient, scaled by the face area squared.
      const gram=(x:number,y:number)=>{
        let sum=0
        for(let k=0;k<9;k+=3){
          const dx=q[k+x]-p[k+x],dy=q[k+y]-p[k+y],ex=r[k+x]-p[k+x],ey=r[k+y]-p[k+y]
          sum+=B*dx*dy+A*ex*ey-C*(dx*ey+ex*dy)
        }
        return Math.abs(sum)
      }
      const xy=gram(0,1),yz=gram(1,2),xz=gram(0,2)
      bound+=sites[j].limit*Math.sqrt(max(gram(0,0)+xy+xz,gram(1,1)+xy+yz,gram(2,2)+xz+yz))
    }
    const safe=.88*Math.sqrt(max(1e-18,A*B-C*C))
    if(bound>safe)for(let j=0;j<sites.length;j++)if(active&(1<<j))limits[j]=min(limits[j],sites[j].limit*safe/bound)
  }
  sites.forEach((q,i)=>q.limit=limits[i])
}

// Sweeping limbs can press a soft region inward. Project only the contact
// normal and remove closing speed, leaving tangential motion unconstrained.
export class Capsule {
  start=new V();line=new V();normal=new V()
  constructor(public first:string,public last:string,public radius:number,public side:number,public part:'arm'|'leg'|'trunk'){}
  pose(r:Rig){
    this.start.setFromMatrixPosition(r.b(this.first).matrixWorld)
    this.line.setFromMatrixPosition(r.b(this.last).matrixWorld).sub(this.start)
  }
  solve(q:Volume,anchor:Vec,scale:number){
    const arm=q.region==='Upper arms',leg=q.region==='Thighs'||q.region==='Calves'||q.region==='Hips'
    if(this.part==='trunk'?!arm&&!leg:this.side===Math.sign(q.center.x)&&(this.part==='arm'?arm:leg))return
    const n=this.normal.subVectors(anchor,this.start),axis=this.line
    n.addScaledVector(axis,-clamp(n.dot(axis)/max(1e-12,axis.lengthSq())))
    const distance=n.length(),limit=q.limit*scale,gap=distance-this.radius*scale-.001
    if(distance<1e-6||gap>=limit)return
    n.multiplyScalar(1/distance)
    const normal=n.dot(q.offset),required=min(limit,-gap)
    if(normal<required){
      // Reserve room for the contact normal before clamping tangential travel.
      q.offset.addScaledVector(n,-normal).clampLength(0,Math.sqrt(max(0,limit*limit-required*required))).addScaledVector(n,required)
      q.velocity.addScaledVector(n,-min(0,n.dot(q.velocity)))
    }
  }
}

export class SoftTissue {
  readonly rest:Float32Array
  private restNormals:Float32Array
  private sites:Volume[]=[];private capsules:Capsule[]=[]
  private probes:SkinMap;private world:Float32Array;private inverse:Float32Array
  private skin:Float32Array[];private garment?:{net:ClothNet;positions:Float32Array;bindings:Float32Array[]}
  private previousStep=0
  jolt?:JoltMotion
  booboink?:Booboink
  speed=0
  constructor(private r:Rig){
    const {t}=r,attr=r.body!.geometry.attributes
    this.rest=Float32Array.from(attr.position.array);this.restNormals=Float32Array.from(attr.normal.array)
    const indices=new Uint32Array(t.head.n),ids:number[]=[],weights:number[]=[],points:number[]=[]
    for(let i=0;i<t.links.length;i+=4)if(t.links[i]===t.links[i+1]&&t.links[i]===t.links[i+2]&&t.links[i]===t.links[i+3])indices[t.links[i]]=i/4
    const marker=(id:number)=>new V().fromArray(this.rest,indices[id]*3)
    const unit=r.h/4.4,up=new V(0,1,0),{fat,muscle}=r.p.shape
    const softness=clamp(1+.008*(fat-22)-.0024*(muscle-46),.58,1.38)
    const add=(region:Region,id:number,axis:Vec,width:number,length:number,frequency:number,gain:number)=>{
      const c=marker(id),i=indices[id]*4
      points.push(c.x,c.y,c.z)
      for(let j=i;j<i+4;j++){ids.push(16*attr.skinIndex.array[j]);weights.push(attr.skinWeight.array[j])}
      this.sites.push(new Volume(region,c,axis,width,length,frequency,gain*softness))
    }
    add('Abdomen',4121,up,clamp(marker(4121).z*1.21,1.12,1.69),1.25*unit,28,.65)
    this.capsules.push(new Capsule('spine05','spine01',.98*unit,0,'trunk'))
    for(const s of [1,-1]){
      const side=sideName(s),arm='upperarm01'+side,elbow='lowerarm01'+side,wrist='wrist'+side,hip='upperleg01'+side,knee='lowerleg01'+side
      const direction=(a:string,b:string)=>r.at(b).clone().sub(r.at(a)).normalize()
      const thigh=direction(hip,knee),upper=direction(arm,elbow),shin=direction(knee,'foot'+side)
      const chest=s>0?8487:1815,seat=s>0?10861:4226,front=s>0?13350:6754,back=s>0?11073:4455
      const biceps=s>0?8369:1697,triceps=s>0?8330:1658
      const legWidth=clamp(marker(front).distanceTo(marker(back))*.67,.91,1.52),legLength=r.at(knee).distanceTo(r.at(hip))
      const armWidth=clamp(marker(biceps).distanceTo(marker(triceps))*.86,.65,1.12),armLength=r.at(arm).distanceTo(r.at(elbow))
      add('Chest',chest,up,clamp(Math.abs(marker(chest).x)*1.21,.83,1.36),1.04*unit,24,r.p.male?.51:.79)
      add('Hips',seat,up,clamp(Math.abs(marker(seat).x)*1.39,1.02,1.58),1.22*unit,26,.74)
      add('Thighs',front,thigh,legWidth,legLength*.43,32,.52)
      add('Thighs',back,thigh,legWidth,legLength*.38,30,.48)
      add('Calves',s>0?11354:4736,shin,.79*unit,r.at(knee).distanceTo(r.at('foot'+side))*.33,38,.37)
      add('Upper arms',biceps,upper,armWidth,armLength*.4,35,.4)
      add('Upper arms',triceps,upper,armWidth,armLength*.39,32,.46)
      this.capsules.push(new Capsule(arm,elbow,armWidth*.61,s,'arm'),new Capsule(elbow,wrist,.33*unit,s,'arm'),
        new Capsule(wrist,'finger3-1'+side,.29*unit,s,'arm'),new Capsule(hip,knee,legWidth*.61,s,'leg'))
    }
    this.probes={rest:Float32Array.from(points),ids:Uint16Array.from(ids),weights:Float32Array.from(weights)}
    this.world=new Float32Array(points.length);this.inverse=new Float32Array(points.length*3)
    this.skin=this.sites.map(q=>q.bind(this.rest))
    protectFaces(this.rest,t.index,this.sites,this.skin)
  }
  displacement(region:Region){
    let value=0
    for(const q of this.sites)if(q.region===region)value=max(value,q.offset.length())
    return value*1000
  }
  // Move the cloth's attachment/limit targets, never its rest lengths. The
  // separate posed contact surface supplies normals, friction and velocity.
  panels(net:ClothNet){
    if(this.garment?.net!==net)this.garment={net,positions:net.rest.slice(),bindings:this.sites.map(q=>q.bind(net.rest,net))}
    const {positions,bindings}=this.garment
    positions.set(net.rest);this.sites.forEach((q,i)=>q.deform(positions,bindings[i]))
    return positions
  }
  restore(){
    this.jolt?.dispose();this.jolt=undefined
    const {position,normal}=this.r.body!.geometry.attributes
    position.array.set(this.rest);normal.array.set(this.restNormals);position.needsUpdate=normal.needsUpdate=true
  }
  step(delta:number,forward:number){
    const {r,world,inverse:m}=this,{intensity,stiffness,elasticity,damping}=r.p.tissue
    const dt=clamp(delta,.001,1/15),steps=Math.ceil(180*dt),h=dt/steps,e=elasticity*.01
    const rigidity=.34+.0066*stiffness,loss=.06+.0034*damping+.16/(.5+e)
    const anchor=new V(),motion=new V()
    skinWorld(r,this.probes,world,m)
    this.sites.forEach((q,i)=>{
      const d=q.offset,v=q.velocity,force=q.inertia
      anchor.fromArray(world,i*3);force.set(0,0,0)
      // Differentiate the skinned landmark, including rotations and the
      // virtual root speed of in-place locomotion. Ignore pose cuts.
      if(this.previousStep&&anchor.distanceToSquared(q.previous)<.45**2){
        motion.subVectors(anchor,q.previous).multiplyScalar(1/dt);motion.x+=r.lateral;motion.z+=forward
        force.subVectors(q.transport,motion).multiplyScalar(2/(dt+this.previousStep)).clampLength(0,68)
      }else{motion.set(r.lateral,0,forward);d.setScalar(0);v.setScalar(0);q.spring?.reset()}
      q.previous.copy(anchor);q.transport.copy(motion)
      q.gain=q.mobility*intensity*.01*(.65+.35*e)
    })
    if(r.p.tissue.booboink){
      this.booboink??=new Booboink(r,this.sites)
      this.booboink.advance(dt,rigidity)
    }else if(this.booboink){
      for(const q of this.sites)q.spring=undefined
      this.booboink=undefined
    }
    if(!this.booboink&&r.p.tissue.jolt!==false)this.jolt??=JoltMotion.create(r,this.sites,this.capsules)
    else if(this.jolt){this.jolt.dispose();this.jolt=undefined}
    if(this.jolt)try{this.jolt.step(dt,steps,rigidity,loss,e)}catch(error){
      this.jolt.dispose();this.jolt=undefined;unavailable(error)
      for(const q of this.sites){q.offset.setScalar(0);q.velocity.setScalar(0)}
    }
    if(!this.jolt)this.capsules.forEach(c=>c.pose(r))
    this.speed=0
    const g=r.body!.geometry,p=g.attributes.position.array as Float32Array
    p.set(this.rest)
    this.sites.forEach((q,i)=>{
      const d=q.offset,v=q.velocity,limit=q.limit*r.scale,anchor=q.previous
      if(!this.jolt){
        // The paired springs replace only the chest and hip integrators.
        // All volumes still share the fitted body contacts and travel limits.
        if(!q.spring){
          const force=q.inertia,k=q.frequency**2*rigidity
          force.y-=9.81;force.multiplyScalar(q.gain)
          for(let j=0;j<steps;j++){
            const spring=k*(1+.42*d.lengthSq()/(limit*limit*(.3+e)))
            v.addScaledVector(force,h).addScaledVector(d,-h*spring).multiplyScalar(1/(1+h*(2*loss*Math.sqrt(k)+h*spring)))
            d.addScaledVector(v,h)
          }
        }
        for(const c of this.capsules)c.solve(q,anchor,r.scale)
        q.confine(r.scale,.005)
      }
      this.speed=max(this.speed,v.length())
      const a=i*9,{x,y,z}=d
      q.local.set(x*m[a]+y*m[a+1]+z*m[a+2],x*m[a+3]+y*m[a+4]+z*m[a+5],x*m[a+6]+y*m[a+7]+z*m[a+8]).clampLength(0,q.limit)
      q.deform(p,this.skin[i])
    })
    this.previousStep=dt
    g.attributes.position.needsUpdate=true;normals(g,r.t.index)
  }
}
