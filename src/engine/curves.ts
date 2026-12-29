import {SkinnedMesh, type BufferGeometry} from 'three'
import {V,abs,step,bell,lerp,clamp,max,min,cos,PI,type Vec} from './math'
import type {Params} from '../model'
import type {Rig} from './human'
import type {Tailor} from './patterns'
import type {Dynamics} from './simulation'
import {curveDefault,curveMax,stature,soften,travel} from '../ranges'
import {block} from '../fashion'

export const curveGroups={
  'Body silhouette':{legBalance:'Leg-to-torso balance',height:'Height',voluptuousness:'Overall voluptuousness',curveIntensity:'Curve intensity'},
  Breasts:{breastVolume:'Volume',breastWidth:'Width',breastProjection:'Projection',breastSpacing:'Spacing',breastFullness:'Fullness',breastUpper:'Upper fullness',breastLower:'Lower fullness',breastShape:'Shape'},
  Buttocks:{seatVolume:'Volume',seatWidth:'Width',seatProjection:'Projection',seatUpper:'Upper fullness',seatLower:'Lower fullness',seatRoundness:'Roundness',seatLift:'Lift'},
  'Waist & hips':{waistCircumference:'Waist circumference',hipWidth:'Hip width',pelvicWidth:'Pelvic width',waistHipRatio:'Waist-to-hip ratio'},
  Thighs:{thighThickness:'Thigh thickness',thighFullness:'Thigh fullness'}
}
const channels=Object.values(curveGroups).flatMap(Object.keys)
export const curveKeys=new Set(['curveProfile','curveBlend','profileHeight','naturalGrowth',...channels,...channels.map(k=>'cap_'+k)])
// Additive reference layers. Selecting a build never overwrites the artist's fine edits.
// The first six IDs are stable in saved Forma projects.
export const references:{name:string;delta:Params;stature?:number}[]=[
  {name:'Original',delta:{}},
  {name:'Slim',delta:{voluptuousness:-.68,breastVolume:-.42,seatVolume:-.38,waistCircumference:-.42,hipWidth:-.55,pelvicWidth:-.38,curveIntensity:-.19,frame:-.45,thighThickness:-.32,thighFullness:-.28}},
  {name:'Athletic',delta:{frame:.84,breastVolume:-.34,breastShape:.32,breastUpper:.19,seatLift:.47,seatProjection:.18,seatRoundness:.32,hipWidth:-.42,pelvicWidth:-.12,curveIntensity:-.26,waistCircumference:.16,thighThickness:.17,thighFullness:.42,legBalance:.12}},
  {name:'Curvy',delta:{voluptuousness:.34,curveIntensity:.44,breastVolume:.42,breastLower:.13,seatVolume:.41,seatLift:.18,seatWidth:.16,hipWidth:.26,pelvicWidth:.17,waistCircumference:.07}},
  {name:'Full-figured',delta:{voluptuousness:.89,curveIntensity:-.34,breastVolume:.42,breastFullness:.41,breastWidth:.33,seatVolume:.44,seatLower:.36,hipWidth:.37,pelvicWidth:.56,waistCircumference:.88,frame:.46,thighThickness:.43,thighFullness:.46}},
  {name:'Voluptuous Reference',delta:{voluptuousness:.76,curveIntensity:.52,breastVolume:.68,breastProjection:.33,breastFullness:.49,breastWidth:.36,breastShape:.21,seatVolume:.59,seatProjection:.41,seatRoundness:.41,seatLift:.18,seatUpper:.37,hipWidth:.36,pelvicWidth:.42,waistCircumference:.33,thighFullness:.37}},
  {name:'Petite',stature:-15,delta:{frame:-.39,legBalance:-.39,voluptuousness:-.44,breastVolume:-.28,breastWidth:-.18,seatVolume:-.21,hipWidth:-.46,pelvicWidth:-.37,waistCircumference:-.26,thighThickness:-.36,thighFullness:-.21}},
  {name:'Hourglass',delta:{frame:.53,curveIntensity:.69,breastVolume:.57,breastWidth:.55,breastFullness:.36,seatVolume:.26,seatLift:.27,hipWidth:.22,pelvicWidth:.18,waistCircumference:-.08,thighThickness:.13,legBalance:.24}},
  {name:'Thick',delta:{frame:.14,voluptuousness:.47,curveIntensity:.19,waistCircumference:.4,seatVolume:.64,seatWidth:.49,seatLower:.36,hipWidth:.58,pelvicWidth:.34,thighThickness:.92,thighFullness:.86,legBalance:-.12}},
  {name:'Anime-inspired',stature:6,delta:{legBalance:1.46,curveIntensity:1.11,breastVolume:1.22,breastWidth:.72,breastProjection:.9,breastShape:.58,breastUpper:.39,seatVolume:.87,seatProjection:.96,seatRoundness:.95,seatLift:.63,hipWidth:.61,thighThickness:.46,thighFullness:.57,waistCircumference:.08}}
]
export const maxDial=curveMax
export const dialStep=5
export const hardMax=(k:string)=>k==='height'?stature.limitMax:maxDial
const measured=Object.keys(curveGroups['Waist & hips'])
export const maximum=(a:Params,k:string)=>{
  const cap=a['cap_'+k]
  if(cap===undefined)return k==='height'?stature.max:curveDefault
  return measured.includes(k)?maxDial:clamp(cap,k==='height'?stature.limitMin:10,hardMax(k))
}
export const offsetFor=(a:Params,k:string)=>(references[a.curveProfile]?.delta[k]??0)*(a.curveBlend??100)*.5
export const dialValue=(a:Params,k:string)=>clamp((a[k]??50)+offsetFor(a,k),k==='height'?stature.min:0,maximum(a,k))
export function preset(a:Params,id:number,mix:number){
  const original=a.height-(a.profileHeight??0)
  const height=clamp(Math.round(10*original+(references[id].stature??0)*mix/10)/10,stature.min,maximum(a,'height'))
  return {...a,curveProfile:id,curveBlend:mix,height,profileHeight:height-original}
}
// Match the old tangent through the preset region. Continue the actual
// displacement, not the raw dial, to 3× the old adjustable ceiling.
function original(value:number){const x=(value-50)/50;return x>1?1+.38*(x-1)+.62*Math.log(x):x}
const extension=3*original(maxDial/3)-original(maxDial)
function response(value:number){return original(value)+extension*max(0,(3*value/maxDial-1)/2)**3}
function coefficients(shape:Params){
  const ref=references[shape.curveProfile]?.delta??{},mix=(shape.curveBlend??100)/100,c:Params={frame:(ref.frame??0)*mix}
  for(const key of channels)c[key]=key==='height'?dialValue(shape,key):response(dialValue(shape,key))
  // A separate, zero-based layer: neither switching presets nor editing the
  // master bakes its contribution into any of the individual refinements.
  c.naturalGrowth=clamp((shape.naturalGrowth??0)*.01)
  // Body > Torso and Curves must size the same tissue, not stack two
  // unrelated targets with different attachment points.
  c.breastVolume+=.6*travel(shape.bust)
  return c
}
// Preserve the tighter inward clearance. Outward growth used to be
// compressed twice, once for volume and again at the surface of the torso.
const limit=(d:number,positive:number,negative=positive)=>d>0?d/Math.sqrt(Math.sqrt(1+(d/positive)**4)):d/Math.sqrt(1+(d/negative)**2)

// Blend overlapping bind-space volumes, not a scale about the pelvis. The
// frame leads the soft mass; convert added volume to a radial excursion.
const pelvicFrame=(t:number)=>t*(.74+.26*t)
function hipGrowth(r:Rig,c:Params,unit:number,sideUnit:number,knee:number){
  const t=c.naturalGrowth,frame=pelvicFrame(t),mass=t*(.29+t*(.41+.3*t))
  const radius=(Math.cbrt(1+3*mass)-1)/(Math.cbrt(4)-1)
  const softness=clamp(.5+(r.p.shape.fat-22)*.014-(r.p.shape.muscle-46)*.003)
  // On an already prominent seat, redirect some of the new depth into
  // lateral and lower support. Do not multiply an enlarged base hip twice.
  const prominence=step(.4,3.1,c.seatProjection+.64*c.seatVolume+.36*c.seatRoundness)
  const breadthBias=step(.4,3,c.hipWidth+.5*c.seatWidth+.45*c.voluptuousness)
  const span=soften(sideUnit,1,1.14),pelvis=.438*frame,lateral=(.57+.103*prominence-.166*breadthBias)*radius
  const waist=.24*(.37*frame+.63*mass),quad=.35*(.48*frame+.52*mass),inner=.129*radius
  const hamstring=(.412+.08*softness+.065*prominence)*(.7*radius+.3*frame)
  const lift=.148*frame-(.054+.072*softness)*mass
  // Register each lobe independently to its crown and infragluteal fold.
  // Broaden the poles as they fill; shift the distribution lower with mass.
  const lobe=(pole:number,fold:number)=>{
    const p=r.positions[pole],x=abs(p.x)/sideUnit
    const depth=clamp(.5-.49*p.z/unit,.88,1.14)*(.99+.08*softness)*(1-.24*prominence)
    return {x,y:p.y/unit,fold:r.positions[fold].y/unit,
      top:.235*frame*depth,mid:.604*radius*depth,base:(.194+.067*softness)*mass*depth}
  }
  const left=lobe(10861,10893),right=lobe(4226,4262),delta=new V()
  return (q:Vec,w:number,y:number,side:number,draped:boolean,cover:number,fade:number)=>{
    const l=side<0?right:left,z=q.z/unit,along=q.y/knee
    const leg=draped?0:step(-.43,-1.37,y),rear=step(.405,-1.35+.65*leg+.73*step(.34,1.43,y),z)
    const v=y-l.y,lumbar=bell((y-1.57)/.77)
    const hip=1-step(-.38,2.16,y),crest=1-step(-.23,2.49,y)
    const taper=draped?1:1-step(.084,1.07,along)
    const thigh=draped?0:bell((along-.5)/.39)*step(-.1,.27,along)*step(1,.73,along)
    const u=clamp(w/1.87),flank=u*(1.5-.5*u*u)
    // Carry the pelvis into the outer thigh. Leave space between the
    // adductors and give the inseams a common, stationary centre line.
    const spread=lerp(.49*flank+.51*step(0,1.87,w),step(.49,1.86,w),leg)
    const breadth=(pelvis*crest+lateral*hip)*taper+.088*radius*thigh+waist*lumbar
    const medial=step(0,.56,w)*step(1.04,.45,w)*thigh
    const round=bell((w-l.x)/(.831+.18*radius)),center=bell(w/.235)
    const top=bell((v-.735)/(.694+.097*frame)),middle=bell(v/(.8+.14*radius))
    const bottom=bell((v+.48)/(.66+.074*mass))
    const arc=l.top*top+l.mid*middle+l.base*bottom
    const cleft=.113*radius*center*bell((v+.17)/.71)
    const fold=.059*mass*bell((y-l.fold-.108-.22*(w-.63)**2)/.18)*bell((w-.68)/.69)
    // Cloth bridges the medial groove. For an open skirt carry ease along
    // the grain below the seat, rather than tracing two separate leg holes.
    const wrap=draped?1:cover*.34
    const contour=arc*(1-(.259+.076*radius)*(1-round)*(1-wrap))-(cleft+fold)*(1-wrap)
    const posterior=contour+hamstring*thigh+.19*frame*lumbar
    const anterior=.179*frame*bell((y-.24)/1.28)+quad*thigh*(.53+.47*round)+.51*waist*lumbar
    let dx=spread*breadth-inner*medial,dz=step(.13,1.3,z)*anterior-rear*posterior
    let dy=rear*round*middle*(lift+.224*radius*v)*(1-.15*wrap)
    if(draped){
      const free=step(.974,-.63,y),forward=(z-.09)*1.48,span=max(.4,Math.sqrt(w*w+forward*forward))
      dx=lerp(dx,breadth*w/span,free);dy*=1-free
      dz=lerp(dz,radius*(.581*forward/span-.239),free)
    }
    return delta.set(side*dx*span*fade,dy*unit*fade,dz*unit*fade)
  }
}

// A continuous displacement field in the unposed skeleton's coordinate system. The
// sternum, sacrum, groin, ribs and leg roots have separate, overlapping falloffs.
function sculpt(r:Rig,c:Params,knee:number,span:number){
  const apex=r.positions[8487],unit=r.h/4.4,sideUnit=r.p.male?span/1.13:span/.935
  const mass=c.voluptuousness,contrast=c.curveIntensity,ratio=c.waistHipRatio
  const bust=c.breastVolume+.6*mass+.16*contrast,seat=c.seatVolume+.6*mass+.13*contrast
  const waist=.285*c.waistCircumference+.284*ratio-.113*contrast+.096*mass
  const hip=.298*c.hipWidth+.135*mass+.091*contrast-.147*ratio
  const pelvic=.211*c.pelvicWidth+.04*mass,thigh=.139*mass+.068*c.frame+.037*seat
  // Broader pelvic frames need abdominal support even at the low end of the waist dial.
  const brace=step(.04,.65,hip+.147*ratio+.26*pelvic+.105*seat)*(r.p.male?.18:1)
  const sideWaist=limit(waist,1.45,.165-.078*brace)+.064*brace
  const frontWaist=limit(waist*.72,1.14,.135-.058*brace)+.059*brace
  // Convert added volume to a change in linear dimensions. Spread the
  // increase across the rib cage and downwards as well as forwards.
  const chestWidth=max(.54,apex.x/.83),chestDepth=max(.62,apex.z/1.41)
  const volume=(r.p.male?.78:1)*bust
  const growth=volume>0?2*(Math.cbrt(1+.48*volume)-1):soften(.32*volume,-.065,-.197)
  const adjust=(v:number)=>soften(v,1,4.25)
  const width=adjust(c.breastWidth),spacing=adjust(c.breastSpacing),projection=adjust(c.breastProjection)
  const fullness=adjust(c.breastFullness),shape=adjust(c.breastShape),upper=adjust(c.breastUpper),lower=adjust(c.breastLower)
  const size=growth+.108*fullness+.045*(upper+lower)
  const depth=soften(soften(size+.226*projection+.028*width,.72,1.78),-.149,-.224)
  const drop=soften(soften(.515*size+.046*projection+.034*lower-.074*shape,.31,.52),-.106,-.183)
  const breadth=soften(.42*size+.2*width+.04*fullness,.42,.96)
  const spread=.57*step(0,.85,size)
  const thick=limit(.265*c.thighThickness,1.66,.202),full=limit(.232*c.thighFullness,1.39,.17)
  const support=step(.33,1.12,max(hip,thick,full)),rise=.28*support
  const kneeX=r.at('lowerleg01_L').x
  const grow=c.naturalGrowth?hipGrowth(r,c,unit,sideUnit,knee):null
  return (q:Vec,draped=false,bridge=0,axial=1)=>{
    const x=abs(q.x),y=q.y/unit,z=q.z,side=Math.sign(q.x),w=x/sideUnit
    // Extra waist volume spreads toward the pelvis, not into the armholes.
    const flank=step(.12,1.32,w)*step(2.64,1.92,w)
    const belt=bell((y-1.946)/(.87+(.19+.51*step(2.69,1.62,y))*step(.32,1.28,waist)))
    const front=step(.28,1.04,z),back=step(.27,-.58,z)
    let dx=flank*(sideWaist*belt+.12*c.frame*bell((y-3.31)/.92))
    let dy=0,dz=(front-back)*frontWaist*belt*step(2.5,1.49,w)
    if(y>1.76&&z>0&&x<2.08*chestWidth){
      const u=x/chestWidth,v=(q.y-apex.y)/unit
      // The two roots meet with a level tangent at the sternum. Keep the
      // clavicle, axilla and back fixed, even on a narrow or deep torso.
      const root=step(.17,1.005,z/chestDepth)*step(1.76,2.08,y)
      const medial=step(0,.83,u),span=bridge===1?1:bridge*step(1,.22,v)
      const inner=lerp(.036+.964*medial*(1+spread*(1-medial)),1,span)
      const shell=root*inner*step(1.89,.83,u)
      const sidewall=root*step(0,.8,u)*step(2.08,1.185,u)*step(-.986,-.23,v)*step(.935,.04,v)
      dx+=sidewall*limit(.062*size+.134*spacing+(u-.83)*breadth,.462,.125)
      // A long upper slope and a shorter, rounded lower pole. The point
      // of greatest descent lies below the apex, not on the neckline.
      dy-=shell*drop*step(-1.55,-.48,v)*step(.7,-.48,v)
      const top=1-step(0,1.184,v)**1.12,bottom=1-step(0,.79,-v)**1.75
      // Fabric spans the sternum and falls away from the lower curve.
      // Grade the return to the ribs by cut, including trim and seams.
      const fall=bridge?1-step(0,.8+.75*step(.56,1,bridge),-v)**1.75:bottom
      const poles=.292*(upper+.47*shape)*top*(1-top)+.245*(lower-.32*shape)*bottom*(1-bottom)
      dz+=shell*(depth*top*lerp(bottom,fall,step(0,.16,depth))+poles)
    }
    if(y<2.9){
      // A flared skirt carries hip ease into the hanging panels instead of following
      // the underside of the seat. The waistband shares the same trace as the skin.
      const level=draped&&y<-.13?-.13-.62*(1-Math.exp((y+.13)/.62)):y
      const rim=bell((level-.635)/.71),haunch=bell((level+.345)/(1.105+.61*support)),leg=bell((level+1.48)/1.21)*step(-3.6,-2.46,level)
      const outer=step(.38,1.58,w)*(draped?1:step(3.21,2.32,w)),lower=step(2.9,2.3,level)
      // Trace each femur separately. Breadth recruits the lateral thigh and
      // adductors; fullness changes the front quadriceps and rear hamstring arcs.
      // Leave the inguinal crease, inner seam and patella continuous.
      const along=draped?min(.47,q.y/knee):q.y/knee
      const local=(x-lerp(span,kneeX,clamp(along)))/sideUnit
      const band=step(-.025-rise,.38-rise*.61,along)*step(1.07,.575-rise,along),belly=bell((along-.394)/.49)*band
      const breadth=hip*haunch+pelvic*rim+thigh*leg+.057*mass*rim+thick*((.12+.05*support)*haunch+(.98-.143*support)*band)+full*.27*belly
      dx+=outer*lower*limit(breadth,1.84,.325)
      dz+=lower*(front*(.074*mass*rim+.37*thigh*leg)-back*(.72*thigh*leg-.066*ratio*haunch))
      if(band>0){
        const inset=step(-.15,-.66,local)*step(.015,.57,w)
        // Leave a continuous medial seam even at combined maximum girths.
        dx-=inset*soften(.36*thick*band+.17*full*belly,.165,.318)
        const quad=bell((local+.053)/.685)*bell((along-.54)/.34)
        const rear=bell((local-.041)/.74)*bell((along-.39)/.35)
        dz+=band*(step(.35,1.04,z)*((.41+.087*support)*thick+full*quad)-step(.32,-.31,z)*((.46+.093*support)*thick+.81*full*rear))
      }
      if(back>0){
        const u=w-.778,v=level+.067,cheek=bell(u/.94),round=bell(v/.938)
        const support=back*(.32+.68*cheek)*step(2.61,1.65,w)*step(1.89,1.25,level)*step(-2.44,-1.5,level)
        const upper=bell((v-.492)/.474),bottom=bell((v+.488)/.428),core=bell(v/.6)*bell(u/.648)
        dx+=support*step(.01,.99,w)*round*limit(.244*c.seatWidth+.11*seat+.095*u*c.seatRoundness,.692,.26)
        const lift=.24*c.seatLift*round+.07*(c.seatUpper*upper-c.seatLower*bottom)+.092*seat*v*round
        dy+=support*lift/Math.hypot(1,lift/(lift>0?.493:.272))
        const depth=.226*seat*round+.229*c.seatProjection*core+.18*(upper*c.seatUpper+bottom*c.seatLower)
        const shape=.154*c.seatRoundness*(core-.34*(upper+bottom))+.083*c.seatLift*(upper-bottom)
        dz-=support*limit(depth+shape,1.68,.306)
      }
    }
    const fade=draped?1:step(3.29,2.36,x)*step(4.87,4.35,y)*step(knee,.74*knee,q.y)
    // Use joint influence, not a fixed X cutoff: on wide foundations the
    // outer hip and the fabric over it can extend past the relaxed elbow.
    if(grow&&axial&&y<2.9&&(draped||q.y>knee)){
      const mask=axial*step(2.9,2.31,y)*(draped?1:step(knee,.86*knee,q.y))
      q.add(grow(q,w,y,side,draped,bridge,mask))
    }
    return q.set(q.x+side*dx*sideUnit*fade,q.y+dy*unit*fade,q.z+dz*unit*fade)
  }
}

// Digital tape follows the same bind-space contours as the pattern cutter. Calibrate
// the measurement sliders for this particular body, including the other active edits.
export type CurveInfo={bust:number;waist:number;hips:number;thigh:number;bands:Record<string,number[]>}
function tape(t:Tailor,height:number,thigh=false,bridge=0){
  const section=t.sample(height),leg=thigh?t.leg(height):null,points:Vec[]=[]
  for(const side of [1,-1])for(let i=0;i<32;i++){
    const u=(side*cos(i*PI/32)+1)/2,x=leg?lerp(leg.inner,leg.outer,u):section.w*(2*u-1)
    points.push(new V(x,height,leg?leg.at(u,side):section.at(x,side)))
  }
  return (warp:ReturnType<typeof sculpt>)=>{
    const p=new V(),last=warp(points[points.length-1].clone(),false,bridge)
    let circumference=0,width=0
    for(const v of points){warp(p.copy(v),false,bridge);width=max(width,p.x);circumference+=p.distanceTo(last);last.copy(p)}
    return {around:circumference*t.r.scale*100,width:width*t.r.scale*200}
  }
}
type Binding={g:BufferGeometry;source:Float32Array;rest?:Float32Array;active:Uint32Array;axial:Float32Array;draped:boolean;bridge:number}

// Area-weighted normals on the full skin topology (including hidden panels). Keep
// the existing attributes and indices so the interactive and export meshes agree.
export function normals(g:BufferGeometry,indices:ArrayLike<number>,p=g.attributes.position.array,inverse?:Float32Array){
  const n=g.attributes.normal.array
  n.fill(0)
  for(let j=0;j<indices.length;j+=3){
    const a=indices[j]*3,b=indices[j+1]*3,c=indices[j+2]*3
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
    n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz
    n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz
    n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz
  }
  for(let i=0;i<n.length;i+=3){
    if(inverse){
      const k=i*3,x=n[i],y=n[i+1],z=n[i+2]
      n[i]=x*inverse[k]+y*inverse[k+1]+z*inverse[k+2]
      n[i+1]=x*inverse[k+3]+y*inverse[k+4]+z*inverse[k+5]
      n[i+2]=x*inverse[k+6]+y*inverse[k+7]+z*inverse[k+8]
    }
    const d=Math.sqrt(n[i]**2+n[i+1]**2+n[i+2]**2)||1
    n[i]/=d;n[i+1]/=d;n[i+2]/=d
  }
  g.attributes.normal.needsUpdate=true
}

export class BodyCurves {
  private bindings?:Binding[]
  private target:Params={}
  private current:Params={}
  private from:Params={}
  private end=0
  private bust;private waist;private hips;private pelvis;private thigh
  private originalWidth:number;private ground:number;private restY:number[];private restX:number[]
  dirty=false
  constructor(private r:Rig,private sim:Dynamics,t:Tailor){
    this.bust=tape(t,r.positions[8487].y,false,1);this.waist=tape(t,r.h*.442);this.hips=tape(t,-.105);this.pelvis=tape(t,.65)
    this.originalWidth=this.hips(q=>q).width/r.scale
    this.ground=r.ground;this.restY=r.rest.map(v=>v.y);this.restX=r.rest.map(v=>v.x);this.thigh=tape(t,r.at('lowerleg01_L').y*.46,true)
    this.set(r.p.shape,false)
  }
  set(shape:Params,blend:boolean){
    this.target=coefficients(shape);this.from=this.current;this.end=blend?performance.now()+225:0;this.dirty=true
    // A centimetre cap should stay in centimetres when the stature or preset changes.
    // Solve on the same bind contours used for display, before interpolating the pose.
    const caps=measured.filter(k=>shape['cap_'+k]!==undefined)
    if(!caps.length)return
    const scale=this.target.height*.01/(this.r.top-this.ground+this.legDelta(this.target))/this.r.scale
    for(let pass=0;pass<caps.length;pass++){
      let moved=false
      for(const key of caps){
        const limit=shape['cap_'+key]/(key==='waistHipRatio'?1:scale)
        let lo=response(10),hi=this.target[key]
        if(hi<=lo||this.dimension(key,hi)<=limit)continue
        for(let i=0;i<12;i++){
          const mid=(lo+hi)/2
          if(this.dimension(key,mid)<=limit)lo=mid;else hi=mid
        }
        this.target[key]=lo;moved=true
      }
      if(!moved)break
    }
  }
  private legDelta(c:Params){return -this.restY[this.r.id.foot_L]*limit(c.legBalance*.238,.698,.143)}
  private dimension(key:string,v:number){
    const trial=sculpt(this.r,{...this.target,[key]:v},this.restY[this.r.id.lowerleg01_L],this.restX[this.r.id.upperleg01_L])
    if(key==='hipWidth')return this.hips(trial).width
    if(key==='pelvicWidth')return this.pelvis(trial).width
    const size=this.waist(trial).around
    return key==='waistHipRatio'?size/this.hips(trial).around:size
  }
  private bind(){
    const links:Binding[]=[]
    const spineOrLeg=this.r.bones.map(b=>/^(root|spine|pelvis|upperleg|lowerleg)/.test(b.name))
    this.r.group.traverse(m=>{
      if(!(m instanceof SkinnedMesh))return
      const g=m.geometry,rest=this.sim.cloth.rest.get(g)??this.sim.bindings.find(b=>b.geometry===g)?.rest,base=rest??g.attributes.position.array
      const indices:number[]=[],draped=m.name.includes(' · hem')
      const {slot,pattern}=m.parent!.userData
      const fitted=slot==='dress'||pattern&&['tank','lace','active','knit'].includes(block(pattern))
      const bridge=m===this.r.body?0:slot==='baseTop'||slot==='baseBottom'||slot==='baseSuit'?.51:fitted||pattern&&['bike','sport','brief'].includes(block(pattern))?.7:1
      // Length changes carry the entire leg and hem, even when the new
      // cut or the fitted thigh extends outside the torso's falloff.
      for(let i=0;i<base.length;i+=3)if(draped||base[i+1]<.66*this.r.h||base[i+1]<1.11*this.r.h&&abs(base[i])<3.3)indices.push(i)
      if(!indices.length)return
      // A sleeve or lowered elbow can occupy the same height as the waist.
      // Restrict this deformation to the actual trunk and leg influences.
      const {skinIndex,skinWeight}=g.attributes,axial=new Float32Array(base.length/3)
      for(const i of indices){
        const v=i/3
        for(let j=v*4;j<v*4+4;j++)if(spineOrLeg[skinIndex.array[j]])axial[v]+=skinWeight.array[j]
      }
      const source=Float32Array.from(base),panel=this.sim.cloth.pieces.find(p=>p.layers[0].geo===g)
      if(panel?.patches.some(p=>p.cut==='legs'||p.cut==='skirt'))panel.draft=source
      links.push({g,source,rest,active:Uint32Array.from(indices),axial,draped,bridge})
    })
    return links
  }
  private bands:CurveInfo['bands']={}
  private measure(warp:ReturnType<typeof sculpt>,calibrate:boolean):CurveInfo{
    if(calibrate||!this.bands.hipWidth){
      const bands:CurveInfo['bands']={}
      for(const key of measured)bands[key]=Array.from({length:1+maxDial/dialStep},(_,i)=>this.dimension(key,response(i*dialStep)))
      this.bands=bands
    }
    const hips=this.hips(warp)
    const a=this.r.p.shape
    const growth=max(0,(hips.width/this.r.scale-this.originalWidth)/200,.0026*((a.hips??50)-100),.002*((a.legs??50)-100),.16*this.current.waistCircumference)
    this.r.thighEase=soften(max(0,.14*this.current.thighThickness+.066*this.current.thighFullness+.184*this.current.naturalGrowth**1.35),.31,.91)
    this.r.armEase=soften(growth*.23+(this.r.p.male?.006:.079)*step(0,.118,growth)+this.r.thighEase*.17,.212,.64)
    return {bust:this.bust(warp).around,waist:this.waist(warp).around,hips:hips.around,thigh:this.thigh(warp).around,bands:this.bands}
  }
  apply(time:number){
    // Sculpt only the fitted bind mesh, never a transient physics pose.
    this.sim.resetSurface()
    const t=this.end?step(this.end-225,this.end,time):1
    this.dirty=t<1
    const before=this.current
    this.current=this.dirty?Object.fromEntries(Object.entries(this.target).map(([k,v])=>[k,lerp(this.from[k]??0,v,t)])):this.target
    const r=this.r,knee=this.restY[r.id.lowerleg01_L],ankle=this.restY[r.id.foot_L]
    const warp=sculpt(r,this.current,knee,this.restX[r.id.upperleg01_L]),q=new V()
    // Distribute length between the femur and shin. Shift the foot as one unit,
    // and retarget both the animated joint offsets and their inverse bind matrices.
    const length=this.legDelta(this.current)
    const heightAt=(y:number)=>y-length*(.51*step(-.38,knee+.18,y)+.49*step(knee-.18,ankle+.62,y))
    const lengthChanged=this.current.legBalance!==(before.legBalance??0)
    if(lengthChanged||this.current.naturalGrowth!==(before.naturalGrowth??0)){
      r.ground=this.ground-length
      // Move the hip sockets with the bony frame, not the whole soft-tissue
      // envelope. Taper back to the original knee centres for flexion and IK.
      const width=.23*pelvicFrame(this.current.naturalGrowth)*r.h/4.4
      for(const side of ['L','R']){
        const a=r.id['upperleg01_'+side],b=r.id['upperleg02_'+side],dx=side==='L'?width:-width
        r.rest[a].x=this.restX[a]+dx;r.rest[b].x=this.restX[b]+.81*dx
      }
      this.restY.forEach((y,i)=>{if(y<0)r.rest[i].y=heightAt(y)})
      this.restY.forEach((y,i)=>{
        if(y>=0&&i!==r.id.upperleg01_L&&i!==r.id.upperleg01_R)return
        const v=r.rest[i],parent=r.t.head.bones[i][1]
        r.bones[i].position.copy(v).sub(r.at(parent))
        r.skeleton.boneInverses[i].makeTranslation(-v.x,-v.y,-v.z)
      })
    }
    r.scale=this.current.height*.01/(r.top-r.ground);r.group.scale.setScalar(r.scale)
    // The skin, tailored panels, seam vertices and hanging hair use one field before
    // skinning. Guide motion remains additive on the fitted rest buffers. Never
    // accumulate slider edits or rebuild the skeleton, shaders or topology on drag.
    const changed=Object.keys(this.current).filter(k=>k!=='height'&&this.current[k]!==before[k])
    const upper=changed.every(k=>k.startsWith('breast'))
    if(changed.length&&(this.bindings||changed.some(k=>this.current[k]))){
      const high=changed.every(k=>k==='naturalGrowth'||k.startsWith('thigh')||k.startsWith('seat')&&k!=='seatVolume')?this.r.h*.66:Infinity
      const low=upper?this.r.h*.4:-Infinity
      this.bindings??=this.bind()
      for(const {g,source,rest,active,axial,draped,bridge} of this.bindings){
        const pos=g.attributes.position,output=rest??pos.array
        let touched=false
        for(const i of active){
          if(source[i+1]<=low||source[i+1]>=high||upper&&source[i+2]<=0)continue
          if(!draped&&!lengthChanged&&source[i+1]<min(knee,-.82*r.h))continue
          warp(q.fromArray(source,i),draped,bridge,axial[i/3])
          if(q.y<0)q.y=heightAt(q.y)
          q.toArray(output,i);touched=true
        }
        if(!touched)continue
        if(rest)pos.array.set(rest)
        pos.needsUpdate=true
        if(g.index)normals(g,g===this.r.body?.geometry?this.r.t.index:g.index.array)
        else g.computeVertexNormals()
        g.boundingBox=null;g.boundingSphere=null
      }
    }
    return this.measure(warp,!upper||before.height!==this.current.height)
  }
}
