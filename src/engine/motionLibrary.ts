import {gunzipSync} from 'fflate'
import catalog from './motions.json'
import {V,Q,abs,clamp,lerp,max,min,step,sideName,type Vec} from './math'
import type {Rig} from './human'
import {isSkirt,shoeLift} from '../fashion'
import {cutDelta} from '../ranges'

// JAKL Studios, Motion Library. The FBXs are sampled at their original 30 Hz,
// Y-up, centimetres. See /data/motions-license.txt for provenance and terms.
let frames=0
export const library=catalog.map((entry,i)=>{
 const first=frames;frames+=entry.frames
 return {...entry,id:i+1,first,duration:(entry.frames-1)/30}
})
export type Motion=typeof library[number]
export const clipFor=new Map(library.map(m=>[m.name,m]))
// Keep old projects, shortcuts and the secondary-motion tests working.
clipFor.set('Walk',library[0]);clipFor.set('Run',library[10]);clipFor.set('Sit',library[105]);clipFor.set('Stand',library[146])

// 24 trajectory, effector and contact samples, then 54 xyzw rotations.
// Channel-major signed deltas keep the entire library under 3 MB in transit.
export const stride=240
let bank:Int16Array
export function samples(){return bank}
export async function loadMotions(){
 const response=await fetch('/data/motions.bin')
 if(!response.ok)throw Error('Motion library unavailable')
 const raw=gunzipSync(new Uint8Array(await response.arrayBuffer()))
 if(raw.byteLength!==2*stride*frames)throw Error('Incomplete motion library')
 const packed=new Int16Array(raw.buffer,raw.byteOffset,frames*stride),data=new Int16Array(packed.length)
 for(let c=0,i=0;c<stride;c++){
  let value=0
  for(let j=c;j<data.length;j+=stride)data[j]=value+=packed[i++]
 }
 bank=data
}

const down=new V(0,-1,0),axisX=new V(1,0,0),axisZ=new V(0,0,1)
const spine=['root','spine05','spine04','spine03','spine02','spine01','neck01','head']
const local=(parent:InstanceType<typeof Q>,world:InstanceType<typeof Q>)=>parent.clone().invert().multiply(world)
const fromRest=(v:Vec)=>new Q().setFromUnitVectors(v.normalize(),down)
const legLength=(r:Rig)=>r.hip.distanceTo(r.at('lowerleg01_L'))+r.ankle.distanceTo(r.at('lowerleg01_L'))
export const unitFor=(r:Rig)=>legLength(r)/85.5592

// Support radius of the rotated sole. Pivot on the heel, toe or outside edge
// instead of constraining an ankle to one height throughout a stride.
export function sole(r:Rig,q:InstanceType<typeof Q>){
 const {x,y,z,w}=q,front=2*(w*x-y*z),up=1-2*(x*x+z*z),roll=abs(2*(x*y+w*z))
 const shoes=r.p.outfit.shoes?.id,length=r.footLen+(shoes?.26:0)
 const base=(r.ankle.y-r.ground+(shoes?shoeLift(shoes):.003))*up
 return base+length*max(-.219*front,.59*front,.748*front-.05)+roll*(.41*r.footWidth)
}

// The supporting surface switches from the feet to the palms, shoulder or
// back during floor work. Sample original cage vertices, never simulated
// offsets, so a different build or limb length does not make a pose float.
function supportGap(r:Rig){
 const p=r.tissue?.rest??r.body!.geometry.attributes.position.array
 const {links,ids,weights}=r.t,m=r.skeleton.boneMatrices!
 let low=Infinity
 for(let i=0,k=0;i<links.length;i+=4,k+=3){
  const v=links[i]
  if(links[i+1]!==v||links[i+2]!==v||links[i+3]!==v||p[k+1]<r.ankle.y+.54)continue
  let y=0
  for(let j=i;j<i+4;j++)if(weights[j]){
   const b=16*ids[j]
   y+=weights[j]*(p[k]*m[b+1]+p[k+1]*m[b+5]+p[k+2]*m[b+9]+m[b+13])
  }
  low=min(low,y)
 }
 return low/r.scale
}

/** Each arm and leg frame points down its shaft. Correct to the character's
 * actual rest axes, including edited leg balance and widened hip sockets.
 * No source translations are copied onto the character's limb bones. */
export function libraryPose(r:Rig,clip:Motion,phase:number,travel:boolean,mirror:boolean){
 const cursor=clamp(phase)*(clip.frames-1),i=min(Math.floor(cursor),clip.frames-2)
 const a=(clip.first+i)*stride,b=a+stride,t=cursor-i,sign=mirror?-1:1
 const read=(k:number)=>lerp(bank[a+k],bank[b+k],t)
 const xyz=(k:number)=>new V(sign*read(k),read(k+1),read(k+2))
 const rot=(j:number)=>{
  const k=24+4*j
  const q=new Q().fromArray(bank,a+k).normalize().slerp(new Q().fromArray(bank,b+k).normalize(),t)
  if(mirror){q.y=-q.y;q.z=-q.z}
  return q
 }
 const {root,p}=r,cfg=p.pose,unit=unitFor(r),shoes=p.outfit.shoes?.id
 const lift=r.ankle.y-r.ground+(shoes?shoeLift(shoes):.003)-8.238*unit
 const path=xyz(3).multiplyScalar(unit/8)
 root.position.copy(xyz(0)).multiplyScalar(unit/64);root.position.y+=lift
 const chest=new Q()
 for(let j=0;j<spine.length;j++){
  const q=rot(j);r.b(spine[j]).quaternion.copy(q)
  if(j<6)chest.multiply(q)
 }
 r.b('spine03').rotateX((cfg.lean-50)*.004)
 r.b('head').rotateY(clamp((cfg.turn-50)*.017,-2,2)).rotateX((cfg.look-50)*.009).rotateZ((cfg.tilt-50)*.009)
 const legs=[]
 let lower=0
 for(const side of [1,-1]){
  const suffix=sideName(side),index=side*sign>0?0:1,j=8+23*index
  const thigh='upperleg01'+suffix,knee='lowerleg01'+suffix,foot='foot'+suffix
  const hip=r.at(thigh),shin=r.at(knee),ankle=r.at(foot),l1=hip.distanceTo(shin),l2=shin.distanceTo(ankle)
  const hipPos=hip.clone().applyQuaternion(root.quaternion).add(root.position)
  const target=xyz(6+3*index).multiplyScalar(unit/64).add(root.position)
  const thighQ=rot(j),shinQ=rot(j+1),footQ=rot(j+2),toes=rot(j+3)
  // A rigid outsole rolls as a unit instead of flexing at the ball.
  if(shoes)footQ.slerp(footQ.clone().multiply(toes),.19)
  const contact=clamp(read(20+index)/1024),clearance=max(0,read(18+index)*unit/64-path.y)
  const support=sole(r,footQ),grounded=max(contact,step(12,1,clearance/unit))
  target.y=max(support,lerp(target.y,support+clearance,grounded))
  const widen=r.thighEase+.54*(abs(hip.x)-9.97*unit)+(cutDelta(cfg.stance)+2)*.014
  const right=axisX.clone().applyQuaternion(root.quaternion);right.y=0
  target.addScaledVector(right,side*widen)
  const reach=Math.sqrt(max(0,(l1+l2-.007)**2-(target.x-hipPos.x)**2-(target.z-hipPos.z)**2))
  lower=min(lower,max(-.48,target.y+reach-hipPos.y)*grounded)
  legs.push({hipPos,target,hip,shin,ankle,l1,l2,thighQ,shinQ,footQ,thigh,knee,foot,grounded})
  for(let k=1;k<=5;k++){
   const toe=r.b('toe'+k+'-1'+suffix).quaternion
   if(shoes)toe.identity();else toe.copy(toes)
  }
  const clav=rot(j+4),u='upperarm01'+suffix,l='lowerarm01'+suffix,h='wrist'+suffix
  const upper=rot(j+5),fore=rot(j+6),hand=rot(j+7)
  const drape=p.outfit.dress||isSkirt(p.outfit.bottom?.id)?.085:p.outfit.outer?.045:0
  const ease=(r.armEase+drape)*step(-.12,-.83,down.clone().applyQuaternion(upper).y)
  const swing=new Q().setFromAxisAngle(axisZ.clone().applyQuaternion(chest),side*(ease+.007*(cutDelta(cfg.arms)+15)))
  const bend=new Q().setFromAxisAngle(axisX.clone().applyQuaternion(chest),-.011*(cutDelta(cfg.elbows)+14))
  upper.multiply(fromRest(r.at(l).clone().sub(r.at(u)))).premultiply(swing)
  fore.multiply(fromRest(r.at(h).clone().sub(r.at(l)))).premultiply(bend).premultiply(swing)
  hand.premultiply(bend).premultiply(swing)
  r.b('clavicle'+suffix).quaternion.copy(local(chest,clav))
  r.b(u).quaternion.copy(local(clav,upper));r.b(l).quaternion.copy(local(upper,fore));r.b(h).quaternion.copy(local(fore,hand))
  for(let k=0;k<15;k++){
   const finger=r.b('finger'+(1+Math.floor(k/3))+'-'+(1+k%3)+suffix)
   finger.quaternion.copy(rot(j+8+k));finger.rotateZ(-side*(cutDelta(cfg.hands)+7)*(k<3?.0006:.003))
  }
 }
 // Analytic two-link reconstruction. Preserve the captured knee plane and
 // axial twist even as the support point and segment lengths change.
 const hands=(read(1)+min(read(13),read(16)))/64
 for(let pass=0;pass<2;pass++){
  root.position.y+=lower
  for(const {hipPos:A,target,hip,shin,ankle,l1,l2,thighQ,shinQ,footQ,thigh,knee,foot,grounded} of legs){
   A.y+=lower
   if(pass)target.y=max(sole(r,footQ),target.y+lower*(1-grounded))
   const dir=target.clone().sub(A),len=clamp(dir.length(),abs(l1-l2)+.0001,l1+l2-.0001);dir.normalize()
   const u=down.clone().applyQuaternion(thighQ),v=down.clone().applyQuaternion(shinQ)
   const pole=u.clone().addScaledVector(dir,-dir.dot(u))
   if(pole.lengthSq()<.0025){pole.copy(axisZ).applyQuaternion(thighQ);pole.addScaledVector(dir,-pole.dot(dir))}
   const d=(l1*l1-l2*l2+len*len)/(2*len)
   const toKnee=pole.normalize().multiplyScalar(Math.sqrt(max(0,l1*l1-d*d))).addScaledVector(dir,d)
   const toAnkle=dir.multiplyScalar(len).sub(toKnee)
   const upper=new Q().setFromUnitVectors(u,toKnee.normalize()).multiply(thighQ).multiply(fromRest(shin.clone().sub(hip)))
   const lowerLeg=new Q().setFromUnitVectors(v,toAnkle.normalize()).multiply(shinQ).multiply(fromRest(ankle.clone().sub(shin)))
   r.b(thigh).quaternion.copy(local(root.quaternion,upper))
   r.b(knee).quaternion.copy(local(upper,lowerLeg));r.b(foot).quaternion.copy(local(lowerLeg,footQ))
  }
  if(pass||!r.body||hands>25&&read(1)>42*64)break
  r.group.updateMatrixWorld(true);r.skeleton.update()
  // Re-solve just the legs after adjusting the support height. Keep any
  // planted foot on the floor, but carry an airborne one with the pelvis.
  const gap=supportGap(r)-.009
  // Retain the source clearance as the fingers lift; fade the correction
  // out over the approach/release, not in a single contact frame.
  const correction=gap<0?-gap:min(0,max(0,hands-4)*unit-gap)
  lower=clamp(correction,-1.5,1.5)*(gap<0?max(step(25,12,hands),step(42,31,read(1)/64)):step(25,4,hands))
  if(abs(lower)<.0001)break
 }
 if(travel)root.position.add(path)
 const blink=(phase*clip.duration*.36+.31)%1
 r.expression(.84*step(.72,.749,blink)*step(.787,.752,blink))
 r.group.updateMatrixWorld(true);r.skeleton.update()
 r.lateral=travel?0:sign*read(22)*unit*r.scale/8
 return travel?0:read(23)*unit*r.scale/8
}
