import * as T from 'three'
import {Surface,C,V,TAU,PI,abs,clamp,cos,sin,step,lerp,min,max,rand,type Vec} from './math'
import type {Rig} from './human'
import type {Dynamics} from './simulation'
import {Scalp,polar} from './scalp'
import {keratin,type Finish} from './keratin'
import {strands,type Clump} from './strands'
import {setPreviewIndex} from './lod'
import {types,hairDefaults} from '../model'
import {triple,soften} from '../ranges'

export type Point={p:Vec;n:Vec}
export type Flow=(t:number)=>Point
export type Frame=Point & {across:Vec;span:number}
type Radius=number|((t:number)=>number)
type Lock={
  width:Radius;depth?:number;shade?:number;steps?:number;twist?:number;fine?:boolean
  coils?:boolean;free?:number;start?:number;end?:number;tip?:number;root?:number;roll?:number;guide?:number
  fringe?:number;stubble?:boolean;edge?:boolean;rootBlend?:number
}
const radiusAt=(v:Radius,t:number)=>typeof v==='number'?v:v(t)

// Carry a local frame along the guide. Reproject the previous axis near a
// sharp bend instead of snapping the cross-section around a fixed world axis.
export function frames(path:Flow,steps:number,roll=0,twist=0){
  const samples=Array.from({length:steps+1},(_,i)=>path(i/steps)),result:Frame[]=[]
  if(steps>14){
    const base=samples.map(q=>q.p.clone())
    for(let i=1;i<steps;i++)samples[i].p.lerp(base[i-1].clone().add(base[i+1]).multiplyScalar(.5),.389)
  }
  let span=0,axis:Vec|undefined
  for(let i=0;i<=steps;i++){
    const {p,n}=samples[i]
    if(i)span+=p.distanceTo(samples[i-1].p)
    const tangent=samples[min(i+1,steps)].p.clone().sub(samples[max(0,i-1)].p).normalize()
    if(tangent.lengthSq()<.1)tangent.set(0,-1,0)
    const aim=tangent.clone().cross(n),confidence=aim.length();aim.normalize()
    if(!axis){
      if(confidence<.05)aim.copy(tangent).cross(abs(tangent.x)<.8?new V(1,0,0):new V(0,0,1)).normalize()
      axis=aim
    }else{
      axis.addScaledVector(tangent,-axis.dot(tangent)).normalize()
      if(aim.dot(axis)<0)aim.negate()
      axis.lerp(aim,.52*step(.09,.65,confidence)).normalize()
    }
    const across=axis.clone().applyAxisAngle(tangent,roll+twist*sin(5*i/steps+roll))
    result.push({p,n:across.clone().cross(tangent).normalize(),across,span})
  }
  return result
}

// One buffer per material, never a scene object per fibre. Retain full skin
// weights, texture coordinates and separate, lower-cost interaction indices.
export class Layer extends Surface {
  weights:number[]=[];alpha:number[]=[]
  constructor(readonly scalp:Scalp){super()}
  vertex(q:Vec,u:number,v:number,c:T.Color,guide=-1,time=0,flex=0,opacity=1){
    this.add(q,u,v,c,this.scalp.bind(q));this.weights.push(guide,time,guide<0?0:flex)
    this.alpha.push(opacity)
  }
  geometry(){
    if(!this.alpha.some(a=>a<1))return super.geometry()
    // Both preview and full geometry must see the same RGBA root fade.
    const indices=this.fast;this.fast=[]
    const geo=super.geometry()
    const rgba=new Float32Array(4*this.length)
    for(let i=0;i<this.length;i++){
      for(let k=0;k<3;k++)rgba[i*4+k]=this.c[i*3+k]
      rgba[i*4+3]=this.alpha[i]
    }
    geo.setAttribute('color',new T.BufferAttribute(rgba,4))
    this.fast=indices;setPreviewIndex(geo,indices)
    return geo
  }
}

export class Groom {
  readonly scalp;readonly h;readonly a;readonly style;readonly type;readonly volume;readonly length;readonly density
  readonly radius;readonly frequency;readonly retain;readonly stiff;readonly rough;readonly random=rand(58238)
  readonly layers:Record<Exclude<Finish,'strands'>,Layer>;readonly clumps:Clump[]=[]
  readonly root;readonly mid;readonly tip;readonly skin;readonly fly;readonly extra
  private tint=new C();private undercut:(d:Vec)=>number=()=>.024
  private edge=0;private rise=.136
  constructor(readonly r:Rig,readonly dyn:Dynamics,profiles:number[][],readonly preview=false){
    const hair=r.p.hair;this.style=hair.style;this.type=max(0,types.indexOf(hair.type))
    this.scalp=new Scalp(r);this.h=this.scalp.h;this.a={...hairDefaults,...hair.values}
    const [radius,frequency,retain,bulk,count,rough,stiff]=profiles[this.type],a=this.a
    this.volume=triple(a.volume,.54,.0096)*(.52+.48*bulk)
    this.length=triple(a.length,.485,.01015)
    this.extra=max(0,(this.length-1.5)/3)
    this.density=(.684+.0051*a.density)*(.74+.26*count);this.fly=a.flyaways*.01
    this.radius=radius;this.frequency=frequency;this.retain=retain;this.rough=rough;this.stiff=stiff
    this.root=new C(hair.root);this.mid=new C(hair.mid);this.tip=new C(hair.tip);this.skin=new C(r.p.skin)
    this.layers={roots:new Layer(this.scalp),locks:new Layer(this.scalp),curls:new Layer(this.scalp)}
  }
  noise=()=>this.random()*2-1
  tone(t:number,value:number){
    const color=this.tint.copy(this.root).lerp(this.mid,step(.002,.429,t)).lerp(this.tip,step(.496,1.11,t))
    const warm=step(.158,.671,color.r)*step(.144,.031,color.b)
    color.r*=1-.161*warm;color.b+=warm*color.g*.081
    return color.multiplyScalar(value*(1.283+.139*step(0,.258,t))/(1+1.22*color.g))
  }
  pigment(){const k=this.noise();return (.988+.24*k+.083*this.noise())*(1+this.a.highlights*.017*max(0,k)**4)}
  // The leading millimetres of the continuous undercoat are flush with the
  // measured skin. Each hairstyle sets the actual mass and the fade band.
  cover(lift:(d:Vec)=>number,fade=0,rise=.136){
    this.undercut=lift;this.edge=fade;this.rise=rise
    const base=this.layers.roots,s=this.scalp,buzz=this.style==='Buzz'
    base.grid(200,39,(u,t)=>{
      const theta=u*TAU,line=s.line(theta),v=t**1.32
      const phi=lerp(line-.023,PI*.5,v),d=polar(theta,phi)
      const front=step(.18,.657,d.z),reach=lerp(.084+fade,buzz?.101:.153,front)
      const f=phi-line,grain=.007*cos(85*theta)+.005*sin(53*theta+2*v)
      const fall=step(-.012,reach,f+grain),edge=step(-.019,.066,f+grain)
      const clip=buzz?soften(.479-.0039*this.a.length-.002*this.a.density,.103,.015):0
      const q=s.point(d,(buzz?.004+.007*edge:.001+.004*edge)+lift(d)*step(.026,rise,f))
      const opacity=(1-clip)*(.173*edge+.827*fall)
      const light=this.tone(.08+.098*v,1.123+.194*this.noise()).lerp(this.skin,.073*(1-fall)+clip*.077)
      base.vertex(q,u*(buzz?3.1:6),v*1.28,light,-1,0,0,opacity)
    })
  }
  shell(d:Vec,offset=0):Point{
    const a=Math.atan2(d.x,d.z),f=Math.asin(clamp(d.y,-1,1))-this.scalp.line(a)
    const p=this.scalp.point(d,.011+offset+this.undercut(d)*step(0,this.rise,f))
    return {p,n:this.scalp.normal(d)}
  }
  // Grow fine, staggered root fans out of the measured skin and back into
  // the main clumps. Pulled styles follow the actual sweep into the tie.
  hairline(pulled?:(angle:number,t:number)=>Point){
    if(this.style==='Buzz')return
    const fade=this.edge,count=Math.round(72*this.density)
    for(let i=0;i<count;i++){
      const a=2.74*((i+.32*this.noise())/count-.5),side=a<this.scalp.part?-1:1
      const front=step(1.43,.73,abs(a)),temple=step(.85,1.4,abs(a)),faded=fade*(1-front)
      if(faded>.18)continue
      const len=(.191+.111*this.random())*(1-.62*faded),dx=side*(.076+.13*this.random())*(.34+front+.72*temple)
      const line=this.scalp.line(a),start=.014+.023*this.noise()+.008*sin(17*a)
      const path=(t:number)=>{
        if(pulled){
          const {p,n}=pulled(a,lerp(.45*start,.747*len,t))
          p.addScaledVector(n,.006+.022*sin(PI*t))
          return {p,n}
        }
        const th=a+dx*t*(.58+.42*t),h=lerp(line+start,this.scalp.line(th)+len,t)
        const d=polar(th,h),lift=this.undercut(d)*step(0,this.rise,h-this.scalp.line(th))
        return {p:this.scalp.point(d,-.002+lift+(.016+.023*step(0,.15,fade))*sin(PI*t)),n:this.scalp.normal(d)}
      }
      this.lock(path,{edge:true,fine:true,steps:14,width:.029+.018*this.random(),depth:.064,start:.028,end:.244,twist:0,shade:1.1+.17*this.noise(),root:.93,tip:.69})
    }
  }
  guide(path:Flow,free:number){
    if(free<=0)return -1
    const n=12+Math.round(28*this.extra)
    const centers=Array.from({length:n+1},(_,j)=>path(j/n).p)
    return this.dyn.chain(centers,'hair',free,this.stiff)
  }
  // Roll long free ends through a quarter-circle onto the floor. Keep
  // spending the guide's arc length, rather than cutting off at the ankles.
  trail(p:Vec,side:number,front=false){
    const radius=.69,floor=this.r.ground+.19,arc=floor+radius-p.y
    if(arc<=0)return
    const turn=min(PI*.5,arc/radius),run=radius*(1-cos(turn))+max(0,arc-radius*PI*.5)
    p.y=floor+radius*(1-sin(turn))+.019*sin(run*2.6)**2
    const curve=front?3.35:8.4,angle=run/curve
    p.x+=side*curve*(front?sin(angle):1-cos(angle))
    p.z-=curve*(front?1-cos(angle):sin(angle))
  }
  // The darker inner volume provides occlusion between the individual hairs.
  // Wisps, hairline, split tips and stubble are entirely strand geometry.
  lock(path:Flow,opt:Lock){
    const steps=opt.steps??32,free=opt.free??0,start=opt.start??0,end=opt.end??1
    const twist=opt.twist??this.noise()*.171,roll=opt.roll??0,brush=frames(path,steps,roll,twist)
    const guide=opt.guide??this.guide(path,free),scale=opt.shade??this.pigment(),seed=this.random()*TAU
    const depth=opt.depth??.49,fine=!!opt.fine,target=opt.coils?this.layers.curls:this.layers.locks
    const texOffset=this.random(),texSize=radiusAt(opt.width,.47)*(opt.coils?1.64:1.204)
    const gain=1+(this.a.highlights*.004)*this.random(),childSeed=this.random()
    const kind=opt.stubble?'stubble':opt.coils?'coil':opt.edge?'edge':fine?'wisp':'lock'
    const tail=opt.fringe??(free>0?.065:0),solid=Math.max(3,Math.round(steps*(1-tail)))
    const tip=opt.tip??.61,root=opt.root??.114
    const bands=brush.map(({p,n,across,span},i)=>{
      const f=i/steps,open=lerp(root,1,step(0,.146,f))
      const radius=radiusAt(opt.width,f)*open*(1+.085*sin(f*13+seed)+.044*sin(f*26.7-seed))*(1+.00176*(this.a.clumpSize-50))
      const width=radius*(.82-.0014*this.a.clumping)*(1-.988*step(tip,1.011,i/solid))
      const spread=radius*(1-(tail||fine?.548:.79)*step(tip,1.018,f))
      const tone=scale*(.96+.062*sin(seed+f*8)+.047*cos(f*17-seed))
      const t=lerp(start,end,f),flex=step(.23,.85,f)
      return {p,n,across,span,width,radius:spread,tone:tone*gain,t,flex,f}
    })
    this.clumps.push({rows:bands,kind,depth,guide,seed:childSeed,rootBlend:opt.rootBlend})
    if(!fine)target.grid(8,solid,(u,v)=>{
      const {p,n,across,span,width,tone,t,flex,f}=bands[Math.round(v*solid)]
      const phi=(u-.5)*TAU,ax=sin(phi),rise=cos(phi)
      // At exposed roots, only individual hairs should breach the skin.
      // Fade the occluding core in below them, never a flat cut tube end.
      const blend=opt.rootBlend?step(0,opt.rootBlend,f):1
      const q=p.clone().addScaledVector(across,width*ax*blend).addScaledVector(n,width*depth*rise*blend-.048*(1-blend))
      const light=(.73+.117*rise+.08*sin(u*14+v*1.8+seed))
      target.vertex(q,texOffset+u*texSize,span*.301,this.tone(t,tone*light),guide,f,flex)
    })
    return guide
  }
  finish(){
    const group=new T.Group();group.name='Groom · '+this.style
    const bounds=new T.Box3()
    group.userData={style:this.style,type:this.r.p.hair.type};this.r.group.add(group)
    for(const key of ['roots','locks','curls'] as const){
      const layer=this.layers[key];if(!layer.length)continue
      const geo=layer.geometry(),mat=keratin(key,this.rough,this.a.sheen,this.mid,this.style==='Buzz'||this.edge>.4)
      geo.computeBoundingBox();bounds.union(geo.boundingBox!)
      this.r.mesh(this.style+' · '+key,geo,mat,group)
      if(layer.weights.some((n,i)=>i%3===2&&n>0))this.dyn.bind(geo,Float32Array.from(layer.weights))
    }
    const hair=strands(this,group,this.clumps);if(hair)bounds.union(hair)
    return bounds
  }
}
