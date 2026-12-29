import * as T from 'three'
import { V,Q,sin,cos,abs,max,min,TAU,step,clamp,sideName,type Vec } from './math'
import type { Rig } from './human'
import {worn} from '../baseLayers'
import {isSkirt,shoeLift} from '../fashion'
import {cutDelta,soften} from '../ranges'
import {clipFor,libraryPose} from './motionLibrary'
export const duration:Record<string,number>={Idle:5,Walk:1.14,Run:.78,Turn:3.6,Crouch:3.2,Jump:1.84,'Arm swing':3,Sit:3.3,Stand:3.1,Still:1}
for(const [name,clip] of clipFor)duration[name]=clip.duration
const up=new V(0,1,0),across=new V(1,0,0),forward=new V(0,0,1)
const rot=(axis:Vec,v:number)=>new Q().setFromAxisAngle(axis,v)
const align=(a:Vec,b:Vec)=>new Q().setFromUnitVectors(a.clone().normalize(),b.clone().normalize())
export function pose(r:Rig,motion:string,phase:number,travel=false,mirror=motion===r.p.motion&&!!r.p.mirrored){
 const clip=clipFor.get(motion)
 if(clip)return libraryPose(r,clip,phase,travel,mirror)
 // A library take also animates the clavicles, spine and toe chains.
 r.lateral=0
 for(const bone of r.bones)bone.quaternion.identity()
 const still=motion==='Still',jump=motion==='Jump',arms=motion==='Arm swing'
 const {p}=r,t=still?0:phase*TAU,walk=motion==='Walk',run=motion==='Run',moving=walk||run,turn=motion==='Turn',breath=sin(t),cfg=p.pose
 // The pelvis and free cloth must fall under the same gravity. Preserve the
 // jump height, varying time aloft with the rig's actual size in metres.
 const rise=2.55*.81,span=jump?Math.sqrt(8*rise*r.scale/9.81)/duration.Jump:1
 const launch=.449-.5*span,land=launch+span,flight=jump?clamp((phase-launch)/span):0
 const arc=4*flight*(1-flight),tuck=(2.55-rise)*arc*arc
 // Build velocity before liftoff and absorb it with the knees on contact.
 const push=.38*span,brake=.32*span
 const load=!jump?0:phase<launch?.44*step(0,launch-push,phase)*(1-clamp(1+(phase-launch)/push)**3)
   :.331*(1-clamp(1-(phase-land)/brake)**3.2)*step(.93,land+brake,phase)
 const armLift=jump?1.72*step(launch-push-.03,.447,phase)*step(land+brake+.056,.478,phase):0
 const seated=motion==='Sit'?step(.08,.56,phase):motion==='Stand'?step(.78,.13,phase):0
 const squat=motion==='Crouch'?(1-cos(t))*.5:load+seated*.48
 const twist=turn?t:0,sway=still?0:moving?sin(t)*.145:turn?sin(4*t)*.175:((p.male?.105:.222)+.033*sin(t))*(1-squat),roll=still?0:moving?.055*sin(t):(p.male?.018:.044)+.007*breath
 const root=r.root,rootRot=rot(up,twist+(still?0:moving?.119*cos(t):-.13)).multiply(rot(forward,roll)),hipOrigin=new V(sway,0,-squat*1.48-seated*2.27).applyAxisAngle(up,twist), stride=run?2.92:2.11
 root.quaternion.copy(rootRot)
 const legs=[];let reach=100
 for(const s of [1,-1]){
  const side=sideName(s),thigh='upperleg01'+side,knee='lowerleg01'+side,foot='foot'+side,a=r.at(thigh),b=r.at(knee),c=r.at(foot),l1=a.distanceTo(b),l2=b.distanceTo(c),f=(phase+(s>0?.5:0))%1
  const contact=run?.36:.6, q=clamp((f-contact)/(1-contact)),k=step(0,1,q), z= moving?stride*(f<contact?1-2*f/contact:-1+2*k):s*(.36-squat*.28)
  const lift=moving?(run?2.18:.83)*sin(Math.PI*q)*(1+.25*sin(TAU*q)):rise*arc+tuck
  // Alternate planted and pivoting feet. A planted foot's angular velocity is zero.
  const turnPhase=phase*4+(s>0?.75:.25),swingStep=step(.5,1,turnPhase%1)
  const feetYaw=turn?Math.PI/2*(Math.floor(turnPhase)+swingStep-(s>0?.5:0)):twist
  const stance=(moving?-.39:p.male?.013-s*.053:-.078-s*.095)+r.thighEase*(moving?.74:1)
  const A=a.clone().applyQuaternion(rootRot).add(hipOrigin),C=new V(s*soften(abs(a.x)*.82+.47+(cutDelta(cfg.stance)+2)*.017+stance,.835,.49),c.y-r.ground+lift,turn?0:z+.11).applyAxisAngle(up,feetYaw)
  if(turn)C.y+=.47*sin(Math.PI*swingStep);const maxReach=Math.sqrt(max(.001,(l1+l2-.01)**2-(C.x-A.x)**2-(C.z-A.z)**2))
  reach=min(reach,maxReach+C.y-A.y);legs.push({s,side,thigh,knee,foot,a,b,c,A,C,l1,l2,feetYaw,q})
 }
 const height=reach-(moving?(run?.47:.12)*(.52+.48*cos(t*2+.5)):.011+.004*breath)-2.43*squat-1.88*seated-tuck
 root.position.copy(hipOrigin);root.position.y=height
 const setAbs=(bone:string,global:T.Quaternion,parent:T.Quaternion)=>r.b(bone).quaternion.copy(parent).invert().multiply(global)
 for(const {s,thigh,knee,foot,a,b,c,A,C,l1,l2,feetYaw,q}of legs){
  A.y+=height;const dir=C.clone().sub(A),d=dir.length();dir.normalize();const aid=new V(s*(.091+squat*.21),0,1).applyAxisAngle(up,twist);aid.addScaledVector(dir,-dir.dot(aid)).normalize()
  const proj=(l1*l1-l2*l2+d*d)/(2*d),B=A.clone().addScaledVector(dir,proj).addScaledVector(aid,Math.sqrt(max(0,l1*l1-proj*proj)))
  const hipQ=align(b.clone().sub(a),B.clone().sub(A).applyAxisAngle(up,-twist)).premultiply(rot(up,twist)),shinQ=align(c.clone().sub(b),C.clone().sub(B).applyAxisAngle(up,-twist)).premultiply(rot(up,twist))
  setAbs(thigh,hipQ,rootRot);setAbs(knee,shinQ,hipQ);setAbs(foot,rot(up,feetYaw+s*.097).multiply(rot(across,moving?(run?.79:.31)*sin(Math.PI*q)*(1+.23*sin(TAU*q)):0)),shinQ)
  for(let j=1;j<6;j++)r.b('toe'+j+'-1'+sideName(s)).rotation.x=moving&&!p.outfit.shoes?-.19*sin(Math.PI*q):0
 }
 const lean=(cfg.lean-50)*.004+(run?.23:walk?.06:0)+squat*.46+seated*(.19-.29*seated), chest=rot(up,twist+(still?0:moving?-.115*cos(t):-.083+.022*breath)).multiply(rot(across,lean-.021*breath)).multiply(rot(forward,-roll*.79))
 const spine=rootRot.clone().slerp(chest,.46);setAbs('spine03',spine,rootRot);setAbs('spine02',chest,spine)
 const joint=(value:number,scale:number,stop:number)=>Math.sign(value-50)*soften(abs(value-50)*scale,50*scale,stop)
 const head=rot(up,twist+joint(cfg.turn,.017,2.05)+.028*sin(t+.7)+.139).multiply(rot(across,.032+joint(cfg.look,.009,1.33)+.014*breath+lean*.22)).multiply(rot(forward,joint(cfg.tilt,.009,1.17)-.057));const neck=chest.clone().slerp(head,.49);setAbs('neck01',neck,chest);setAbs('head',head,neck)
 const outfit=worn(p)
 for(const s of [1,-1]){
  const suffix=sideName(s),u='upperarm01'+suffix,l='lowerarm01'+suffix,w='wrist'+suffix,a=r.at(u),b=r.at(l),c=r.at(w),angle=moving?-s*cos(t-(run?-.41:.25))*(run?.85:.46):s*.087+breath*.013
  const sweep=arms?(1-cos(t))*.5:0
  const spread=(p.male?.225:.284)+.042*s+(cfg.arms-35)*.0078+max(0,(p.shape.weight-67)*.0029)+.19*step(94,300,p.shape.muscle)+(outfit.outer?.08:0)+(outfit.dress||isSkirt(outfit.bottom?.id)?.19:0)+.527*sweep,swing=squat*1.36-angle-(run?.45:walk?.18:.082)+1.35*sweep+(arms?.225*s*sin(t):0)+armLift-1.07*load
  // Distribute the extra hip clearance across both arm segments, not the wrist joint.
  const ease=r.armEase*step(63,36,cfg.arms)*(1-.79*squat)
  const extra=.386*step(100,300,cfg.arms),abduct=Math.atan(spread+ease)+extra
  const dir=new V(sin(abduct)*s,-cos(swing)*cos(abduct),sin(swing)*cos(abduct))
  const bend=soften(.314+(cutDelta(cfg.elbows)+14)*.014+(run?1.04:walk?.21:0)+squat*.29+.884*sweep+(arms?.173*s*sin(t):0),2.12,2.78)
  const foreAngle=Math.atan(.037-.047*s+(cfg.arms-35)*.009+ease*.92)+extra
  const fore=new V(sin(foreAngle)*s,-cos(swing+bend)*cos(foreAngle),sin(swing+bend)*cos(foreAngle))
  const armQ=align(b.clone().sub(a),dir),lowerQ=align(c.clone().sub(b).applyQuaternion(armQ),fore).multiply(armQ)
  const pivot=rot(up,twist+(moving?-.09*cos(t):-.07)),upper=pivot.clone().multiply(armQ),lower=pivot.clone().multiply(lowerQ)
  setAbs(u,upper,chest);setAbs(l,lower,upper);r.b(w).rotation.set(.1,.105*s,-s*.045)
  for(let finger=1;finger<=5;finger++)for(let part=1;part<=3;part++){const bone=r.b('finger'+finger+'-'+part+suffix);const curl=soften(cfg.hands*.0034*(finger===1?.15:finger*.28)*(part===2?1.5:1),1.16,1.75);bone.rotation.set(-.15*curl,0,-s*curl)}
 }
 const distance=moving?stride*2/(run?.36:.6):0
 if(travel)root.position.z+=phase*distance
 const shoes=p.outfit.shoes?.id;root.position.y+=shoes?shoeLift(shoes):.003
 r.expression(.87*step(.76,.779,phase)*step(.801,.782,phase));r.group.updateMatrixWorld(true);r.skeleton.update()
 // The preview walks in place. Return the missing root speed in metres/s
 // so the fabric still experiences the air it would move through.
 return travel?0:distance*r.scale/duration[motion]
}
export function animateClip(r:Rig,motion:string,travel:boolean){const frames=clipFor.has(motion)?clipFor.get(motion)!.frames-1:Math.ceil(duration[motion]*24),times:number[]=[],q=r.bones.map(()=>[] as number[]),positions:number[]=[],morph:number[]=[]
 for(let i=0;i<=frames;i++){const t=i/frames;pose(r,motion,t,travel);times.push(t*duration[motion]);r.bones.forEach((b,j)=>q[j].push(...b.quaternion.toArray()));positions.push(...r.root.position.toArray());morph.push(...(r.body?.morphTargetInfluences||[]))}
 const tracks:T.KeyframeTrack[]=[new T.VectorKeyframeTrack(r.root.name+'.position',times,positions)]
 // Constant tracks matter too: a stationary joint must not inherit the
 // fingers, shoulders or spine of the pose displayed at export time.
 r.bones.forEach((b,i)=>{
  if(/^(root|spine|head|neck01|clavicle|upperarm01|lowerarm01|wrist|finger|upperleg01|lowerleg01|foot|toe\d-1)/.test(b.name))tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,q[i]))
 })
 tracks.push(new T.NumberKeyframeTrack('Character.morphTargetInfluences',times,morph))
 return new T.AnimationClip(motion,duration[motion],tracks).optimize()
}
