import {mechanics,recipes} from '../../clothMaterial'
import {clamp,lerp,max,min,step} from '../math'
import type {Rig} from '../human'
import {cutPanels,skinWorld,type Piece,type ClothNet} from './panels'
import {Contacts} from './contact'
import {soften,triple} from '../../ranges'

export type Metrics={nodes:number;constraints:number;step:number;time:number;ms:number;offset:number;peak:number;speed:number;strain:number;quality:string;body:number;self:number;layers:number}
const layer:Record<string,number>={baseBottom:0,baseSuit:1,baseTop:1,bottom:2,dress:3,top:4,outer:5}
const response=(size:number)=>({inv:new Float32Array(size),gap:new Float32Array(size),radius:new Float32Array(size),friction:new Float32Array(size),rank:new Uint8Array(size),
  limit:new Float32Array(size),drag:new Float32Array(size),recovery:new Float32Array(size),air:new Float32Array(size)})

// XPBD uses inverse stiffness. Above unit stiffness keep reducing compliance
// (to one third at 300%), never raise a negative base to a fractional power.
function compliance(x:number,floor:number,span:number,power:number){
  return x<=1?floor+span*(1-x)**power:floor/(1+.5*(x-1)**2)
}

/** Position-based cloth in world metres. Structural warp/weft edges, both
 * shear diagonals, and nonuniform three-point curvature stencils have separate
 * compliance. XPBD multipliers persist through the iterations of ONE substep. */
export class Solver {
  readonly net:ClothNet;private prop:ReturnType<typeof response>
  readonly contacts:Contacts;readonly pos:Float32Array;readonly velocity:Float32Array
  private start:Float32Array;private from:Float32Array;private end:Float32Array;private target:Float32Array
  private posed:Float32Array;private inverse:Float32Array
  private lengths:Float32Array;private elastic:Float32Array;private lambdas:Float32Array;private curves:Float32Array;private flex:Float32Array
  readonly strain:Float32Array;private counts:Float32Array;readonly offsets:Float32Array
  private windLoad:Float32Array;private rim:number[]=[];private pressure=0
  private gustTime=99;private elapsed=0;private meanMS=0
  readonly metrics:Metrics
  constructor(private r:Rig,public pieces:Piece[],public quality:string,private auto:boolean){
    const net=this.net=cutPanels(pieces,quality==='High'?1:quality==='Balanced'?2:3,r.scale)
    const n=net.knots.length,vertices=()=>new Float32Array(n*3)
    this.windLoad=vertices()
    net.knots.forEach((k,i)=>{if(k.skirt&&k.edge)this.rim.push(3*i)})
    this.prop=response(n);this.pos=vertices();this.start=vertices();this.velocity=vertices();this.from=vertices();this.end=vertices();this.posed=vertices();this.target=vertices();this.offsets=vertices();this.inverse=new Float32Array(n*9)
    this.lengths=new Float32Array(net.segments.length/4);this.elastic=new Float32Array(this.lengths.length);this.lambdas=new Float32Array(this.lengths.length)
    this.curves=new Float32Array(net.triples.length/6);this.flex=new Float32Array(this.curves.length)
    this.strain=vertices();this.counts=new Float32Array(n)
    this.contacts=new Contacts(r,net,this.prop)
    this.metrics={nodes:n,constraints:this.lengths.length+this.curves.length,step:0,time:0,ms:0,offset:0,peak:0,speed:0,strain:0,quality,body:0,self:0,layers:0}
    this.configure();this.capture();this.from.set(this.end);this.pos.set(this.end)
  }
  configure(){
    const {knots,segments,triples}=this.net,pr=this.prop
    const growth=clamp((this.r.p.shape.naturalGrowth??0)*.01)
    // On wider panels a straight simulation edge cuts further inside a
    // flexed hip. Reserve clearance between samples, less on denser grids.
    const clearance=growth*(this.quality==='Fast'?.0045:this.quality==='Balanced'?.002:.0007)
    const props=this.pieces.map(({item:g,draft})=>{
      const m=mechanics(g),gauge=m.mm/(recipes[g.fabric]?.mm||1)
      const stiffness=.01*m.bend*Math.sqrt(gauge),bend=soften(stiffness,.96,1.91)
      const stretch=m.stretch*.01,shear=m.shear*.01,density=m.mass/1000
      const compliances=[compliance(stretch,.002,1.19,3),compliance(shear,.042,1.72,2.3),compliance(stretch,.002,1.7,3)]
      const cover=g.fabric==='Tulle'?.38:g.fabric==='Lace'?.51:g.fabric==='Chiffon'?.81:1
      const flow=g.motion*.01,air=soften(.612*cover/density,9,14)*soften(flow,1,2.1)
      // Dissipate motion relative to the wearer, not absolute world velocity.
      // Express the old per-step restitution as a loss per second.
      const drag=1.1+.145*m.damping-60*Math.log(soften(.957+.00039*m.elasticity,.994,.9997))
      const takeUp=growth*clamp(1.42-.01*g.fit)*(.011+.024*clamp(m.elasticity*.01)+.012*(1-clamp(stretch)))
      return {rank:layer[g.slot],m,bend,stretch,compliances,flex:compliance(stiffness,.065,42,2.83),density,flow,air,drag,travel:triple(g.motion,.27,.0129),elastic:(g.elastic??50)/100,draft,takeUp}
    })
    // Mass normalization by 80 mg keeps multipliers well scaled. Each knot
    // gets one quarter of the rest area of each incident panel cell.
    for(let i=0;i<knots.length;i++){
      const k=knots[i],{rank,m,bend,density,flow,air,drag,travel,elastic,draft}=props[k.piece]
      pr.inv[i]=k.reach<.0001||flow===0?0:soften(.00008/(max(k.area,.000028)*density),5.9,11)/(1+.47*k.edge+.6*k.waist)
      if(!pr.inv[i])this.velocity.fill(0,3*i,3*i+3)
      pr.limit[i]=k.reach*travel*(1-.204*bend)*(1-.19*elastic*k.waist)
      pr.friction[i]=m.friction*.01;pr.rank[i]=rank
      pr.gap[i]=.0038+m.mm*.001+.0009*k.edge+(rank===5?.0035:0)+.0015*min(1,k.area/.0006)
      if(draft&&clearance){
        const y=draft[k.vertex*3+1]
        pr.gap[i]+=clearance*step(1.9,1.16,y)*step(-2.25,-.88,y)
      }
      pr.radius[i]=clamp(.32*Math.sqrt(k.area)+.00077*m.mm,.0037,.011)
      pr.air[i]=air/max(k.area,.000028)
      // A free hem exchanges momentum mostly through the fabric above it,
      // not through an invisible attachment to the legs.
      pr.drag[i]=drag*(1-.69*k.skirt)
      pr.recovery[i]=(.63+.007*m.elasticity)*(1+.55*bend)*(1-.864*k.skirt)*5.1/max(.005,pr.limit[i])
    }
    this.counts.fill(0)
    for(let t=0,j=0;t<segments.length;t+=4,j++){
      const a=segments[t],b=segments[t+1],shear=segments[t+3],x=knots[a],y=knots[b],m=props[x.piece]
      const slack=min(x.reach,y.reach)*(.076+.145*(1-m.bend))*(1-.39*x.skirt)
      const elasticWaist=(m.elastic-.5)*.027*x.waist*y.waist
      this.lengths[j]=segments[t+2]*(1+(shear===2?soften(.006+.044*(1-m.stretch),.006,.0005):min(.019,slack)-elasticWaist))
      // Grade the cut to the new surface, leaving a small material-dependent
      // share of actual cross-grain expansion for the fabric to stretch.
      // Keep the hanging hem free and never shorten compressed edges.
      if(m.draft&&m.takeUp&&shear!==2){
        const q=m.draft,i=x.vertex*3,k=y.vertex*3,dy=q[i+1]-q[k+1]
        const span=Math.hypot(q[i]-q[k],dy,q[i+2]-q[k+2])
        const tension=clamp(2*(1-span*this.r.scale/segments[t+2]))*(1-.72*(dy/max(.0001,span))**2)
        this.lengths[j]*=1-tension*m.takeUp*step(.46,.04,max(x.skirt,y.skirt))*step(2,1.35,q[i+1])
      }
      this.elastic[j]=m.compliances[shear]/(1+.68*x.edge*y.edge)
      if(!shear){this.counts[a]++;this.counts[b]++}
    }
    for(let t=0,j=0;t<triples.length;t+=6,j++){
      const node=knots[triples[t+1]]
      this.flex[j]=props[node.piece].flex*triples[t+5]**1.22/(1+1.4*node.edge)
    }
  }
  private capture(){
    const {posed,inverse,r,net,end}=this
    skinWorld(r,net,posed,inverse)
    if(r.tissue)skinWorld(r,{...net,rest:r.tissue.panels(net)},end)
    else end.set(posed)
    // A skirt hangs from the pelvis. Do not bind opposite sides of its hem to
    // independent knees. Transfer only a fraction of leg travel to the limit cage.
    const root=r.id.root*16,m=r.skeleton.boneMatrices!,q=net.rest
    for(let i=0,k=0;i<net.knots.length;i++,k+=3){
      const factor=net.knots[i].skirt
      if(!factor||!this.prop.inv[i])continue
      const x=q[k],y=q[k+1],z=q[k+2],seat=step(.09,.305,-m[root+14])
      for(let a=0;a<3;a++){
        const j=root+a,p=m[j]*x+m[j+4]*y+m[j+8]*z+m[j+12]
        end[k+a]=lerp(end[k+a],p,factor*(.8-.68*seat))
      }
    }
  }
  gust(){this.gustTime=0}
  // Use the moving opening as an air intake. Its projected area vector
  // follows a tilting or swinging skirt. Air entering on descent inflates
  // the panels; it vents over time instead of cutting out on foot contact.
  private airflow(h:number,forward:number){
    const {pos:p,velocity:v,windLoad:load,rim,net:{faces,knots}}=this
    const gust=this.gustTime<.46?Math.sin(this.gustTime*Math.PI/.46):0
    const wx=3.2*gust-this.r.lateral,wy=1.48*gust,wz=1.13*gust-forward
    if(rim.length){
      let nx=0,ny=0,nz=0,x=0,y=0,z=0,prev=rim[rim.length-1]
      for(const k of rim){
        nx+=(p[prev+1]-p[k+1])*(p[prev+2]+p[k+2])
        ny+=(p[prev+2]-p[k+2])*(p[prev]+p[k])
        nz+=(p[prev]-p[k])*(p[prev+1]+p[k+1])
        x+=v[k];y+=v[k+1];z+=v[k+2];prev=k
      }
      const flow=nx*(wx-x/rim.length)+ny*(wy-y/rim.length)+nz*(wz-z/rim.length)
      const inlet=max(0,flow)/Math.sqrt(nx*nx+ny*ny+nz*nz+.0004)
      this.pressure+=(soften(inlet*inlet,3,6)-this.pressure)*(1-Math.exp(-h*19))
    }
    load.fill(0)
    // The diagonal cross product is twice the current panel area, with
    // outward winding on a skirt. Resolve normal pressure and a smaller
    // tangential drag, then share the force among the four corners.
    for(let j=0;j<faces.length;j+=4){
      const a=3*faces[j],b=3*faces[j+1],c=3*faces[j+2],d=3*faces[j+3]
      const u=p[c]-p[a],w=p[c+1]-p[a+1],l=p[c+2]-p[a+2]
      const i=p[b]-p[d],k=p[b+1]-p[d+1],m=p[b+2]-p[d+2]
      const nx=w*m-l*k,ny=l*i-u*m,nz=u*k-w*i,area=Math.sqrt(nx*nx+ny*ny+nz*nz+1e-20)
      const x=wx-.25*(v[a]+v[b]+v[c]+v[d]),y=wy-.25*(v[a+1]+v[b+1]+v[c+1]+v[d+1]),z=wz-.25*(v[a+2]+v[b+2]+v[c+2]+v[d+2])
      const normal=(nx*x+ny*y+nz*z)/area,skirt=knots[faces[j+2]].skirt
      const pressure=.125*(normal*Math.abs(normal)*(normal>0?1-.66*skirt:1)+this.pressure*skirt)
      const slip=.125*.063*area*Math.sqrt(x*x+y*y+z*z)
      const fx=nx*pressure+x*slip,fy=ny*pressure+y*slip,fz=nz*pressure+z*slip
      for(let t=j;t<j+4;t++){
        const q=faces[t]*3
        load[q]+=fx;load[q+1]+=fy;load[q+2]+=fz
      }
    }
  }
  private predict(h:number,n:number,f:number,forward:number){
    const {pos:p,velocity:v,start,from,end,target,prop,windLoad:load}=this
    this.airflow(h,forward)
    start.set(p)
    for(let i=0,k=0;i<prop.inv.length;i++,k+=3){
      const x=from[k]+(end[k]-from[k])*f,y=from[k+1]+(end[k+1]-from[k+1])*f,z=from[k+2]+(end[k+2]-from[k+2])*f
      target[k]=x;target[k+1]=y;target[k+2]=z
      if(!prop.inv[i]){p[k]=x;p[k+1]=y;p[k+2]=z;continue}
      const drag=1-Math.exp(-h*prop.drag[i]),stiff=min(.34,h*h*prop.recovery[i]),fall=9.81*h*h
      // Soften pressure spikes on tiny folded cells and very light cloth.
      const air=prop.air[i],wind=h*h*air/Math.sqrt(1+(load[k]**2+load[k+1]**2+load[k+2]**2)*(air/27)**2)
      for(let j=k;j<k+3;j++){
        const carried=(end[j]-from[j])/n
        const speed=lerp(v[j]*h,carried,drag)
        p[j]+=speed+stiff*(target[j]-p[j]-speed)+wind*load[j]
      }
      p[k+1]-=fall
      this.limit(i,k,1.08)
    }
    this.gustTime+=h
  }
  private limit(i:number,k:number,guard:number){
    const p=this.pos,q=this.target,limit=this.prop.limit[i]*guard
    const x=p[k]-q[k],y=p[k+1]-q[k+1],z=p[k+2]-q[k+2],d=x*x+y*y+z*z
    if(d>limit*limit){const w=limit/Math.sqrt(d);p[k]=q[k]+x*w;p[k+1]=q[k+1]+y*w;p[k+2]=q[k+2]+z*w}
  }
  private distance(alpha:number,backward:boolean){
    const {pos:p,net:{segments:s},prop:{inv:w},lengths,elastic,lambdas:l}=this
    const stride=backward?-1:1
    for(let i=backward?lengths.length-1:0;i>=0&&i<lengths.length;i+=stride){
      const a=s[4*i],b=s[4*i+1],wa=w[a],wb=w[b]
      if(!wa&&!wb)continue
      const j=3*a,k=3*b,x=p[k]-p[j],y=p[k+1]-p[j+1],z=p[k+2]-p[j+2]
      const len=Math.sqrt(x*x+y*y+z*z+1e-18),err=len-lengths[i]
      if(s[4*i+3]===2&&err<=0){l[i]=0;continue}
      const compliance=alpha*elastic[i]*(err<0?2.58:1)
      const dl=(err-compliance*l[i])/(wa+wb+compliance);l[i]+=dl
      const ka=wa*dl/len,kb=wb*dl/len
      p[j]+=ka*x;p[j+1]+=ka*y;p[j+2]+=ka*z;p[k]-=kb*x;p[k+1]-=kb*y;p[k+2]-=kb*z
    }
  }
  private bending(alpha:number){
    const {pos:p,prop:{inv:w},net:{triples:s},flex,curves:l}=this
    // The distance of the middle point to its nonuniform chord is rotation
    // invariant. Retaining rest curvature keeps the ironed pleats and darts.
    for(let i=0,t=0;i<l.length;i++,t+=6){
      const a=s[t],b=s[t+1],c=s[t+2],u=s[t+3],v=1-u
      const wa=w[a]*v,wb=w[b],wc=w[c]*u
      if(!wa&&!wb&&!wc)continue
      const j=3*a,k=3*b,h=3*c
      const x=p[k]-p[j]*v-p[h]*u,y=p[k+1]-p[j+1]*v-p[h+1]*u,z=p[k+2]-p[j+2]*v-p[h+2]*u
      const len=Math.sqrt(x*x+y*y+z*z+1e-16),compliance=alpha*flex[i]
      const dl=(len-s[t+4]-compliance*l[i])/(wa*v+wb+wc*u+compliance);l[i]+=dl
      const ka=dl*wa/len,kb=dl*wb/len,kc=dl*wc/len
      p[j]+=x*ka;p[j+1]+=y*ka;p[j+2]+=z*ka;p[k]-=x*kb;p[k+1]-=y*kb;p[k+2]-=z*kb;p[h]+=x*kc;p[h+1]+=y*kc;p[h+2]+=z*kc
    }
  }
  private finish(h:number){
    const {pos:p,start,velocity:v,prop}=this
    for(let i=0,k=0;i<prop.inv.length;i++,k+=3){
      if(!prop.inv[i])continue
      // Contact has priority over the motion envelope at a flexing joint.
      // Limit reconstruction at teleports and discontinuous clip boundaries.
      const x=p[k]-start[k],y=p[k+1]-start[k+1],z=p[k+2]-start[k+2]
      const speed2=x*x+y*y+z*z,ratio=1/max(h,Math.sqrt(speed2)*.185)
      v[k]=x*ratio;v[k+1]=y*ratio;v[k+2]=z*ratio
    }
  }
  private output(){
    const {net:{segments:s},pos:p,posed:q,offsets:out,inverse:m,velocity:v,metrics,strain,counts}=this
    let sum=0,peak=0,speed=0,tension=0
    for(let i=0;i<p.length;i+=3){
      const a=p[i]-q[i],b=p[i+1]-q[i+1],c=p[i+2]-q[i+2],j=3*i
      const d=a*a+b*b+c*c;sum+=d;peak=max(peak,d);speed+=v[i]*v[i]+v[i+1]*v[i+1]+v[i+2]*v[i+2]
      out[i]=a*m[j]+b*m[j+1]+c*m[j+2];out[i+1]=a*m[j+3]+b*m[j+4]+c*m[j+5];out[i+2]=a*m[j+6]+b*m[j+7]+c*m[j+8]
    }
    strain.fill(0)
    for(let t=0;t<s.length;t+=4){
      if(s[t+3])continue
      const i=s[t]*3,j=s[t+1]*3,x=p[i]-p[j],y=p[i+1]-p[j+1],z=p[i+2]-p[j+2]
      const change=clamp(Math.sqrt(x*x+y*y+z*z)/this.lengths[t/4]-1,-.65,.65),ch=change>0?1:0
      strain[i+ch]+=Math.abs(change);strain[j+ch]+=Math.abs(change)
    }
    for(let i=0;i<counts.length;i++){
      const div=1/max(1,counts[i]);strain[3*i]*=div;strain[3*i+1]*=div;tension+=strain[3*i+1]
    }
    const n=max(1,counts.length)
    metrics.peak=Math.sqrt(peak)*1000;metrics.offset=Math.sqrt(sum/n)*1000;metrics.speed=Math.sqrt(speed/n);metrics.strain=100*tension/n
    metrics.time=this.elapsed;metrics.self=this.contacts.selfHits;metrics.layers=this.contacts.layerHits;metrics.body=this.contacts.bodyHits
  }
  advance(delta:number,forward=0){
    if(!(delta>0))return
    const time=performance.now(),dt=min(delta,.066667),slow=this.auto&&this.meanMS>18
    const fast=this.quality==='Fast'||slow,high=this.quality==='High'
    const n=clamp(Math.ceil(dt*(fast?60:high?120:90)-.00001),1,8),h=dt/n
    const it=slow?2:fast?3:high?7:5,alpha=1/(90*h)**2
    this.from.set(this.end);this.capture();this.contacts.frame(n,this.inverse)
    for(let j=1;j<=n;j++){
      this.predict(h,n,j/n,forward);this.lambdas.fill(0);this.curves.fill(0)
      this.contacts.prepare(this.pos,j/n)
      for(let pass=0;pass<it;pass++){
        this.distance(alpha,!!(pass%2));this.bending(alpha)
        if(pass===it-1)for(let i=0;i<this.prop.inv.length;i++){
          if(this.prop.inv[i]&&!this.net.knots[i].skirt)this.limit(i,i*3,1)
        }
        if(pass%2===0||pass===it-1)this.contacts.solve(this.pos,this.start,pass===it-1)
      }
      this.finish(h);this.elapsed+=h;this.metrics.step++
    }
    this.output();this.metrics.ms=performance.now()-time
    this.meanMS=this.meanMS*.88+this.metrics.ms*.12
  }
}
