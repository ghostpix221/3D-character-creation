import * as T from 'three'
import {V,C,Surface,PI,TAU,cos,sin,abs,step,bell,max,min,lerp,clamp,type Vec,type Weights,sideName} from './math'
import type { Rig } from './human'
import {solid} from './materials'
import {apparel} from './prints'
import {Tailoring} from './tailoring'
import {footwear} from './footwear'
import {block,drafts,isSkirt,openShoe,shortSleeve} from '../fashion'
import {Tailor} from './patterns'
import {item,type Item} from '../model'
import type {Dynamics} from './simulation'
import type {Patch} from './cloth'
import {BaseLayer,clearance} from './basewear'
import {worn} from '../baseLayers'
import {cutDelta,soften} from '../ranges'
const line=(n:number,f:(x:number)=>Vec)=>Array.from({length:n+1},(_,i)=>f(i/n))
type Binding=(v:Vec)=>Weights
function disc(m:Surface,v:Vec,r:number,bind:Binding,f=1){m.grid(12,4,(u,w)=>{const k=w*PI,a=u*TAU,q=new V(r*sin(k)*cos(a),r*sin(k)*sin(a),f*r*.39*cos(k)).add(v);m.add(q,u,w,1,bind(q))})}
export class Wardrobe {
 tailor:Tailor;group=new T.Group();topHem=Infinity;sleeve=0
 private overBand?:(y:number,ease:number)=>number
 constructor(public r:Rig,public sim:Dynamics,mannequin=false){this.tailor=new Tailor(r);r.group.add(this.group);this.group.name='Wardrobe';const g=worn(r.p)
  const upper=g.baseTop||g.baseSuit,lower=g.baseBottom||g.baseSuit
  const torso=g.outer||g.dress||g.top||(mannequin||r.p.male||upper?null:{...item('active'),color:'#373b42'}),bottom=g.dress||g.bottom||(mannequin||lower?null:{...item('brief'),color:'#373b42'})
  if(lower&&!bottom)this.overBand=clearance(this.tailor,lower)
  if(upper&&!torso){
   const joined=!!g.baseSuit&&!bottom
   const layer=new BaseLayer(this.tailor,r,sim,upper,this.group,true,joined,this.overBand??clearance(this.tailor))
   this.sleeve=layer.sleeve;this.topHem=layer.hem
  }
  if(lower&&!bottom&&(!g.baseSuit||torso))new BaseLayer(this.tailor,r,sim,lower,this.group,false,true,()=>0)
  if(g.outer&&(g.dress||g.top))this.top(g.dress||g.top,true)
  if(torso)this.top(torso)
  if(bottom){if(bottom.slot==='dress'||isSkirt(bottom.id))this.skirtPanels(bottom);else this.pants(bottom)}
  if(g.shoes){if(drafts[g.shoes.id]?.last)footwear(r,g.shoes,this.group,this.tailor);else this.shoes(g.shoes)}
  for(const tag of ['chain','ears','wrist'])if(g[tag])this.accessory(g[tag])
  const {h,shoulder:s}=r,extra=g.outer?.155:0
  const chest=this.tailor.sample(h-1.05);sim.addBody(new V(0,h-1.25,(chest.top+chest.bottom)*.5),new V(chest.w*.99+extra,1.39,(chest.top-chest.bottom)*.51+.09+extra))
  for(const x of [-1,1])sim.addBody(new V(x*s.x*.72,h-.24,s.z),new V(.89+extra,.884+extra,.84+extra))
  sim.addBody(new V(0,h+.42,r.eye.z*.18),new V(.57,1.15,.56))
 }
 mask=(v:Vec,region:number)=>{const {p,h}=this.r
  if((region===8||region===9)&&p.outfit.shoes){
   const id=p.outfit.shoes.id,last=drafts[id]?.last
   // The foot region includes a ring above the ankle. Clip only below the
   // collar, so a low sneaker never leaves an open gap to the shin.
   if(last==='boot'||last==='ankle')return v.y<this.r.ankle.y+.64
   if(region===9)return !openShoe(id)&&(!last||v.y<this.r.ankle.y-.239)
   if(v.y<this.r.ankle.y-.02)return true
  }
  if(region===2&&v.y>max(1.55,this.topHem+.18)){
   const edge=this.sleeve?1.32:1.75
   const armhole=step(.78,1.26,abs(v.x))*step(1.21,.79,v.z)
   if(v.y<h-lerp(.55,edge,armhole))return true
  }
  if(region===4&&this.sleeve){
   const a=this.r.shoulder,b=this.r.at('lowerarm01_L')
   const along=((abs(v.x)-a.x)*(b.x-a.x)+(v.y-a.y)*(b.y-a.y)+(v.z-a.z)*(b.z-a.z))/a.distanceToSquared(b)
   return (v.y<h-.64||abs(v.x)>a.x*.82)&&(this.sleeve<h-1.3||along<.56)
  }
  if(region===5&&this.sleeve&&v.y>this.sleeve+.22&&abs(v.x)>this.r.shoulder.x*.98)return true
  return false
 }
 piece(name:string,g:Item,cloth:Surface,thread:Surface,metal:Surface,patches?:Patch[],trim?:Surface){const group=new T.Group();group.name=g.name;group.userData={pattern:g.id,slot:g.slot};this.group.add(group)
  const present=(s:Surface,mat:T.Material,tag:string)=>{const geo=s.geometry();return this.r.mesh(name+tag,geo,mat,group)}
  present(cloth,apparel(g,cloth,patches),'')
  if(thread.length)present(thread,solid(g.thread|| (g.fabric==='Denim'?'#c59e68':new C(g.color).multiplyScalar(1.22).getHex())),' · stitching')
  if(metal.length)present(metal,solid(g.fabric==='Denim'?'#ae8766':'#c4bcae',.25,.72),' · hardware')
  if(trim?.length)present(trim,solid('#ffffff',.56),' · facings')
  if(patches)this.sim.cloth.attach(group,g,patches)
 }
 top(g:Item,under=false){const {r,tailor:t}=this,id=block(g.id),cloth=new Surface(),seams=new Surface(),hardware=new Surface(),sleeved=!['tank','lace','active','dress','slip'].includes(id),outer=g.slot==='outer',fitted=!sleeved||id==='knit',cropped=id==='active'||id==='lace',tee=shortSleeve(g.id)
  const d=drafts[g.id],finish=new Tailoring(g),sleeveLength=d?.sleeve??(tee?.39:under?.924:.953)
  const tailored=d&&['tux','blazer','double'].includes(d.finish??''),collarStyle=d?.collar
  const pad=(v:number)=>d?.finish==='puffer'?.169*abs(sin(PI*v*7))**.62:0
  // Allow for a second fabric and its turned seams when cutting a jacket.
  const lining=outer&&(r.p.outfit.top||r.p.outfit.dress)
  const eased=outer?.374+(lining?.044+.0018*max(0,cutDelta(lining.fit)):0):fitted?.104:under?.166:.205
  const room=d?.ease??0,ease=soften(eased+cutDelta(g.fit)*(fitted?.0012:.0021)+(under?min(0,room):room),.096,.059)
  const standard=id==='coat'?-1.98:outer?.4:id==='tank'?t.waist+.45:cropped?t.waist+.79:fitted||tee&&r.p.male?.63:.88
  const hem=g.slot==='dress'?t.waist-.14:(d?.hem!==undefined?t.waist+d.hem:standard)-cutDelta(g.length)*(cropped||d?.category==='Crop tops'?.006:.013)
  const pit=t.pit+(sleeved?.12:-.03),end=tee?r.h-.94:d?.sleeve?lerp(r.h,r.at('wrist_L').y,sleeveLength):r.at('wrist_L').y+.13
  const armholes:Record<string,(v:number)=>Vec>={}
  let back:((u:number,v:number)=>Vec)|undefined
  if(!under){this.topHem=hem;this.sleeve=sleeved?end:0}
  const patches:Patch[]=[],bind=r.torsoBind,thread=(pts:Vec[],size:number,bright=1)=>seams.thread(pts,size,bright,bind,4)
  for(const s of [-1,1])for(const f of [-1,1]){
   const bod=(u:number,y:number,offset=0)=>{
    const z=step(pit,pit-.96,y)*step(hem-.03,hem+.45,y),dart=bell((u-.39)/.028)*step(t.waist+1.83,t.waist+.71,y)*step(hem-.03,hem+.72,y)
    const wrinkle=.014*sin(19*y+u*6+cos(u*8))*z*(.14+u)+.019*sin(u*23+sin(y*5))*z-.032*dart
    const drape=sleeved?step(pit,pit-1.5,y)*(.144+.047*sin(12*u+1.27*sin(2*y))*sin(PI*u))*(g.slot==='dress'?.091:fitted?.7:under?.62:1):0
    const room=max(sleeved?step(t.waist+.63,t.waist-.14,y)*(fitted?.118:.088)+drape:.018*step(hem+1.84,hem,y),this.overBand?.(y,ease)??0)
    const q=t.bodice(u,y,s,f,ease+offset+wrinkle+room);if(y<t.waist&&sleeved){const v=t.hip(u,y,s,f,ease+room+offset+wrinkle);q.lerp(v,step(t.waist,t.waist-.48,y))}return q
   }
   const upper=(u:number,v:number,offset=0)=>{
    const bottom=bod(u,pit,offset),width=r.shoulder.x*(sleeved?.995:.757)
    const collar=r.shoulder.x*(collarStyle==='boat'?.661:collarStyle==='square'?.568:collarStyle==='roll'?.328:sleeved?.381:id==='slip'?.637:.454)
    const angle=min(1,u/.66)*PI*.5,neck=u<.66?collar*sin(angle):lerp(collar,width,(u-.66)/.34)
    const x=lerp(abs(bottom.x),neck,step(0,.96,v)),y0=r.h-.64,z0=r.shoulder.z
    // Keep the bust-to-armhole tangent continuous even on a narrow chest.
    const run=f>0&&!sleeved?Math.hypot(Math.sqrt(.22),max(0,bottom.z-z0)):max(.075,f*(bottom.z-z0))
    const drop=collarStyle==='roll'?.44:collarStyle==='boat'?.605:collarStyle==='v'?1.29:collarStyle==='scoop'?1.223:sleeved?.754:cropped?.98:id==='slip'?1.4:1.16
    const shape=f>0&&collarStyle==='v'?max(0,1-u/.66)**1.48:f>0&&collarStyle==='square'?step(.66,.365,u):cos(angle)
    const from=Math.atan2(pit-y0,run),depth=soften(drop+cutDelta(g.neck)*.0043,1.42,PI*.5-from-.032)
    const to=PI*.5-shape*(f>0?depth:.55),a=lerp(from,to,v)
    const dist=t.girth(x,a,f)+ease+offset+.028+.074*sin(v*PI)+.114*step(.45,.81,u)*step(.93,.58,v)
    const q=new V(s*x,y0+dist*sin(a),z0+f*dist*cos(a));return q.lerp(bottom,step(.29,-.037,v))
   }
   const panel=(u:number,v:number,offset=0)=>v<.58?bod(u,lerp(hem,pit,v/.58),offset):upper(u,(v-.58)/.42,offset)
   const full=(u:number,v:number,offset=0)=>{
    offset+=pad(v)
    if(v<=.425||v>=.755)return panel(u,v,offset)
    const l=(v-.425)/.33,b=1-l,relief=offset+.073*sin(PI*l)*step(.07,.41,u)
    const q=panel(u,.425,relief).multiplyScalar(b*b*b).addScaledVector(panel(u,.546,relief),3*b*b*l).addScaledVector(panel(u,.65,relief),3*b*l*l).addScaledVector(panel(u,.755,relief),l*l*l)
    // The smoothed front panel can cut across the fullest part of the
    // measured section. Restore its clearance before grading the curves.
    if(f>0&&u<.78&&!outer){
     const gap=q.z-t.sample(q.y).at(q.x,1)-offset
     q.z+=(soften(gap,.096,.052)-gap)*step(0,.18,l)*step(1,.82,l)*step(.78,.62,u)
    }
    return q
   }
   // Match rows 21–50 of the bodice exactly on both halves of the sleeve cap.
   const edgePath=armholes[s+':'+f]=(v:number)=>full(1,.42+v*.58)
   if(s>0&&f<0)back=full
   patches.push({first:cloth.length,cut:'torso',cols:32,rows:50,split:21})
   cloth.grid(32,50,(u,v)=>{const q=full(u,v);const light=.95+.046*sin(u*12+sin(7*v))+.033*sin(u*35+3*v)-.18*step(.83,1,u)-.13*step(.11,0,v)
    if(v<.85){if(under)this.sim.lining.sample(q);else this.sim.surface.sample(q)}
    cloth.add(q,u*1.65,v*2.7,light,bind(q))},f*s<0)
   finish.bodice(full,bind,s,f)
   const edge=line(32,u=>upper(.66*u,1,.012));cloth.thread(edge,sleeved?.048:.032,.84,bind,8);thread(edge,.007,1.3)
   if(id==='knit'||id==='hood'||id==='tee'){
    cloth.grid(36,5,(u,v)=>{const q=upper(.66*u,1-v*(id==='tee'?.041:.086),.034);q.y+=.076*(1-v);cloth.add(q,u*2,v*.1,.9-.165*cos(u*TAU*12),bind(q))})
   }
   if(outer||id==='knit')cloth.grid(32,6,(u,v)=>{const q=bod(u,hem+.176*v,.036);cloth.add(q,u*1.73,v*.18,.66+.18*sin(PI*v),bind(q))},s*f<0)
   if(!tailored&&(id==='coat'||id==='biker'||id==='shirt')){
    const lapel=(u:number,v:number)=>{const a=full(.014+u*(.45-.389*v),lerp(.98,id==='coat'?.45:.74,v),(.064+.128*(1-v))*(under?.32:1));a.y+=.117*(1-v);a.x+=s*.16*u*(1-v);return a}
    if(f>0){cloth.grid(16,19,(u,v)=>{const q=lapel(u,v);cloth.add(q,u*.44,v,.69+.22*u,bind(q))});cloth.thread(line(26,k=>lapel(1,k)),.027,.71,bind,5)}
   }
   if(id==='hood'&&f>0){const pull=line(16,k=>full(.13-.038*k,.94-.326*k,.076+.09*k));seams.thread(pull,.026,1.18,bind,6);disc(hardware,pull[0],.047,bind);hardware.thread(pull.slice(-2),.034,1,bind,5)}
   if(id==='coat'&&!tailored){
    cloth.grid(32,7,(u,v)=>{const q=bod(u,t.waist+.2-v*.247,.085);cloth.add(q,u*1.76,v*.2,.71,bind(q))},s*f<0)
    if(f===1){for(const v of [0,1])hardware.thread(line(16,u=>bod(.132*u,t.waist+.226-v*.294,.157)),.028,1,bind,6);hardware.thread(line(11,v=>bod(.132,t.waist+.227-v*.294,.157)),.029,1,bind,6)}
   }
   if(!sleeved){cloth.thread(line(29,edgePath),.038,.86,bind,6);thread(line(29,v=>full(.993,.42+v*.58,.022)),.006)}
   cloth.thread(line(38,u=>bod(u,hem)),outer?.058:.035,.8,bind,6);thread(line(32,u=>bod(u,hem+.072,.014)),.008)
   if(g.detail>10)thread(line(36,v=>full(.989,v*.57)),.008,.7)
   if(f===1&&!tailored&&d?.finish!=='pouch'&&d?.trim!=='sash'&&['shirt','biker','coat','blouse','hood'].includes(id)){
    const path=line(39,k=>full(.009,k,.024));cloth.thread(path,outer?.035:.028,.62,bind,6)
    if(id==='biker'||id==='hood')hardware.thread(path,.018,1,bind,5)
    if(s===1&&id!=='hood')for(let i=0;i<7;i++)disc(hardware,full(.012,.105+i*.139,.049),id==='coat'?.079:.047,bind)
    if(id!=='hood')cloth.grid(12,12,(u,v)=>{const q=upper(.13+u*.52,1-.26*v*(.48+.52*u),(.071+.13*v)*(under?.33:1));q.x+=s*.17*sin(PI*u)*v;cloth.add(q,u,v,.93,bind(q))},s>0)
    if(g.detail>20&&outer){const pocket=line(24,k=>full(.42+.23*k,.21+.18*k,.04));cloth.thread(pocket,.048,.59,bind);thread(pocket,.009)}
   }
  }
  if(id==='hood'&&back){
   // Sew the folded hood to the 21 neckline intervals on each back panel.
   // The free edge hangs over the back, not through the shoulder blades.
   const yoke=back,hood=(u:number,v:number)=>{
    const x=u*2-1,t=abs(x),arc=sin(PI*v)
    const q=yoke(t*(21/32+.119*arc-.063*v),1-v*(.423-.196*t**1.38))
    q.x*=Math.sign(x);q.y+=arc*(.139+.092*cos(t*5))
    q.z-=step(0,.18,v)*(.148+.261*arc+.064*sin(14*t+v*4)*arc)
    return q
   }
   const edges:NonNullable<Patch['edges']>=[]
   patches.push({first:cloth.length,cut:'hood',cols:42,rows:21,edges})
   cloth.grid(42,21,(u,v)=>{const q=hood(u,v);cloth.add(q,2*u,v,.83+.1*sin(13*v),bind(q))})
   edges.push({layer:0,first:cloth.length,v:1,sides:6},{layer:1,first:seams.length,v:.958,sides:4})
   cloth.thread(line(42,u=>hood(u,1)),.037,.82,bind,6);thread(line(42,u=>hood(u,.958)),.009)
   thread(line(21,v=>hood(.5,v)),.011,.69)
  }
  if(sleeved){for(const s of [-1,1]){
   const k=sideName(s),a=r.at('upperarm01'+k),b=r.at('lowerarm01'+k),c=r.at('wrist'+k),short=tee
   const armRoom=under?0:d?.arm??0,gather=under?0:d?.gather??0
   const sleeve=(u:number,v:number,off=0)=>{const f=v*sleeveLength,dir1=b.clone().sub(a),dir2=c.clone().sub(b),d=dir1.clone().lerp(dir2,step(.36,.81,f)).normalize(),l=d.clone().cross(new V(0,0,1)).normalize().multiplyScalar(-s),N=l.clone().cross(d).normalize().multiplyScalar(-s);const q=f<.52?a.clone().lerp(b,f/.52):b.clone().lerp(c,(f-.52)/.48)
    const muscle=r.p.shape.muscle,bulk=step(80,330,muscle)
    const bicep=(r.p.male?.095+.0022*cutDelta(muscle):.01+.283*bulk)*step(.834,.376,f)+.108*bulk*bell((f-.71)/.2)
    const fullness=armRoom+pad(v)+gather*(step(.12,.69,v)-1.48*step(.799,.95,v))
    const arm=t.sleeve(f,.426+bicep+.152*step(.39,0,f)+.062*sin(PI*f)-.133*f+.0014*cutDelta(r.p.shape.arms))
    const phi=u*TAU,radius=off+soften(arm+ease*.62+fullness+.0025*cutDelta(g.cuff)*step(.56,.97,v),.29,.206)*(1-.038*cos(41*f+2*phi+sin(3*phi)))
    q.addScaledVector(l,-radius*cos(phi)).addScaledVector(N,radius*sin(phi));const inner=armholes[s+':'+(u>.5?-1:1)](1-abs(u*2-1))
    return q.lerp(inner,step(.25,0,f))}
   const edges:NonNullable<Patch['edges']>=[]
   patches.push({first:cloth.length,cut:'sleeve',cols:58,rows:28,edges})
   cloth.grid(58,28,(u,v)=>{
    const q=sleeve(u,v),arm=r.armBind(q),body=r.torsoBind(q),w=step(0,.19,v*sleeveLength)
    const blend=[body[0],body[1]*(1-w),body[2],body[3]*(1-w)+w*arm[1],body[4],body[5]*(1-w),arm[2],arm[3]*w]
    cloth.add(q,1.86*u,3*v,.92-.14*step(.8,1,v),w===1?arm:blend)
   },s>0)
   finish.sleeve(sleeve,r.armBind)
   edges.push({layer:0,first:cloth.length,v:1,sides:6},{layer:1,first:seams.length,v:.94,sides:4})
   cloth.thread(line(58,u=>sleeve(u,1)),tee?.037:.057,.8,r.armBind,6);seams.thread(line(58,u=>sleeve(u,.94)),.012,1.1,r.armBind,4)
   const inner=short?.068:.027
   for(let row=0;row<=4;row++)edges.push({layer:0,first:cloth.length+row*59,v:1-inner*row/4,sides:1})
   cloth.grid(58,4,(u,v)=>{const q=sleeve(u,1-inner*v),mid=short?a.clone().lerp(b,.72):c
    q.lerp(mid,.037*v);cloth.add(q,u,v*.16,.5,r.armBind(q))},s<0)
   const pit=line(13,u=>sleeve((u-.5)*.24+.5,.018))
   cloth.grid(12,6,(u,v)=>{const q=pit[Math.round(u*12)].clone().lerp(a.clone().lerp(b,.24),v);cloth.add(q,u*.26,v*.4,.51,r.armBind(q))})
  }}
  this.piece((under?'Underlayer · ':'')+g.name,g,cloth,seams,hardware,patches,finish.trim)
 }
 pants(g:Item){const {r,tailor:t}=this,id=block(g.id),cloth=new Surface(),thread=new Surface(),metal=new Surface(),denim=g.fabric==='Denim',short=id==='shorts',brief=id==='brief',cycle=id==='bike',taper=cycle||brief||id==='sport',loose=!taper
  const d=drafts[g.id],finish=new Tailoring(g)
  const male=r.p.male,knee=r.at('lowerleg01_L').y,rows=loose?92:48,bind=r.legBind,patches:Patch[]=[]
  // Grade the trouser break against the shoe collar. A wide hem falls over
  // the sides, while its front edge rests higher over the laced instep.
  const shoe=drafts[r.p.outfit.shoes?.id]?.last
  const high=shoe==='four'||shoe==='canvas'||shoe==='boot'||shoe==='ankle'
  const clearance=high?.69:shoe==='force'||shoe==='runner'||shoe==='court'?.44:0
  const fit=cutDelta(g.fit),openingWidth=cutDelta(g.cuff)
  const opening=short||brief||cycle,wide=d?.front==='jogger'?0:step(.015,.29,(d?.ankle??0)+openingWidth*.0034+fit*.00135)
  const lift=opening||!loose?0:clearance*(1-.56*wide)
  const requested=(short?knee*(d?.leg??.554):brief?knee*(male?.508:.486):cycle?knee*.794:r.ankle.y+.19+lift)-cutDelta(g.length)*(short||cycle?.012:brief?.005:.009)
  const floor=r.ground+.133+lift*.21
  const hem=opening?soften(requested,t.fork-.918,t.fork-.487):soften(requested,floor+.51,floor)
  // Inseam beyond the floor stacks up over the shoe, not below the stage.
  const stack=max(0,hem-requested)
  const waist=brief?r.positions[4121].y*(male?.725:.751):t.waist-(male?.278:.136)+(d?.rise??0),band=brief?.279:.275
  const ease=(brief?.079:cycle?.084:denim?.113:.135)+fit*.00082
  // Place the fork at a shared row in both the detailed and interactive meshes.
  const fork=t.fork-(loose?.256:.202),join=3*Math.round((waist-fork)/(waist-hem)*rows/3)/rows
  const levelAt=(v:number)=>v<join?lerp(waist,fork,v/join):lerp(fork,hem,(v-join)/(1-join))
  const pelvis=t.leg(0)
  for(const s of [1,-1])for(const f of [1,-1]){
   const get=(u:number,level:number,off=0)=>{
    const a=u*PI*.5,ank=step(knee,r.ankle.y,level),kn=bell((level-knee)/.68)
    const cut=opening?step(fork,hem,level)*(.092*sin(a)**2-.072*cos(a)):.024*ank*sin(3*PI*u)
    const arch=f>0&&lift?step(hem+1.32,hem,level)*(.167+.122*wide)*sin(PI*u)**2:0
    const y=level-f*cos(a)*step(0,waist,level)*(brief?.088:.059)+cut+arch
    const section=t.leg(y),split=step(.06,fork,y),seat=step(fork*.41,fork,y)
    const arc=lerp(sin(a),sin(a)**2,split),depth=lerp(cos(a),sin(PI*u),seat)
    const centre=(section.lo+section.hi)*.5,rz=(section.hi-section.lo)*.5
    const fold=(.005+.018*kn+.034*ank**4)*sin(10*y+cos(PI*u)*3.7+1.4*sin(y*3.4)+s*1.7*sin(a))+.014*sin(y*3+u*11+s*sin(a))
    const binding=brief||cycle?1-.39*step(hem+.51,hem,level)-.29*step(waist-.54,waist,level):1
    const fullness=(d?.thigh??0)*step(waist-.36,fork-.72,y)*(1-ank)+(d?.stack??0)*ank**3*sin(y*14+sin(3*PI*u))+stack*.136*ank**3*(1+sin((y-hem)*11+.91*cos(4*a)))
    const e=off+fullness+ease*(.74+.26*step(waist,-.15,y))*binding+fold*step(waist-.27,-.58,y)*(loose?1:.23)
    let cuff=(denim?.558:.624)+(male?.106:0)+fit*.00135+lerp(d?.calf??0,d?.ankle??0,ank)
    if(d?.front==='jogger')cuff=lerp(cuff,.419+(male?.07:0)+fit*.0012,step(hem+.724,hem+.334,y))
    cuff+=openingWidth*.0034*max(ank,step(hem+.714,hem,y))
    const extra=step(knee*.41,knee*.93,y)*(loose?1:.26),radius=cuff+(.065+.039*sin(PI*ank))*(1-ank)
    const width=e+max(0,radius-(section.outer-section.inner)*.5-ease)*extra
    const inside=max(0,section.inner-width)*step(fork,fork-.29,y)
    const x=lerp(inside,section.outer+width,arc)
    // Never query a vertical hull edge for the middle seam: front/back vertices there
    // must coincide with their mirrored twins, not the opposite side of the hull.
    const smooth=centre+f*rz*depth,track=.84*step(1,.853,u)*step(0,.197,u)*(1-.6*extra)
    const surface=section.at(arc,f),profile=lerp(smooth,surface,track)
    const protect=max(0,f*(surface-profile))*step(.008,.075,u)*step(.998,.935,u)
    let z=profile+f*(protect+depth*(e+max(0,radius-rz-ease)*extra))
    // Carry the cloth across the pelvis, then roll it under into the two inseams.
    // Sampling the deepest point of each thigh here produces a pinched central hollow.
    const bridge=step(.54,.23,u)*step(waist*.89,-.1,y)*step(fork-.44,fork,y)
    if(bridge>0){
     const roll=clamp((y-fork*.256)/(fork*.744))
     const turn=roll**1.32*cos(PI*.5*min(1,u/.435))
     const rise=lerp(pelvis.hi,section.hi,step(.02,.5,u))
     const dart=bell(u/.204)*bell((y-fork*.5)/.57)*(male?.095:.036)
     const crown=f>0?rise+dart:section.lo+.044*bell(u/.25)
     const arcZ=centre+(crown+f*e-centre)*Math.sqrt(max(0,1-turn*turn))
     // Preserve the measured apron over a fuller abdomen. The fork should
     // round off below the pelvis, not cut through the front waistband.
     z=lerp(z,arcZ,bridge*(f>0&&arcZ<z?step(.08,fork*.33,y):1))
    }
    if(opening&&f>0){
     const crease=y-fork*.63-.45*u
     z+=bell((u-.36)/.18)*(.017*bell((crease+.045)/.071)-.012*bell((crease-.051)/.089))
    }
    return new V(s*x,y,z)
   }
   const at=(u:number,k:number,z=0)=>get(u,levelAt(k),z)
   finish.leg(get,bind,f,s,waist,hem,knee,this.topHem)
   patches.push({first:cloth.length,cut:'legs',cols:36,rows,split:Math.round(join*rows)})
   cloth.grid(36,rows,(u,v)=>{const q=at(u,v),y=q.y;const whiskers=.155*step(-1.98,-1,y)*step(1.12,.55,y)*bell((u-.29)/.31)*sin(24*y-6*u+.68*sin(3*s+7*y)+.24*sin(29*y))
    const tone=(1-.27*step(.8,1,u)-.18*step(.19,0,u)*step(fork*.65,fork-.14,y))*(denim?.74+.49*bell((u-.51)/.253)*bell((y+2.91)/3.47)+.028*sin(y*9+u*6)+.084*sin(19*u+sin(2*y))-.145*step(.75,1.13,y)+whiskers:1)
    cloth.add(q,u*2.2,v*(waist-hem)*.64,tone,bind(q))},s*f>0)
   cloth.grid(36,5,(u,v)=>{const q=get(u,waist-band*v,.026);cloth.add(q,u*2,v*.26,brief?.54+.096*sin(PI*v):.77+.18*sin(v*PI),bind(q))},s*f>0)
   cloth.grid(36,5,(u,v)=>{const q=get(u,waist-.062*step(.68,1,v),.026-.147*v);cloth.add(q,u*2,v*.11,.71-.23*v,bind(q))},s*f>0)
   const stitch=(pts:Vec[],width=.009,c=1)=>thread.thread(pts,width,c,bind,4)
   if(opening)cloth.grid(36,3,(u,v)=>{const q=get(u,hem+.022*v,.01-v*(ease+.024));cloth.add(q,u*2,v*.06,.46,bind(q))},s*f>0)
   for(const y of [waist,waist-band,hem]){const pts=line(36,u=>get(u,y,y===hem?.008:.026));cloth.thread(pts,loose?.019:.012,.74,bind);stitch(line(36,u=>get(u,y+(y===hem?.065:-.038),y===hem?.009:.035)),.006)}
   cloth.thread(line(64,k=>at(1,k)),loose?.019:.01,.57,bind,5);stitch(line(64,k=>at(.98,k,.013)),.007,.83)
   if(brief||cycle){
    cloth.grid(36,3,(u,v)=>{const q=get(u,hem+.086*v,.009);cloth.add(q,u*2,v*.1,.64,bind(q))},s*f<0)
    stitch(line(36,k=>get(.84-.152*step(0,1,k),lerp(waist-band,hem+.085,k),.011)),.009,1.1)
    if(brief&&male&&f>0)stitch(line(36,k=>get(.23*(1-k**3),lerp(waist-band,fork,k),.016)),.01,.87)
   }
   if(loose&&f===1&&s===1){cloth.thread(line(30,k=>get(.007,lerp(fork,waist,k),.016)),.013,.62,bind)}
   if(g.detail>10&&loose&&d?.front!=='jogger'&&d?.front!=='draw'){
    if(f>0){
     const path=(k:number)=>get(.331+.65*k,waist-.29-.71*sin(PI*k*.48),.028);cloth.thread(line(25,path),.043,.66,bind,7);stitch(line(28,k=>path(k).add(new V(s*.012,-.016,.041))))
     for(const k of [.035,.933])disc(metal,path(k).add(new V(0,0,.05)),.032,bind)
     if(s===1){disc(metal,get(.006,waist-.141,.096),.079,bind);stitch(line(21,k=>get(.079*step(1,.7,k),waist-.32-1.18*k,.037)),.01);cloth.thread(line(22,k=>get(.01,waist-1.46*k,.039)),.022,.72,bind)}
    }else{
     const pocket=(u:number,v:number)=>get(.12+.565*u,.49-.88*v-.15*step(.6,1,v)*sin(u*PI)+.11*u,.047)
     cloth.grid(17,18,(u,v)=>{const q=pocket(u,v);cloth.add(q,u,v,.81,bind(q))},s<0)
     for(const j of [0,1]){stitch(line(19,u=>pocket(u,j)));stitch(line(19,u=>pocket(j,u)))}stitch(line(18,u=>pocket(u,.25+.21*sin(PI*u))))
    }
    for(const n of (f===1?[.243,.872]:[.109,.653])){cloth.grid(5,8,(u,v)=>{const q=get(n+.056*u,waist+.01-.43*v,.042+.031*sin(PI*v));cloth.add(q,u*.15,v*.34,.84+.32*sin(PI*u),bind(q))},s*f>0);for(const edge of [0,1])stitch(line(10,v=>get(n+.056*edge,waist+.01-.43*v,.048+.033*sin(PI*v))),.008,.79)}
   }
  }
  this.piece(g.name,g,cloth,thread,metal,patches,finish.trim)
 }
 skirtPanels(g:Item){const {r,tailor:t}=this,d=drafts[g.id],finish=new Tailoring(g),cloth=new Surface(),thread=new Surface(),height=d?.drop??(g.id==='skirt'?4.45:g.id==='slip'?4.9:6.37),top=t.waist-(g.slot==='dress'?0:.07)
  const requested=top-height-cutDelta(g.length)*(d?.044:.04)
  const low=soften(soften(requested,t.fork-1.23,t.fork-.68),r.ground+1.04,r.ground+.19)
  const train=max(0,low-requested),fit=cutDelta(g.fit),waistEase=fit*.00114
  // A continuous skirt spans both thighs. Keep the center seam on the same
  // blended joints as the fabric either side as the hip curve changes.
  const bind=(q:Vec)=>{
   const b=r.legBind(q)
   if(q.y>-.64||abs(q.x)>=.87)return b
   const left=step(-.87,.87,q.x)
   if(q.y> -1.9){const leg=b[5]+b[7];b[5]=lerp(b[5],leg*left,step(-.64,-1.9,q.y));b[7]=leg-b[5];return b}
   const knee=1-b[1]
   return [r.id.upperleg01_L,left*b[1],r.id.upperleg01_R,(1-left)*b[1],r.id.lowerleg01_L,left*knee,r.id.lowerleg01_R,(1-left)*knee]
  }
  const at=(u:number,v:number)=>{
   const a=u*TAU,edge=d?.edge,y=lerp(top,low,v),m=t.sample(max(-.7,y)),depth=(m.top-m.bottom)*.5
   const bellShape=edge==='fishtail'?(.16*v+.84*step(.572,1,v)):v
   let flare=(d?(d.sweep??.86)*bellShape*(1+.01*fit):(.86+fit*.012)*v)+waistEase
   // Let floor-length cuts break into a train on the same simulated panel.
   flare+=train*step(.735,1,v)*(.527-.391*cos(a))
   if(edge==='ruffle')flare+=step(.797,1,v)*(.206+.089*cos(28*a))
   if(edge==='tiers')for(const band of [.38,.667])flare+=.107*bell((v-band)/.057)
   const wave=cos(a*(d?.pleats??18)+sin(a*3+v)*(d?.edge==='tipped'?.23:.78))
   const depthDial=(d?.block==='skirt'||g.id==='skirt'?.134:.079)*bellShape*(g.pleat??50)/50
   const pleat=depthDial*wave+max(0,depthDial-flare-.036)
   const cut=edge==='bias'?.629*sin(a+.24):edge==='wrap'?.77*step(-.02,.97,cos(a-.47)):0
   return new V((m.w+.135+flare+pleat)*sin(a),y+.041*v*sin(9*a)+cut*v**3,m.top-depth+(depth+.15+flare*.82+pleat)*cos(a))
  }
  cloth.grid(108,38,(u,v)=>{const q=at(u,v);cloth.add(q,u*7,v*3,.91+.09*cos(u*TAU*18),bind(q))},true)
  const edges:NonNullable<Patch['edges']>=[]
  for(const v of [.008,1]){
   const seam=v<1?.021:.982
   edges.push({layer:0,first:cloth.length,v,sides:5},{layer:1,first:thread.length,v:seam,sides:5})
   cloth.thread(line(108,u=>at(u,v)),.038,.75,bind);thread.thread(line(108,u=>at(u,seam)),.009,1.18,bind)
  }
  finish.skirt(at,bind)
  this.piece(g.name+' · hem',g,cloth,thread,new Surface(),[{first:0,cols:108,rows:38,cut:'skirt',edges}],finish.trim)
 }
 shoes(g:Item){const {r}=this,upp=new Surface(),sole=new Surface(),laces=new Surface(),marks=new Surface(),boot=g.id==='boot',H=r.ground-(boot?.215:.166),L=r.footLen+.26,W=r.footWidth*.51+.078+cutDelta(g.fit)*.001
  for(const s of [-1,1]){const f=r.at('foot'+sideName(s)),b=r.id['foot'+sideName(s)],z0=f.z-L*.236
   const loc=(x:number,y:number,z:number)=>new V(f.x+s*(x+.068*z),H+y,z0+z*L)
   const outline=(a:number)=>{const z=.5+.5*Math.sign(cos(a))*abs(cos(a))**.85;return {x:W*Math.sign(sin(a))*abs(sin(a))**.74*(.84+.16*step(.33,.75,z)),z}}
   const edge=(u:number,v:number)=>{const {x,z}=outline(TAU*u);return loc(x*(.964+.063*sin(v*PI)),(.26+.035*cos(z*PI))*v+.115*step(.8,1,z),z)}
   sole.grid(56,8,(u,v)=>sole.add(edge(u,v),u*3,v*.42,.79+.21*v,b))
   for(const v of [.23,.89])sole.thread(line(58,u=>edge(u,v)),.018,.74,b,4)
   sole.grid(56,1,(u,v)=>sole.add(edge(u,0).lerp(loc(0,.001,.5),v),u,v,.63,b))
   const dome=(u:number,v:number)=>{const {z,x}=outline(TAU*u);const knee=.82+.23*bell((z-.28)/.26)+(boot?.82:0);const arch=step(.72,.05,z);return loc(lerp(x*.98,.375*sin(TAU*u),v**2),.251+.14*step(.8,1,z)+sin(v*PI*.64)*(.37+.46*arch)+(knee-.84)*v**2,lerp(z,.273+.162*cos(TAU*u),v**2))}
   upp.grid(56,22,(u,v)=>{const q=dome(u,v);upp.add(q,u*2.7,v,.95-.16*sin(v*PI*2),b)})
   for(const v of [.02,.26,.92,1])upp.thread(line(56,u=>dome(u,v)),v===1?.058:.018,.81,b)
   for(const d of [-1,1]){
    const edgeLine=line(17,k=>dome(d*(.07+.249*k),.41+.12*k));upp.thread(edgeLine,.045,.86,b);marks.thread(edgeLine,.009,.67,b)
   }
   if(!boot&&g.detail>10)for(let k=0;k<6;k++){const y=.638+.062*k,z=.672-k*.056;laces.thread(line(10,u=>loc((u-.5)*.47,y+.066*sin(u*PI),z+.019*(u-.5))),.026,1.1,b,6)}
  }
  this.piece(g.name,g,upp,marks,new Surface());this.r.mesh('Rubber outsole',sole.geometry(),solid(boot?'#201e1c':'#efece5'),this.group);if(laces.length)this.r.mesh('Laces',laces.geometry(),solid('#f9f8f5'),this.group)
 }
 accessory(g:Item){const {r,tailor:t}=this,obj=new Surface();if(g.id==='chain'){
   const path=line(86,u=>{const a=TAU*u,y=r.h+1.07-(1.486+g.length*.0064)*max(cos(a),0)**1.9,x=sin(a)*.783;const m=t.sample(y),s=r.p.outfit.outer?.61:r.p.outfit.top?.387:.235;return new V(x,y,r.shoulder.z+(cos(a)>0?max(m.at(x,1)-r.shoulder.z,.537)+s:-.94)*step(-.085,.5,abs(cos(a))))});obj.thread(path,.024,1,r.torsoBind,7);disc(obj,path[0].clone().add(new V(0,-.078,0)),.085,r.torsoBind,1.4)
  }else if(g.id==='hoops'){for(const s of [-1,1])obj.thread(line(28,u=>new V(s*(r.skull.rx+.041)+.053*sin(TAU*u),r.eye.y-.49+.113*cos(TAU*u),r.skull.z+.14*sin(TAU*u))),.018,1,r.id.head,6)
  }else{const w=r.at('wrist_L'),dir=w.clone().sub(r.at('lowerarm01_L')).normalize(),lat=dir.clone().cross(new V(0,0,1)).normalize(),forward=dir.clone().cross(lat).normalize();const at=(u:number,v:number)=>w.clone().addScaledVector(dir,v*.23-.31).addScaledVector(lat,.349*cos(u*TAU)).addScaledVector(forward,.309*sin(u*TAU));obj.grid(38,5,(u,v)=>obj.add(at(u,v),u,v,1,r.id.lowerarm02_L));for(const k of [0,1])obj.thread(line(38,u=>at(u,k)),.027,1,r.id.lowerarm02_L,5)}this.piece(g.name,g,obj,new Surface(),new Surface())}
}
