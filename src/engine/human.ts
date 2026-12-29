import * as T from 'three'
import {V, C, type Vec, abs, max, min, bell, step, sideName, clamp} from './math'
import type { Template } from './template'
import type {SoftTissue} from './tissue'
import {setPreviewIndex} from './lod'
import {characters,type Project} from '../model'
import {axis,cutDelta,soften} from '../ranges'
export const expressions=['Smile','Frown','Blink','Surprise','Pout','Squint']
const scales:Record<string,number>={legLength:.57,handSize:.58,footSize:.52,fingers:.65,legs:.53,calves:.68,arms:.85,biceps:.85,glutes:.6,hips:.88,chest:.9,neck:.57,neckLength:.5,headWidth:.45,headHeight:.42,chinHeight:.55,jaw:.75,eyeSize:1.15,eyelids:.75,forehead:.55,eyeOuter:.6,earAngle:.75}
function add(d:Float32Array,arr:Int16Array,f:number){if(!f||!arr)return;for(let j=0;j<arr.length;j+=4){const a=arr[j]*3;d[a]+=arr[j+1]*f*.001;d[a+1]+=arr[j+2]*f*.001;d[a+2]+=arr[j+3]*f*.001}}
// Some targets end abruptly along one row of vertices. Spread only the
// additional displacement; don't blur the underlying face, hands or chest.
const features=new Set(['noseWidth','noseLength','noseDepth','tip','nostrils','upperLip','lowerLip','lipVolume','corners','mouth','browAngle','eyebrows','ears','earAngle','prominence','chin','chinHeight','eyeSize','eyeOuter','spacing','eyelids','handSize','fingers','footSize','neckLength','biceps','chest','hips','glutes','arms','legs','calves'])
function relaxFeatures(t:Template,base:Float32Array,extra:Float32Array){
 const faces=t.faces
 for(let pass=0;pass<21;pass++)for(let j=0;j<faces.length;j++){
  const k=pass%2?faces.length-j-1:j
  const i=faces[k]*3,b=faces[(k&~3)+(k+1)%4]*3
  const x=extra[i]-extra[b],y=extra[i+1]-extra[b+1],z=extra[i+2]-extra[b+2]
  const d=x*x+y*y+z*z
  if(d<1e-14)continue
  const edge=(base[i]-base[b])**2+(base[i+1]-base[b+1])**2+(base[i+2]-base[b+2])**2
  // The short edges along the lips and eyelids have less room to shear.
  const face=t.reg[faces[k]]===0
  const w=max(pass<7?(face?.07:.06):0,.5*(1-(face?.16:.31)*Math.sqrt(edge/d)))
  extra[i]-=w*x;extra[i+1]-=w*y;extra[i+2]-=w*z
  extra[b]+=w*x;extra[b+1]+=w*y;extra[b+2]+=w*z
 }
 for(let j=0;j<extra.length;j++)base[j]+=extra[j]
}
function shape(data:Template,p:Project){
 const v=data.pos.slice(),a=p.shape,sex=p.male?'m':'f',f=(n:string,k:number)=>add(v,data.deltas[n],k),signed=(n:string,k:number)=>f(n+(k>0?'+':'-'),abs(k))
 f('male',Number(p.male)); f(sex+'East',a.east*.01); f(sex+'West',a.west*.01); f(sex+'Form',.52)
 let extra:Float32Array|undefined
 function target(name:string,amount:number,relax=true){
  if(relax&&abs(amount)>1){
   add(extra??=new Float32Array(v.length),data.deltas[name+(amount>0?'+':'-')],(abs(amount)-1)*(scales[name]??1))
   amount=Math.sign(amount)
  }
  signed(name,amount*(scales[name]??1))
 }
 const mass=(a.weight-(p.male?76:61))/38+(a.fat-(p.male?17:23))/58
 target(sex+'Weight',soften(soften(mass,1.08,4.45),-.7,-1.42))
 // The source muscle target defines insertions, but also removes soft
 // tissue. Build the extra volume radially instead of inverting that tissue.
 target(sex+'Muscle',soften((a.muscle-40)/65,.94,1.78))
 const bulk=step(80,330,a.muscle),armBulk=step(100,335,a.arms??50)
 const flex=axis('biceps',a.biceps??50),insertion=soften(flex,1,1.32),bicepBulk=flex-insertion
 // Chest volume is applied with the other fitted curves, after subdivision.
 for(const [name,value]of Object.entries(a))if(name!=='bust'&&data.deltas[name+'+']){
  let amount=axis(name,value)
  // Keep the eyelid insertion below the independently drawn brow arch.
  if(name==='browAngle'||name==='eyebrows'&&amount<0)amount=Math.sign(amount)*soften(abs(amount),.86,1.109)
  if(name==='faceFat')amount=soften(amount,1.52,2.81)
  if(name==='arms')amount=soften(amount,1,1.46) // the source target also lengthens the humerus
  if(name==='biceps')amount=insertion
  target(name,amount,features.has(name))
 }
 for(const key of ['round','square','diamond','oval']){
  const weight=(a[key]||0)*.007
  f(key,min(.7,weight))
  if(weight>.7)add(extra??=new Float32Array(v.length),data.deltas[key],weight-.7)
 }
 if(extra)relaxFeatures(data,v,extra)
 const bonePoints=(n:string)=>data.head.bones.find(b=>b[0]===n)![2],avg=(name:string)=>{const k=bonePoints(name);return k.reduce((v0,i)=>v0.add(new V().fromArray(v,i*3)),new V()).divideScalar(k.length)}
 const hip=avg('upperleg01_L'),shoulder=avg('upperarm01_L').sub(hip.clone().setX(0)),h=shoulder.y
 const knee=avg('lowerleg01_L'),ankle=avg('foot_L'),navel=v[4121*3+1]-hip.y
 const elbow=avg('lowerarm01_L').sub(hip.clone().setX(0)),wrist=avg('wrist_L').sub(hip.clone().setX(0))
 const humerus=elbow.clone().sub(shoulder),forearm=wrist.clone().sub(elbow)
 // Pivot markers live past the end of the surface region table. Move these
 // helper vertices along with the arm even if a long forearm falls below y=0.
 const joint=new Map<number,number>()
 for(const [name,,ids] of data.head.bones){
  const part=name.startsWith('lowerarm01')?5:/^(wrist|metacarpal|finger)/.test(name)?6:0
  if(part)for(const i of ids)if(i>=data.head.n)joint.set(i,part)
 }
 const definition=soften(max(0,(a.muscle+22-a.fat*1.55)/72),.94,1.51),male=p.male
 const waistEdit=cutDelta(a.waist)*.0055,shoulderEdit=cutDelta(a.shoulders)*.0068,armEdit=cutDelta(a.armLength)*.0035
 const flank=2.7+.86*max(step(1.17,3.36,mass),step(35,72,a.fat),step(100,300,a.waist??50))
 const positions:Vec[]=[]
 for(let i=0;i<v.length;i+=3){let x=v[i],y=v[i+1]-hip.y,z=v[i+2]-hip.z;const sign=Math.sign(x),w=abs(x),torso=step(flank,1.4,w),waist=bell((y-h*.42)/.94)*torso,region=data.reg[i/3]
  const segment=region??joint.get(i/3)
  const arm=segment===5||segment===6?1:step(shoulder.x-.45,shoulder.x+.67,w)*step(.02,1.45,y)
  if(bulk||armBulk||bicepBulk){
   // Project in bone space. Taper to zero at elbow and wrist so joint
   // centres and the two sides of a moving crease remain coincident.
   if(region===4||region===5){
    const upper=region===4,bone=upper?humerus:forearm,origin=upper?shoulder:elbow
    const offset=new V(w,y,z).sub(origin),along=offset.dot(bone)/bone.lengthSq()
    const belly=upper?bell((along-.479)/.443):bell((along-.33)/.384)
    // Anchor the armpit in template space. Otherwise increasing weight
    // moves torso vertices into the bicep falloff and folds the joint.
    const attachment=upper?step(1.76,2.45,abs(data.pos[i])):1
    // Biceps, muscle and arm width share the same cross-section. Add their
    // radial travel once, tapering the combined load at the joint creases.
    const gain=soften(bulk*(upper?.53:.33)+.349*armBulk+(upper?.233*bicepBulk:0),.52,1.07)
    offset.addScaledVector(bone,-along).multiplyScalar(gain*belly*attachment*step(-.027,.24,along)*step(1,.655,along))
    x+=sign*offset.x;y+=offset.y;z+=offset.z
   }
   const pec=bell((y-h*.754)/.645)*bell((w-.75)/.833)*step(.035,.363,w)
   z+=bulk*pec*(.396*step(.34,1.08,z)-.226*step(.02,-.64,z))
   x+=sign*bulk*.179*step(.56,1.46,w)*step(2.76,1.68,w)*bell((y-h*.763)/.884)
  }
  const width=waistEdit*waist,sh=shoulderEdit*step(shoulder.x*.28,shoulder.x,w)*max(arm,step(h-2,h,y)*step(h+1,h+.35,y))
  const fat=(a.fat-(p.male?17:23))*.0065*step(h+.94,h-.2,y)*step(-1,1,y)*torso
  x=x*(1+width+fat)+sign*sh;z=(z-.18)*(1+width*.7+fat)+.18
  // Sculpt in landmark space before joint positions and garment sections are measured.
  if(y<h*.76&&y>ankle.y-hip.y&&w<2.8){
   const u=y/navel,front=step(.42,1.16,z),side=step(.45,1.55,w)*torso
   const abdominal=bell((u-1.31)/.79)*front*step(h*.76,h*.60,y)
   const rectus=bell((w-.32)/.28)*(1-.50*bell((u-1.32)/.094)-.48*bell((u-1.72)/.096))
   z+=abdominal*((male?.126:.052)*definition*rectus-.047*definition*bell(w/.108)-.048*bell(w/.063)*bell((u-1)/.055))
   z+=front*bell((u-.63)/.34)*bell(w/.73)*(male?.025:.051)
   x+=sign*side*((male?.11:.03)*bell((u-.28)/.69)+(male?.06:-.022)*bell((u-1.1)/.56))
   z-=(male?.084:.06)*bell((y+.095)/.67)*bell((w-.58)/.52)*step(-.22,-.72,z)
   // Shape the pelvic rim, upper femur and adductors together without moving the hip pivots.
   if(region===2||region===3||region===7){
    const down=-4*y/(hip.y-knee.y),across=w/hip.x,outer=step(.89,1.62,across)
    const crest=bell((down+.36)/.68),trochanter=bell((down-.52)/.72),taper=bell((down-1.84)/.85)
    x+=sign*outer*((male?.083:.046)*crest+(male?.109:.068)*trochanter-.096*taper)
    x+=sign*step(0,.14,w)*bell(across/.55)*(.028*bell((down-1.17)/.36)-.042*taper)
    z+=front*((male?.047:.107)*bell(across/.58)*bell((down-.39)/.54)-.059*bell((across-.92)/.53)*bell((down-1.36)/.75))
    z-=.078*step(.04,-.37,z)*bell((across-.84)/.56)*bell((down-1.18)/.51)
    y-=.106*bell(across/.45)*bell((down-.82)/.54)*bell((z-.2)/.79)
   }
   if(y<0){
    const thigh=y/(knee.y-hip.y),shin=(y+hip.y-knee.y)/(ankle.y-knee.y)
    const axis=hip.x+(knee.x-hip.x)*clamp(thigh)+(ankle.x-knee.x)*clamp(shin)
    const local=w-axis,quad=bell((thigh-.54)/.33),calf=bell((shin-.31)/.19)
    x+=sign*((male?-.074:.013)*quad*step(.22,.74,local)+local*(.061*bell((thigh-.82)/.14)+.054*calf))
    x+=sign*bulk*(.238*quad+.127*calf)*step(.02,.65,local)
    z+=bulk*(.208*quad+.116*calf)*(step(.164,.83,z)-step(.124,-.53,z))
    z+=definition*step(.35,.88,z)*(.107*quad*bell((local+.04)/.47)+.068*bell((thigh-.82)/.122)*bell((local+.28)/.22))
    z-=calf*step(.03,-.32,z)*(.03+.055*definition)
   }
  }
  if(male&&y>h*.51&&y<h&&w<1.88){
   const pec=bell((w-.717)/.738)*bell((y-h*.747)/.442)*step(1.84,1.32,w)*step(.48,1.122,z)
   z+=definition*pec*(.171*step(.01,.25,w)-.102*bell((y-h*.654+.08*w)/.066))
  }
  const al=min(.175,armEdit)*arm
  x+=(x-sign*shoulder.x)*al;z+=(z-shoulder.z)*al;y+=(y-h)*al
  // Extra length is axial. Carry the hand with the wrist without scaling
  // its fingers, the biceps or the elbow radius a second time.
  if(armEdit>.175&&arm){
   const q=new V(w,v[i+1]-hip.y,v[i+2]-hip.z).sub(shoulder),gain=(armEdit-.175)*arm
   const u=segment===6?1:clamp(q.dot(humerus)/humerus.lengthSq())
   const l=segment===6?1:clamp(q.sub(humerus).dot(forearm)/forearm.lengthSq())
   x+=sign*gain*(u*humerus.x+l*forearm.x);y+=gain*(u*humerus.y+l*forearm.y);z+=gain*(u*humerus.z+l*forearm.z)
  }
  positions.push(new V(x,y,z))
 }
 return positions
}
function smoothSkin(t:Template,raw:Vec[]){const {n}=t.head,neigh=new Float32Array(n*3),cnt=new Float32Array(n)
 for(let i=0;i<t.faces.length;i++){const j=t.faces[i],a=raw[t.faces[(i&~3)+(i+1)%4]];neigh[j*3]+=a.x;neigh[j*3+1]+=a.y;neigh[j*3+2]+=a.z;cnt[j]++}
 const verts=new Float32Array(n*3);for(let i=0;i<n;i++) {const q=raw[i],amount=t.reg[i]===0?.24:.32;for(let k=0;k<3;k++)verts[i*3+k]=q.getComponent(k)*(1-amount)+amount*neigh[i*3+k]/max(1,cnt[i])}return verts
}
function subdiv(t:Template,v:Float32Array){const result=new Float32Array(t.links.length/4*3); for(let i=0;i<t.links.length;i+=4)for(let j=0;j<3;j++){let value=0;for(let k=0;k<4;k++)value+=v[t.links[i+k]*3+j];result[i/4*3+j]=value*.25}return result}
export class Rig {
 tissue?:SoftTissue
 lateral=0 // virtual lateral root velocity (m/s) during in-place playback
 armEase=0;thighEase=0
 positions:Vec[]; bones:T.Bone[]=[]; rest:Vec[]=[]; id:Record<string,number>={}; skeleton:T.Skeleton; group=new T.Group();root:T.Bone
 top=-Infinity; ground=Infinity; scale=1;h:number; eye:Vec; shoulder:Vec; hip:Vec; ankle:Vec; footLen:number; footWidth:number; skull={x:0,y:0,z:0,rx:0,ry:0,rz:0};body?:T.SkinnedMesh
 constructor(public t:Template,public p:Project){
  this.positions=shape(t,p);this.group.name='Forma'
  this.group.userData={characterType:'Original fictional adult',age:characters[p.base].age,sex:p.male?'male':'female'}
  t.head.bones.forEach(([name,,list],i)=>{const b=new T.Bone();b.name=name;this.bones.push(b);this.id[name]=i;this.rest.push(list.reduce((q,j)=>q.add(this.positions[j]),new V()).divideScalar(list.length))})
  this.root=this.b('root');this.rest[this.id.root].set(0,0,0)
  t.head.bones.forEach(([,parent],i)=>{this.bones[i].position.copy(this.rest[i]);if(parent)this.bones[i].position.sub(this.rest[this.id[parent]]);(parent?this.b(parent):this.group).add(this.bones[i])})
  this.group.updateMatrixWorld(true);this.skeleton=new T.Skeleton(this.bones);this.eye=this.at('eye_L');this.shoulder=this.at('upperarm01_L');this.h=this.shoulder.y;this.hip=this.at('upperleg01_L');this.ankle=this.at('foot_L')
  let back=100,front=-100,rad=0,toe=-10,heel=10,footMax=0,footMin=10
  for(let i=0;i<t.head.n;i++){
    const {x,y,z}=this.positions[i];this.top=max(y,this.top);this.ground=min(y,this.ground)
    if(t.reg[i]===0){back=min(back,z);if(y>this.eye.y+.18){front=max(front,z);rad=max(rad,x)}}
    if(t.reg[i]===9&&x>0){toe=max(toe,z);heel=min(heel,z);footMax=max(footMax,x);footMin=min(footMin,x)}
  }
  this.footLen=toe-heel;this.footWidth=footMax-footMin
  const cy=this.eye.y+.08;this.skull={x:0,y:cy,z:(front+back)/2,rx:rad,ry:this.top-cy,rz:(front-back)/2}
  this.scale=p.shape.height*.01/(this.top-this.ground)
 }
 b(name:string){return this.bones[this.id[name]]}
 at(name:string){return this.rest[this.id[name]]}
 mesh(name:string,g:T.BufferGeometry,mat:T.Material,group=this.group){const m=new T.SkinnedMesh(g,mat);m.name=name;m.bind(this.skeleton,new T.Matrix4());m.frustumCulled=false;m.castShadow=true;m.receiveShadow=true;group.add(m);return m}
 torsoBind=(v:Vec)=>{const y=v.y, chain=['spine05','spine04','spine03','spine02','spine01'];let j=0;while(j<3&&this.at(chain[j+1]).y<y)j++;const a=chain[j],b=chain[j+1],t=clamp((y-this.at(a).y)/(this.at(b).y-this.at(a).y));const suffix=sideName(v.x),l=step(this.h-.95,this.h,v.y)*step(this.shoulder.x*.46,this.shoulder.x,abs(v.x))*.26;return [this.id[a],(1-t)*(1-l),this.id[b],t*(1-l),this.id['clavicle'+suffix],l]}
 // Transfer the fitted surface's actual hip influences to the panels. Spatial rows keep
 // this local even for a dense waistband, pockets, and separate front and rear seams.
 private pelvisRows?:{x:number;y:number;z:number;leg:number;spine:number}[][]
 private hipWeights(){
  const rows:NonNullable<Rig['pelvisRows']>=Array.from({length:24},()=>[]),{t}=this
  for(let j=0;j<t.links.length;j+=4){const i=t.links[j],p=this.positions[i]
   if(t.links[j+1]!==i||p.y< -2.4||p.y>2.3||p.x<-.001||![2,3,7].includes(t.reg[i]))continue
   let leg=0,spine=0
   for(let k=j;k<j+4;k++){const id=t.ids[k],w=t.weights[k]
    if(id===this.id.upperleg01_L||id===this.id.upperleg02_L||id===this.id.upperleg01_R||id===this.id.upperleg02_R)leg+=w
    if(id===this.id.spine03||id===this.id.spine02)spine+=w
   }
   rows[Math.floor(12+p.y*5)].push({x:p.x,y:p.y,z:p.z,leg,spine})
  }
  return rows
 }
 legBind=(v:Vec)=>{const side=sideName(v.x),y=v.y
   if(y>1.74)return this.torsoBind(v)
   if(y> -1.9){
    const rows=this.pelvisRows??=this.hipWeights(),m=Math.floor(12+y*5),x=abs(v.x)
    let leg=0,spine=0,sum=0
    for(let i=m-2;i<=m+2;i++)for(const q of rows[i]){
     const d=(q.x-x)**2+(q.y-y)**2+(q.z-v.z)**2+.022,weight=1/(d*d*d)
     leg+=q.leg*weight;spine+=q.spine*weight;sum+=weight
    }
    const left=step(-.151,.151,v.x),end=step(-1.55,-1.9,y)
    leg=clamp((1-end)*leg/max(sum,1e-7)+end);spine=clamp(spine/max(sum,1e-7),0,1-leg)
    return [this.id.spine05,1-leg-spine,this.id.spine03,spine,this.id.upperleg01_L,leg*left,this.id.upperleg01_R,leg*(1-left)]
   }
   const k=this.at('lowerleg01'+side).y,knee=step(k+.68,k-.61,y),f=step(this.ankle.y+.37,this.ankle.y-.15,y)
   return [this.id['upperleg01'+side],1-knee,this.id['lowerleg01'+side],knee*(1-f),this.id['foot'+side],f]}
 armBind=(v:Vec)=>{const side=sideName(v.x),a=this.at('upperarm01'+side),b=this.at('lowerarm01'+side),c=this.at('wrist'+side),bend=step(.65,1.34,v.clone().sub(a).dot(b.clone().sub(a))/a.distanceToSquared(b)),w=step(.72,1.2,v.clone().sub(b).dot(c.clone().sub(b))/b.distanceToSquared(c)),shoulder=step(a.y+.42,a.y-.55,v.y)*.54+.46*step(abs(a.x)-.22,abs(a.x)+.32,abs(v.x));return [this.id.spine01,1-shoulder,this.id['upperarm01'+side],shoulder*(1-bend),this.id['lowerarm01'+side],bend*(1-w),this.id['wrist'+side],w]}
 skin(material:T.Material,mask:(p:Vec,region:number)=>boolean){
   const {t}=this, g=new T.BufferGeometry(),pos=subdiv(t,smoothSkin(t,this.positions));const colors=new Float32Array(pos.length),idx:number[]=[];const q=new V(),knee=this.at('lowerleg01_L')
   for(let i=0;i<t.index.length;i+=3){const k=t.index[i],j=t.links[k*4];q.fromArray(pos,k*3);if(!mask(q,t.reg[j]))idx.push(k,t.index[i+1],t.index[i+2])}
   for(let i=0;i<pos.length/3;i++){
    const ao=t.occ[i],y=pos[i*3+1],z=pos[i*3+2],x=abs(pos[i*3]);const blusher=bell((x-.45)/.17)*bell((y-this.eye.y+.24)/.15)*step(this.eye.z-.02,this.eye.z+.1,z)
    const occ=(.4+.6*ao)**1.6*(1-.17*step(this.h,this.h+1,y)*step(this.eye.y,this.eye.y-.77,y));const tint=new C(1,1-blusher*.17,1-blusher*.115).multiplyScalar(occ)
    if(z>.86&&x<.17&&y>1&&y<2)tint.multiplyScalar(1-.34*bell(x/.054)*bell((y-this.positions[4121].y)/.066))
    if(!this.p.male&&y< -2){
     const patella=bell((y-knee.y-.056)/.59)*step(.15,.73,z)
     tint.g*=1+.31*patella;tint.b*=1+.22*patella
    }
    const socket=bell((x-this.eye.x)/.181)*bell((y-this.eye.y-.048)/.068)*step(this.eye.z-.04,this.eye.z+.08,z);tint.multiplyScalar(1-.32*socket)
    if(t.reg[t.links[i*4]]===0&&z>this.eye.z+.028){
     const m=bell((y-this.eye.y+.538)/.095)*step(.246,.129,x)*(this.p.male?.48:1)
     tint.r*=1+.064*m;tint.g*=1-.34*m;tint.b*=1-.187*m
     const warm=blusher*.11;tint.b*=1-warm;tint.g*=1-warm
    }
    if(this.p.hair.style!=='None'&&this.p.hair.style!=='Buzz'&&t.reg[t.links[i*4]]===0){const v=step(.25,.56,y-this.eye.y)*.28+step(.28,.64,x)*.23;tint.multiplyScalar(1-v)}
    tint.toArray(colors,i*3)
   }
   g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.BufferAttribute(t.tex,2));g.setAttribute('color',new T.BufferAttribute(colors,3));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(t.ids,4));g.setAttribute('skinWeight',new T.BufferAttribute(t.weights,4));g.setIndex(new T.BufferAttribute(t.index,1));g.computeVertexNormals();g.setIndex(idx)
   g.morphTargetsRelative=true;g.morphAttributes.position=expressions.map(k=>{const z=new Float32Array(t.head.nv*3);add(z,t.deltas[k],1);const attr=new T.BufferAttribute(subdiv(t,z),3);attr.name=k;return attr})
   const fast:number[]=[]
   for(let j=0;j<t.index.length;j+=24){const a=t.index[j];q.fromArray(pos,a*3);if(!mask(q,t.reg[t.links[4*a]]))fast.push(a,t.index[j+6],t.index[j+18],t.index[j+6],t.index[j+12],t.index[j+18])}
   setPreviewIndex(g,fast);this.body=this.mesh('Character',g,material);this.expression();return this.body
 }
 expression(blink=0){const inf=this.body?.morphTargetInfluences;if(!inf)return
   const closed=clamp((this.p.shape.blink??0)*.01+blink)
   expressions.forEach((name,i)=>{
     const strength=(this.p.shape[name.toLowerCase()]??0)*.01
     // Lid closure is shared by the blink and squint targets. Other
     // expressions can overshoot their original unit-weight poses.
     inf[i]=i===2?closed:i===5?(1-closed)*soften(strength,.8,1.24):i===3?strength:soften(strength,1,i===4?1.93:2.91)
   })
 }
}
