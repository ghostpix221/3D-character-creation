// Port of SlimeCodex/Booboink site/js/{physics,figures,input}.js, cad0cb95.
// Copyright (c) 2026 SlimeCodex. MIT — see public/data/booboink-license.txt.
// A pair per fitted region, not the demo's single global pair of bones.
import {Euler,Matrix3,Matrix4,type PerspectiveCamera} from 'three'
import {Q,TAU,V,type Vec} from './math'
import type {Rig} from './human'
import type {Volume} from './tissue'

const OVERTRAVEL=1.3, DEPTH_GAIN=.5, PRESS_IN=.008, DAMPING_SPREAD=.1
const CONTACT_STIFFNESS=150, CONTACT_SOFT=.012, CONTACT_DRAG=30, CONTACT_MAX=.022
const SQUASH=.8, SUBSTEP_HZ=240, TIP_DAMPING=.2, TIP_TRAVEL=.012, TIP_SWING=4
const DRAG_GAIN=6, TILT_GAIN=.35
const front={hz:2,damping:.12,spread:.06,travel:.035,gap:.015,radius:.078,
  swing:2.5,slide:.85,followHz:3.3,followGain:.6,coupling:0,drag:0,driveGain:1,stop:0,reach:.085}
const rear={hz:1.62,damping:.16,spread:.14,travel:.033,gap:.005,radius:.091,
  swing:2.3,slide:.77,followHz:2.85,followGain:.54,coupling:22,drag:1.8,driveGain:.68,stop:.4,reach:.109}
const back=new Q(0,1,0,0),origin=new V(),turn=new Q(),angles=new Euler(),matrix=new Matrix4()
const lean=(travel:Vec,gain:number)=>turn.setFromEuler(angles.set(-travel.y*gain,travel.x*gain,0))

export class JiggleSpring {
  centre=new V();drive=new V();x=new V();v=new V();y=new V();u=new V()
  w=0;zeta=0
  private main=new Matrix3();private tip=new Matrix3();private follow=new V()
  constructor(readonly site:Volume,private rig:typeof front,private scale:number){
    site.spring=this
    this.centre.copy(site.center).multiplyScalar(scale)
    if(rig===rear)this.centre.applyQuaternion(back)
  }
  reset(){this.x.setScalar(0);this.v.setScalar(0);this.y.setScalar(0);this.u.setScalar(0)}
  // Unit response at the reference fit and 100% studio settings.
  get response(){return this.site.gain/(this.rig===front?.79:.74)}
  nudge(velocity:Vec){this.v.addScaledVector(velocity,Math.sqrt(this.response)).clampLength(0,2.5)}
  // Virtual parent and follower transforms, about the fitted pole. Keep
  // the studio's actual skeleton and bind matrices untouched.
  pose(frame:InstanceType<typeof Q>,narrow:number,grow:number){
    const {site,rig,main,tip,follow}=this
    main.setFromMatrix4(matrix.compose(origin,lean(this.x,rig.swing),follow.set(narrow,grow,grow)))
    tip.setFromMatrix4(matrix.makeRotationFromQuaternion(lean(this.y,TIP_SWING)))
    for(const k of [0,4,8])tip.elements[k]-=1
    tip.premultiply(main)
    follow.copy(this.y).applyMatrix3(main)
    for(const k of [0,4,8])main.elements[k]-=1
    const arm=rig===front?.045:.058
    site.offset.set(0,0,arm).applyMatrix3(main).addScaledVector(this.x,rig.slide).addScaledVector(follow,.82).applyQuaternion(frame)
    site.velocity.copy(this.v).multiplyScalar(rig.slide+rig.swing*arm).addScaledVector(this.u,.82).applyQuaternion(frame)
    // The subdivided mesh can have a smaller travel budget than the demo
    // bones. Ease into it without clipping the spring's oscillation.
    const d=site.offset,v=site.velocity,r2=d.lengthSq(),ratio=r2/(site.limit*this.scale)**2
    const factor=(1+ratio*ratio)**(-.25)
    if(r2>0)v.addScaledVector(d,-(1-factor**4)*d.dot(v)/r2).multiplyScalar(factor)
    d.multiplyScalar(factor)
    follow.multiplyScalar(1/this.scale)
  }
  deform(p:Float32Array,data:Float32Array){
    const {x,y,z}=this.site.local,sign=this.rig===front?1:-1,a=new V(),b=new V()
    // Local already includes the pole's lag. Blend the rest of the tip
    // transform out toward the rim on both the skin and its garment panels.
    for(let i=0;i<data.length;i+=8){
      const k=data[i],w=data[i+1],share=.82*Math.sqrt(w)
      a.set(sign*data[i+2],data[i+3],sign*data[i+4])
      b.copy(a).applyMatrix3(this.tip).multiplyScalar(share).addScaledVector(this.follow,share-.82)
      a.applyMatrix3(this.main).add(b)
      p[k]+=w*(x+sign*a.x);p[k+1]+=w*(y+a.y);p[k+2]+=w*(z+sign*a.z)
    }
  }
}

class Pair {
  readonly springs:JiggleSpring[]
  readonly frame=new Q();readonly inverse=new Q()
  private apart=new V();private link=new V();private force=new V();private lag=new V()
  private restGap:number;private press=0
  constructor(private r:Rig,sites:Volume[],readonly rig:typeof front){
    const region=rig===front?'Chest':'Hips'
    this.springs=sites.filter(q=>q.region===region).map(q=>new JiggleSpring(q,rig,r.scale))
    this.restGap=this.springs[0].centre.distanceTo(this.springs[1].centre)
  }
  private separate(){
    const [a,b]=this.springs
    const gap=this.apart.copy(a.centre).add(a.x).sub(b.centre).sub(b.x).length()
    if(gap>1e-8)this.apart.divideScalar(gap)
    else this.apart.subVectors(a.centre,b.centre).normalize()
    return gap
  }
  private closing(){return this.springs[0].v.dot(this.apart)-this.springs[1].v.dot(this.apart)}
  private contact(){
    this.press=Math.max(0,this.restGap-this.rig.gap-this.separate())
    if(!this.press)return 0
    return (CONTACT_STIFFNESS*this.press*(1+(this.press/CONTACT_SOFT)**2)-CONTACT_DRAG*this.closing())/2
  }
  private settle(){
    const [a,b]=this.springs,limit=this.restGap-this.rig.gap-CONTACT_MAX,gap=this.separate()
    if(gap>=limit)return
    a.x.addScaledVector(this.apart,(limit-gap)/2);b.x.addScaledVector(this.apart,(gap-limit)/2)
    const speed=this.closing()
    if(speed<0){a.v.addScaledVector(this.apart,-speed/2);b.v.addScaledVector(this.apart,speed/2)}
  }
  private step(dt:number,tipW:number){
    const {springs,rig,link,force,apart,lag}=this,[a,b]=springs,push=this.contact()
    link.subVectors(b.x,a.x).multiplyScalar(rig.coupling).addScaledVector(b.v,rig.drag).addScaledVector(a.v,-rig.drag)
    springs.forEach((s,i)=>{
      force.copy(s.drive).multiplyScalar(rig.driveGain);force.z*=DEPTH_GAIN
      lag.copy(force)
      const fraction=s.x.length()/rig.travel,stretch=1+fraction**2+rig.stop*fraction**6
      force.addScaledVector(s.x,-s.w*s.w*stretch).addScaledVector(s.v,-2*s.zeta*s.w)
      force.addScaledVector(apart,i===0?push:-push).addScaledVector(link,i===0?1:-1)
      lag.sub(force).multiplyScalar(rig.followGain)
      lag.addScaledVector(s.y,-tipW*tipW).addScaledVector(s.u,-2*TIP_DAMPING*tipW)
      // Extreme clip accelerations at 300% gain must not store unbounded
      // velocity against the travel stops.
      s.u.addScaledVector(lag,dt).clampLength(0,1.5);s.y.addScaledVector(s.u,dt).clampLength(0,TIP_TRAVEL)
      s.v.addScaledVector(force,dt).clampLength(0,2.5);s.x.addScaledVector(s.v,dt).clampLength(0,OVERTRAVEL*rig.travel)
      if(s.x.z< -PRESS_IN){s.x.z=-PRESS_IN;s.v.z=Math.max(s.v.z,0)}
    })
    this.settle()
  }
  advance(dt:number,rigidity:number){
    const {r,rig,frame,inverse}=this,{elasticity,damping}=r.p.tissue
    r.b(rig===front?'spine01':'root').getWorldQuaternion(frame)
    if(rig===rear)frame.multiply(back)
    inverse.copy(frame).invert()
    const rate=Math.sqrt(rigidity),loss=(.18+.0082*damping)/(.65+.0035*elasticity)
    this.springs.forEach((s,i)=>{
      s.w=TAU*rig.hz*(1+rig.spread*i)*rate
      s.zeta=rig.damping*(1+DAMPING_SPREAD*i)*loss
      // The two skinned accelerations already include the turn about the
      // torso. Compensate upright gravity as in Booboink's tilt input.
      s.drive.copy(s.site.inertia);s.drive.y-=9.81*TILT_GAIN
      s.drive.applyQuaternion(inverse);s.drive.y+=9.81*TILT_GAIN
      s.drive.multiplyScalar(s.response)
    })
    const n=Math.max(1,Math.round(dt*SUBSTEP_HZ))
    for(let i=0;i<n;i++)this.step(dt/n,TAU*rig.followHz*rate)
    const narrow=1-SQUASH*Math.min(this.press,CONTACT_MAX)/rig.radius,grow=1/Math.sqrt(narrow)
    for(const s of this.springs)s.pose(frame,narrow,grow)
  }
}

export class Booboink {
  private pairs:Pair[]
  constructor(r:Rig,sites:Volume[]){this.pairs=[new Pair(r,sites,front),new Pair(r,sites,rear)]}
  advance(dt:number,rigidity:number){for(const pair of this.pairs)pair.advance(dt,rigidity)}
  impulse(){
    for(const pair of this.pairs)for(const s of pair.springs)s.nudge(new V(-Math.sign(s.centre.x)*.34,.61,.08))
  }
  // Lock each pointer to the nearest visible side it began on. Use the
  // viewport, not the window, for projection and metres per pixel.
  grip(camera:PerspectiveCamera,rect:DOMRect,x:number,y:number){
    let best=Infinity,move:((dx:number,dy:number)=>void)|undefined
    const p=new V(),toEye=new V()
    for(const pair of this.pairs){
      const normal=new V(0,0,1).applyQuaternion(pair.frame)
      for(const s of pair.springs){
        p.addVectors(s.site.previous,s.site.offset)
        if(toEye.subVectors(camera.position,p).normalize().dot(normal)<-.12)continue
        p.applyMatrix4(camera.matrixWorldInverse)
        const metres=-2*p.z/(rect.height*camera.projectionMatrix.elements[5])
        if(metres<=0)continue
        p.applyMatrix4(camera.projectionMatrix)
        const d=Math.hypot(rect.left+(.5+.5*p.x)*rect.width-x,rect.top+(.5-.5*p.y)*rect.height-y)
        if(d>=best||d>Math.max(14,pair.rig.reach/metres))continue
        best=d
        move=(dx,dy)=>s.nudge(new V(dx,-dy,0).multiplyScalar(metres*DRAG_GAIN).applyQuaternion(camera.quaternion).applyQuaternion(pair.inverse))
      }
    }
    return move
  }
}
