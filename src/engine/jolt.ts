import type Jolt from 'jolt-physics/wasm'
import wasm from 'jolt-physics/jolt-physics.wasm.wasm?url'
import {CapsuleGeometry,Group,Mesh,MeshBasicMaterial,ShaderMaterial,SphereGeometry} from 'three'
import type {Scene} from 'three'
import {Q,TAU,V,clamp,sideName,type Vec} from './math'
import type {Rig} from './human'
import type {Capsule,Volume} from './tissue'

// The official single-threaded WebAssembly binding doesn't require COOP/COEP.
// Share the module, never the character's bodies, constraints or velocities.
let api:typeof Jolt|undefined,loading:Promise<void>|undefined
export let joltFailed=false
export function unavailable(error:unknown){
  joltFailed=true
  console.warn('Jolt Physics unavailable. Using the built-in solver.',error)
}
export function loadJolt(){
  return loading??=import('jolt-physics/wasm').then(async ({default:init})=>{
    api=await init({locateFile:()=>wasm})
  }).catch(unavailable)
}

// Layer 0: floor. 1–5: torso, left/right arm and left/right leg. 6–10:
// corresponding surface masses. A mass must never hit its own support.
// 11: collision-free animation pins. 12: pelvic surface, shared between
// trunk and leg supports; only the arms and floor can press against it.
const layer=(part:string,side:number)=>part==='trunk'?1:(part==='arm'?2:4)+(side<0?1:0)
function world(J:typeof Jolt){
  const layers=13,settings=new J.JoltSettings(),pairs=new J.ObjectLayerPairFilterTable(layers)
  const broad=new J.BroadPhaseLayerInterfaceTable(layers,2)
  for(let i=0;i<layers;i++){
    const group=new J.BroadPhaseLayer(i?1:0)
    broad.MapObjectToBroadPhaseLayer(i,group);J.destroy(group)
    if(i>=6&&i<=10)for(let k=0;k<=5;k++)if(k!==i-5)pairs.EnableCollision(i,k)
  }
  for(const k of [0,2,3])pairs.EnableCollision(12,k)
  settings.mMaxBodies=128;settings.mMaxBodyPairs=512;settings.mMaxContactConstraints=512;settings.mMaxWorkerThreads=0
  settings.mBroadPhaseLayerInterface=broad;settings.mObjectLayerPairFilter=pairs
  settings.mObjectVsBroadPhaseLayerFilter=new J.ObjectVsBroadPhaseLayerFilterTable(broad,2,pairs,layers)
  const w=new J.JoltInterface(settings) // takes ownership of all three tables
  J.destroy(settings)
  // Jolt's usual 2 cm contact tolerance exceeds the radius of these probes.
  const physics=new J.PhysicsSettings()
  physics.mPenetrationSlop=.0007;physics.mSpeculativeContactDistance=.004;physics.mNumPositionSteps=4
  w.GetPhysicsSystem().SetPhysicsSettings(physics);J.destroy(physics)
  return w
}

const read=(v:Vec,p:Jolt.RVec3|Jolt.Vec3)=>v.set(p.GetX(),p.GetY(),p.GetZ())
type Link={body:Jolt.Body;pin:Jolt.Body;motor:Jolt.SixDOFConstraint;site:Volume;mass:number;radius:number}
type Block={body:Jolt.Body;radius:number;length:number;move:(dt:number)=>void}

export class JoltMotion {
  private sim:Jolt.JoltInterface
  private bodies:Jolt.BodyInterface
  private all:Jolt.Body[]=[]
  private v:Jolt.Vec3;private pos:Jolt.RVec3;private rot:Jolt.Quat
  private blocks:Block[]=[];private links:Link[]=[]
  private view?:Group
  private pulse=false
  get dynamic(){return this.links.length}
  get kinematic(){return this.blocks.length}
  private constructor(private J:typeof Jolt,private rig:Rig){
    this.sim=world(J);this.bodies=this.sim.GetPhysicsSystem().GetBodyInterface()
    this.v=new J.Vec3();this.pos=new J.RVec3();this.rot=new J.Quat(0,0,0,1)
  }
  static create(r:Rig,sites:Volume[],capsules:Capsule[]){
    if(!api||joltFailed)return
    let motion:JoltMotion|undefined
    try{
      motion=new JoltMotion(api,r)
      motion.setup(sites,capsules)
      return motion
    }catch(e){motion?.dispose();unavailable(e)}
  }
  private add(shape:Jolt.Shape,mode:number,group:number,mass=0){
    const {J,bodies}=this
    const cfg=new J.BodyCreationSettings(shape,this.pos,this.rot,mode,group)
    if(mass){
      cfg.mOverrideMassProperties=J.EOverrideMassProperties_CalculateInertia
      cfg.mMassPropertiesOverride.mMass=mass;cfg.mAllowSleeping=false
      cfg.mLinearDamping=0;cfg.mFriction=.34;cfg.mRestitution=.035
    }
    const body=bodies.CreateBody(cfg)
    J.destroy(cfg) // the body holds the shape reference
    bodies.AddBody(body.GetID(),mode===J.EMotionType_Static?J.EActivation_DontActivate:J.EActivation_Activate)
    this.all.push(body)
    return body
  }
  private setup(sites:Volume[],capsules:Capsule[]){
    const {J,rig:r,pos,rot,v}=this,unit=r.h/4.4
    v.Set(6,.1,6);pos.Set(0,-.1,0)
    this.add(new J.BoxShape(v,.005),J.EMotionType_Static,0)
    // Bind the shapes in metres. MoveKinematic sweeps from the last pose
    // over the same interval that the driven skin and fabric are advancing.
    const block=(first:string,last:string,width:number,group:number,shift=0)=>{
      const a=r.b(first),b=r.b(last),p=new V(),line=new V(),q=new Q()
      const axis=new V(0,1,0),delta=new Q()
      const radius=width*r.scale,length=r.at(first).distanceTo(r.at(last))*r.scale
      const target=()=>{
        p.setFromMatrixPosition(a.matrixWorld);line.setFromMatrixPosition(b.matrixWorld).sub(p)
        // Parallel-transport the capsule axis. Realigning from world up on
        // each sample gives a dangling limb a spurious spin at vertical.
        p.addScaledVector(line,.5+shift);line.normalize()
        q.premultiply(delta.setFromUnitVectors(axis,line)).normalize();axis.copy(line)
        pos.Set(p.x,p.y,p.z);rot.Set(q.x,q.y,q.z,q.w)
      }
      target()
      const body=this.add(new J.CapsuleShape(length/2,radius),J.EMotionType_Kinematic,group)
      this.blocks.push({body,radius,length,move:dt=>{
        target()
        if(read(line,body.GetPosition()).distanceToSquared(p)>.45**2)this.bodies.SetPositionAndRotation(body.GetID(),pos,rot,J.EActivation_Activate)
        this.bodies.MoveKinematic(body.GetID(),pos,rot,dt)
      }})
    }
    for(const c of capsules)block(c.first,c.last,c.radius,layer(c.part,c.side))
    block('upperleg01_L','upperleg01_R',.68*unit,1)
    block('spine01','neck03',.485*unit,1)
    block('neck03','head',r.skull.rx,1,1.5)
    for(const s of [1,-1]){
      const side=sideName(s),group=layer('leg',s)
      block('lowerleg01'+side,'foot'+side,.47*unit,group)
      block('foot'+side,'toe2-1'+side,r.footWidth*.33,group)
    }
    rot.Set(0,0,0,1)
    for(const site of sites){
      const {region,center,previous:p,offset:d}=site
      const part=region==='Upper arms'?'arm':region==='Chest'||region==='Abdomen'?'trunk':'leg'
      const radius=clamp(.118*site.width*r.scale,.007,.016)
      const mass=clamp(360*site.width**2*site.length*r.scale**3,.09,1.8)
      pos.Set(p.x,p.y,p.z)
      const pin=this.add(new J.EmptyShape(),J.EMotionType_Kinematic,11)
      pos.Set(p.x+d.x,p.y+d.y,p.z+d.z)
      const body=this.add(new J.SphereShape(radius),J.EMotionType_Dynamic,region==='Hips'?12:5+layer(part,center.x),mass)
      const cfg=new J.SixDOFConstraintSettings(),limit=site.limit*r.scale
      cfg.mSpace=J.EConstraintSpace_LocalToBodyCOM
      for(let axis=0;axis<3;axis++)cfg.SetLimitedAxis(axis,-limit,limit)
      const motor=J.castObject(cfg.Create(pin,body),J.SixDOFConstraint)
      J.destroy(cfg);this.sim.GetPhysicsSystem().AddConstraint(motor)
      for(let axis=0;axis<3;axis++)motor.SetMotorState(axis,J.EMotorState_Position)
      this.links.push({site,body,pin,motor,mass,radius})
    }
  }
  impulse(){this.pulse=true}
  step(dt:number,steps:number,rigidity:number,loss:number,elasticity:number){
    const {J,sim,bodies,pos,rot,v}=this,tmp=new V()
    for(const c of this.blocks)c.move(dt)
    rot.Set(0,0,0,1)
    for(const {site:q,body,pin,motor,mass} of this.links){
      const a=q.previous,d=q.offset,u=q.velocity,limit=q.limit*this.rig.scale
      pos.Set(a.x,a.y,a.z)
      if(read(tmp,pin.GetPosition()).distanceToSquared(a)>.45**2){
        bodies.SetPosition(pin.GetID(),pos,J.EActivation_Activate)
        bodies.SetPosition(body.GetID(),pos,J.EActivation_Activate)
      }
      bodies.MoveKinematic(pin.GetID(),pos,rot,dt)
      // Skin transport is shared motion. The relative force includes the
      // missing root acceleration of in-place walks and strafes.
      read(tmp,pin.GetLinearVelocity()).add(u);v.Set(tmp.x,tmp.y,tmp.z);body.SetLinearVelocity(v)
      const force=q.inertia,gain=q.gain
      body.GetMotionProperties().SetGravityFactor(gain)
      v.Set(force.x*mass*gain,force.y*mass*gain,force.z*mass*gain);body.AddForce(v)
      if(this.pulse){const j=mass*Math.sqrt(gain);v.Set(j,1.72*j,-.38*j);body.AddImpulse(v)}
      const strain=1+.42*d.lengthSq()/(limit*limit*(.3+elasticity))
      const hz=q.frequency*Math.sqrt(rigidity*strain)/TAU
      for(let axis=0;axis<3;axis++){
        const spring=motor.GetMotorSettings(axis).mSpringSettings
        spring.mFrequency=hz;spring.mDamping=loss/Math.sqrt(strain)
      }
    }
    this.pulse=false
    sim.Step(dt,steps)
    for(const {site:q,body,pin,radius} of this.links){
      read(q.offset,body.GetPosition()).sub(q.previous)
      read(q.velocity,body.GetLinearVelocity()).sub(read(tmp,pin.GetLinearVelocity()))
      if(!Number.isFinite(q.offset.lengthSq()+q.velocity.lengthSq()))throw Error('Invalid Jolt body state')
      // Per-axis joint limits form a box. Feed the tighter, spherical skin
      // budget back into the world even when a kinematic contact wins.
      if(q.confine(this.rig.scale,radius)){
        tmp.addVectors(q.previous,q.offset);pos.Set(tmp.x,tmp.y,tmp.z)
        bodies.SetPosition(body.GetID(),pos,J.EActivation_Activate)
      }
    }
  }
  // Diagnostic shapes live outside the character hierarchy and never become
  // skin, export geometry or pickable accessories. Both transforms are Jolt's.
  show(scene:Scene,visible:boolean){
    if(!visible){this.view?.removeFromParent();return}
    if(!this.view){
      const view=this.view=new Group()
      const shell=new ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,
        vertexShader:`varying vec3 n; void main(){ n=normalMatrix*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader:`varying vec3 n; void main(){ float rim=1.-smoothstep(.12,.51,abs(normalize(n).z));gl_FragColor=vec4(.24,.92,.82,.18+rim*.76); }`})
      const core=new MeshBasicMaterial({color:0xff783f,transparent:true,depthTest:false,depthWrite:false,toneMapped:false})
      for(const b of this.blocks)view.add(new Mesh(new CapsuleGeometry(b.radius,b.length,6,20),shell))
      for(const b of this.links)view.add(new Mesh(new SphereGeometry(b.radius,12,8),core))
      view.children.forEach((m,i)=>m.renderOrder=i<this.blocks.length?91:92)
    }
    if(!this.view.parent)scene.add(this.view)
    this.view.children.forEach((m,i)=>{
      const b=(this.blocks[i]??this.links[i-this.blocks.length]).body,q=b.GetRotation()
      read(m.position,b.GetPosition());m.quaternion.set(q.GetX(),q.GetY(),q.GetZ(),q.GetW())
    })
  }
  dispose(){
    this.view?.removeFromParent()
    this.view?.children.forEach(m=>{if(m instanceof Mesh){m.geometry.dispose();m.material.dispose()}})
    const {sim,bodies,J}=this
    for(const l of this.links)sim.GetPhysicsSystem().RemoveConstraint(l.motor)
    for(const b of this.all){const id=b.GetID();bodies.RemoveBody(id);bodies.DestroyBody(id)}
    J.destroy(this.v);J.destroy(this.pos);J.destroy(this.rot);J.destroy(sim)
  }
}
