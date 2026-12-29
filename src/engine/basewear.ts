import * as T from 'three'
import {Surface,V,PI,TAU,abs,bell,clamp,cos,lerp,max,min,sideName,sin,step,type Vec,type Weights} from './math'
import type {Rig} from './human'
import type {Tailor} from './patterns'
import type {Dynamics} from './simulation'
import type {Patch,Cut} from './cloth/panels'
import type {Item} from '../model'
import {patternBook,sizes,textiles,type BaseDesign} from '../baseLayers'
import {solid} from './materials'
import {knit} from './foundationFabric'
import {strapWeights} from './yoke'
import {screen} from './prints'
import {cutDelta,soften,travel} from '../ranges'

type Panel=(u:number,v:number,offset?:number)=>Vec
type Binder=(p:Vec)=>Weights
type Path=(v:number)=>Vec
const points=(n:number,path:Path)=>Array.from({length:n+1},(_,j)=>path(j/n))
const around=(f:number,s:number)=>f*s<0
const grade=(g:Item)=>sizes.indexOf(g.size??'M')-sizes.indexOf('M')
const waistline=(t:Tailor,g:Item)=>soften(t.waist*(patternBook[g.id].rise??.765)+.007*cutDelta(g.rise)+grade(g)*.029,t.pit-.82,t.pit-.119)
function volume(r:Rig,g:Item){
  const mat=textiles[g.fabric]??textiles.Cotton
  const gauge=(g.thickness??mat.mm)/(1000*r.scale)
  const ease=(cutDelta(g.fit)*.0011+grade(g)*.016)*(1.12-.28*mat.stretch)
  return .076+gauge*.72+.028*(1-mat.stretch)+(ease<0?ease/(1-25*ease):ease)
}

// The facing on a high-rise piece can sit well above the natural waist.
// Grade the overlapping portion of the outer panel from that item's actual cut.
export function clearance(t:Tailor,bottom?:Item){
  if(!bottom)return (y:number)=>.162*step(t.waist+.56,t.waist-.24,y)
  const height=waistline(t,bottom),room=volume(t.r,bottom)+.091
  return (y:number,ease=0)=>max(.085,room-ease)*step(height+.69,height+.063,y)
}

/** A cut is drafted in the neutral pose, before BodyCurves and joint transforms.
 * The shell, its turned-back lining, the elastic and the threads are separate
 * surfaces. All sample the same parametric paths and share skin influences. */
export class BaseLayer {
  private shell=new Surface();private binding=new Surface();private thread=new Surface()
  private lace=new Surface();private findings=new Surface();private patches:Patch[]=[]
  private cut:BaseDesign;private ease:number;private grade:number;private thickness:number;private band:number
  private support:number;private join:number;private stitch:boolean
  sleeve=0;hem=Infinity
  constructor(private t:Tailor,private r:Rig,private sim:Dynamics,private g:Item,group:T.Group,upper:boolean,lower:boolean,private overlap:(y:number,ease:number)=>number){
    const d=this.cut=patternBook[g.id],mat=textiles[g.fabric]??textiles.Cotton
    this.grade=grade(g)
    this.thickness=(g.thickness??mat.mm)/(1000*r.scale)
    this.support=travel(g.elastic);this.stitch=g.detail>10
    this.band=(d.band??.16)*(1+.0102*cutDelta(g.band))
    this.ease=volume(r,g)
    this.join=t.waist*.805
    if(upper&&d.upper){
      if(d.strap){this.bind=strapWeights(r);this.bodice(lower)}
      else this.sleeved()
    }
    if(lower&&d.lower)this.bottom(upper)
    this.assemble(group)
  }
  private bind=(q:Vec)=>this.r.legBind(q)
  private tube(surface:Surface,path:Path,width:number,tone=1,segments=36,bind:Binder=this.bind){
    surface.thread(points(segments,path),width,tone,bind,width>.014?6:4)
  }
  private seam(path:Path,width=.006,tone=1,bind:Binder=this.bind){
    // A lockstitch has alternating short exposed sections and return spans.
    const pts=points(45,path)
    this.thread.thread(pts,k=>width*(.82+.18*cos(45*PI*k)),tone,bind,4)
  }
  private button(center:Vec,radius:number,bind:Binder=this.bind){
    this.findings.grid(12,6,(u,v)=>{const a=u*TAU,b=PI*(v-.5),q=new V(radius*cos(a)*cos(b),radius*sin(a)*cos(b),.56*radius*sin(b)).add(center);this.findings.add(q,u,v,.91,bind(q))})
  }
  private ribbon(s:Surface,path:Panel,flip:boolean,cols=36,rows=4,bind:Binder=this.bind,shade=.92){
    s.grid(cols,rows,(u,v)=>{const q=path(u,v);s.add(q,1.36*u,.09*v,shade+.056*sin(v*PI),bind(q))},flip)
  }
  private panel(cut:Cut,path:Panel,flip:boolean,cols:number,rows:number,width:number,length:number,edges:string,bind:(p:Vec,v:number)=>Weights=this.bind,split?:number){
    const cloth=this.shell,depth=this.thickness
    this.patches.push({first:cloth.length,cols,rows,cut,lined:true,split})
    // A second, inward-facing set of panels gives the garment actual gauge in
    // metres on export, including the armholes, leg openings and strap edges.
    for(const inside of [false,true])cloth.grid(cols,rows,(u,v)=>{
      const q=path(u,v,inside?-depth:0)
      const tone=(inside?.62:.974)-.109*step(.87,1,u)-.052*step(.12,0,v)+.027*sin(17*u+sin(v*6))
      cloth.add(q,u*width,v*length,tone,bind(q,v))
      if(!inside&&q.y>1.35&&abs(q.x)<2.1)this.sim.surface.sample(q)
    },inside?!flip:flip)
    for(const side of edges){
      const row=side==='b'||side==='t',end=side==='t'||side==='r'?1:0
      cloth.grid(row?cols:rows,1,(u,v)=>{const q=row?path(u,end,-depth*v):path(end,u,-depth*v);cloth.add(q,u*width,v*.012,.77,bind(q,row?end:u))},(side==='t'||side==='l')!==flip)
    }
  }
  private assemble(parent:T.Group){
    const {g,cut:d}=this,group=new T.Group();group.name=g.name;parent.add(group)
    group.userData={pattern:g.id,slot:g.slot,cut:d.family,collection:d.collection,size:g.size,fabric:g.fabric,thicknessMM:g.thickness,fit:g.fit,elastic:g.elastic,motion:g.motion}
    const add=(surface:Surface,material:T.Material,name:string)=>{
      this.r.mesh(g.name+name,surface.geometry(),material,group)
    }
    const trim=g.trim??g.color
    add(this.shell,screen(knit(g),g,this.shell,this.patches),'')
    if(this.binding.length)add(this.binding,knit(g,trim,'Rib knit'),' · binding')
    if(this.lace.length)add(this.lace,knit(g,trim,'Lace'),' · lace')
    if(this.thread.length)add(this.thread,solid(g.thread??trim,.67),' · stitching')
    if(this.findings.length)add(this.findings,solid('#c3a57c',.28,.64),' · hardware')
    this.sim.cloth.attach(group,g,this.patches)
  }
  private contour(u:number,y:number,s:number,f:number,e:number){
    const q=this.t.bodice(u,y,s,f,e)
    // Keep the outer cup on the measured envelope, fading both halves to a
    // common side seam. No body triangles are copied into the garment.
    const sec=this.t.sample(y),a=u*PI*.5
    const surface=sec.at(sec.w*sin(a),f)+f*e*cos(a)
    q.z+=f*max(0,(surface-q.z)*f)*step(1,.885,u)
    return q
  }
  private bodice(suit:boolean){
    const {g,cut:d,r,t}=this,kind=d.upper!,unit=r.h/4.4,apex=r.positions[8487].y
    const cup=kind==='cup'||kind==='balcony',race=kind==='racer',long=(d.drop??0)>2
    const length=cutDelta(g.length)*.01,band=this.band,thick=this.thickness
    const hem=suit?this.join:d.lower?this.join-.31:apex-unit*((d.drop??.87)+length*(long?1.27:.34)+this.grade*.024)
    const edgeDepth=cutDelta(g.neck)*.0042,strap=soften(d.strap!*(1+cutDelta(g.strap)*.01)*unit,r.shoulder.x*.44,r.shoulder.x*.72)
    const lace=d.collection==='Lace detail'||d.collection==='Lingerie',smooth=d.collection==='Seamless'
    const relax=Number(!!d.relaxed),casing=this.binding
    const pitWidth=t.sample(t.pit-.09).w*(r.p.male?.888:.961)
    for(const s of [-1,1])for(const f of [-1,1]){
      const front=f===1,flip=around(s,f)
      const neck=(u:number)=>{
        const peak=bell((u-.399)/.265),side=step(race&&!front?.27:.404,front?.856:.784,u)
        const height=front?({cup:.145+.429*peak,balcony:.36+.106*peak,wrap:.111+1.13*min(.5,u),v:.163+1.075*min(.48,u),scoop:.36+.42*step(.04,.489,u),square:.527+.086*peak,racer:.62+.27*peak} as Record<string,number>)[kind]:race?.878+.08*peak:(long?.398:kind==='wrap'?.28:.079)+.225*peak
        const edge=soften(height-edgeDepth*(front?1:.45)*(1-.84*peak),front?.197:.074,front?.059:-.155)
        return lerp(apex+unit*edge,t.pit-.239,side)
      }
      const pattern:Panel=(u,v,o=0)=>{
        const y=lerp(hem,neck(u),v),tail=step(apex-.45,hem,y),elastic=step(hem+band+.15,hem,y)
        const loosen=tail*relax*(.145+.042*cos(26*u+v*4)*sin(PI*u))
        const fold=.014*tail*sin(16*u+sin(y*4))*step(0,.24,u)*step(1,.8,u)-elastic*.019*this.support
        const ease=this.ease+o+loosen+(suit?fold*step(0,.24,v):fold+this.overlap(y,this.ease+loosen))
        // Stop the upper edge following the arm as it leaves the rib cage.
        const inset=step(t.pit-.134,t.pit+.603,y),slope=inset?min(1,pitWidth/t.sample(y).w):1
        const a=lerp(u,2/PI*Math.asin(sin(PI*u*.5)*slope),inset)
        const q=this.contour(a,y,s,f,ease+inset*.043)
        if(front){
          const mould=bell((abs(q.x)-r.positions[8487].x)/.603)*bell((y-apex)/.53)
          q.z+=mould*(cup?.097:.038)*step(1,.76,u)*step(hem,hem+.355,y)
        }
        return q
      }
      this.panel('torso',pattern,flip,42,long||suit?39:27,1.32,max(.67,(apex+.36-hem)*.56),suit?'t':'bt')
      const fromHem=(u:number,distance:number,o=0)=>pattern(u,soften(distance/(neck(u)-hem),.672,.946),o)
      if(!suit){
        this.ribbon(casing,(u,v)=>fromHem(u,band*v,.014+.006*sin(PI*v)),flip,42)
        this.tube(casing,u=>fromHem(u,0,.006),.011+.43*thick,.85,42)
        this.seam(u=>fromHem(u,band*.82,.022),.0057)
        if(race&&this.stitch)for(const a of [.21,.34])this.tube(this.thread,u=>fromHem(u,band*a,.022),.008,1,42)
      }
      const lip=(u:number,distance:number,o=0)=>pattern(u,1-distance/(neck(u)-hem),o)
      this.tube(casing,u=>lip(u,.006,.006),.016+.52*thick,1,60)
      if(lace&&this.stitch){
        const scallop=(u:number)=>.122+.068*cos(32*PI*u)+.065*bell((u-.3)/.25)
        this.ribbon(this.lace,(u,v)=>lip(u,v*scallop(u),.016),!flip,96,5)
        this.tube(this.thread,u=>lip(u,scallop(u),.024),.008,1,128)
      }else this.seam(u=>lip(u,.049,.011),smooth?.004:.006)
      if(this.stitch&&!smooth){
        if(lace&&((d.drop??0)>1||suit)&&front){
          for(const x of [.11,.412,.69])this.tube(casing,v=>pattern(x+.039*sin(v*PI),v*(.59-.112*sin(x*PI)),.022),.012,.88)
          if(s>0)for(const y of [.178,.288,.398,.508])this.button(pattern(0,y,.034),.029)
        }
        if(d.collection==='Swimwear'&&suit){
          const seam=(v:number)=>.743-.227*sin(v*PI)
          this.ribbon(casing,(u,v)=>pattern(seam(v)+u*.082,v,.027),flip,6,30)
          this.seam(v=>pattern(seam(v)-.027,v,.023),.01)
        }
        this.seam(v=>pattern(.966,v,.018),.007,.87)
        if(front&&cup){
          const under=(u:number)=>pattern(.032+.763*u,.58-.343*sin(PI*u),.023)
          this.tube(casing,under,.022,.88);this.seam(under,.006,1.25)
          this.seam(v=>pattern(.353+.062*v,.259+.73*v,.014),.006)
          if(s===1)this.button(pattern(0,.93,.036),.035)
        }
        if(front&&kind==='wrap')this.tube(casing,v=>pattern(.56*(1-v),1-.715*v,.02),.02,.95)
        if(!front&&cup&&s>0){
          this.ribbon(casing,(u,v)=>pattern(.068*u,.1+.83*v,.023),flip,8,11)
          for(const n of [.28,.55,.8])this.button(pattern(.044,n,.035),.026)
        }
      }
      if(race||d.family==='Shapewear'||(suit&&cup)){
        const line=(v:number)=>.74-.112*sin(v*PI)
        this.ribbon(casing,(u,v)=>pattern(lerp(line(v),1,u),v,.014),flip,12,30,this.bind,.77)
        if(this.stitch)this.seam(v=>pattern(line(v),v,.027),.009)
      }
      if(suit&&cup)this.seam(v=>pattern(.35-.08*sin(v*PI),v*.535,.018),.009)
      // The strap leaves the cut edge, follows a sagittal shoulder section and
      // meets its mate on the crown. Front and back share endpoint positions.
      const anchor=!front&&race?.26:.396,span=strap/(r.shoulder.x*2.68)
      const strapPath:Panel=(u,v,o=0)=>{
        const root=pattern(anchor+(2*u-1)*span,1,.008+o),cy=r.h-.64,cz=r.shoulder.z
        const toward=r.shoulder.x*(race?.64:.623)+strap*(u-.5)+.012*this.grade
        const x=lerp(abs(root.x),toward,step(.03,.875,v))-(race&&!front?.147*sin(PI*v):0)
        const angle=lerp(Math.atan2(root.y-cy,max(.15,(root.z-cz)*f)),PI/2,v)
        const radial=t.girth(x,angle,f)+.062+.21*this.ease+thick+o+.024*sin(PI*v)+.038*bell((v-.18)/.122)
        const q=new V(s*x,cy+sin(angle)*radial,cz+f*cos(angle)*radial)
        return q.lerp(root,step(.225,0,v))
      }
      this.panel('strap',strapPath,flip,9,32,max(.069,strap*.6),1.19,'lr')
      for(const side of [0,1])this.tube(casing,v=>strapPath(side,v,.003),.009+thick*.31,1,32)
      if(this.stitch&&!front&&!race&&d.strap!<.3){
        const h=.255+cutDelta(g.cuff)*.0035
        for(const v of [h,h+.04,h+.08])this.tube(this.findings,u=>strapPath(u,v,.026),.013,1,6)
        for(const u of [0,1])this.tube(this.findings,v=>strapPath(u,h+.08*v,.026),.013,1,6)
      }
    }
  }
  private bottom(suit:boolean){
    const {g,r,t,cut:d}=this,kind=d.lower!,brief=kind==='brief'||kind==='hipster'
    const loose=kind==='boxer',thermal=kind==='thermal',sport=kind==='cycle'||d.collection==='Swimwear',lace=d.collection==='Lace detail'||d.collection==='Lingerie'
    const knee=r.at('lowerleg01_L').y,waist=suit?this.join:waistline(t,g)
    const band=this.band,fork=t.fork-.192,cutLength=cutDelta(g.length)
    const hem=brief?fork-.345-.003*cutLength:thermal?soften(r.ankle.y+.437-.006*cutLength,r.ankle.y+.193,r.ground+.103):soften(knee*((d.leg??.5)+this.grade*.009)-cutLength*(sport?.011:.0062),fork-.587,fork-.258)
    const rows=thermal?96:sport?60:42,join=3*Math.round((waist-fork)/(waist-hem)*rows/3)/rows
    const pelvic=t.leg(0),satin=d.collection==='Satin'
    for(const s of [-1,1])for(const f of [-1,1]){
      const front=f===1,flip=!around(s,f)
      const top=(u:number)=>suit?waist:waist-.073*f*cos(.5*PI*u)
      const end=(u:number)=>{
        if(!brief)return hem+sin(.5*PI*u)**2*(loose?.213:kind==='short'?.116:.061)
        const arc=step(.016,.94,u)**(front?.78:1.68)
        const side=(kind==='brief'?-.038:-.465)-.0063*cutLength-.035*this.grade
        return lerp(hem,side,arc)
      }
      const pattern:Panel=(u,v,o=0)=>{
        const edge=top(u),lip=end(u),mid=lerp(lerp(edge,lip,join),fork,step(.29,0,u))
        const y=v<join?lerp(edge,mid,v/join):lerp(mid,lip,(v-join)/(1-join))
        const a=PI*u*.5,split=step(.1,fork,y),arc=lerp(sin(a),sin(a)**2,split),seat=step(fork*.43,fork,y)
        const depth=lerp(cos(a),sin(PI*u),seat),sec=t.leg(y),cz=(sec.hi+sec.lo)*.5,rz=(sec.hi-sec.lo)*.5
        const elastic=step(edge-band-.18,edge,y),edgeT=step(.77,1,v)
        const loosen=loose?step(.02,1,v)*(.151+.038*cos(10*PI*u+sin(v*4))*sin(PI*u)):0
        const ease=this.ease+o+loosen-.024*this.support*max(edgeT,elastic)+.01*split
        const taper=step(fork,hem,y)*(brief?0:cutDelta(g.cuff)*.0011)
        const width=soften(ease+taper,.066+o,.029+o)
        const inner=max(0,sec.inner-width)*step(fork,fork-.292,y)
        const x=lerp(inner,sec.outer+width,arc),measured=sec.at(arc,f)
        const smooth=cz+f*rz*depth,track=step(1,.834,u)*step(0,.147,u)
        const cut=lerp(smooth,measured,.817*track)
        const cover=max(0,f*(measured-cut))*step(.007,.08,u)*step(1,.927,u)
        let z=cut+f*(cover+width*depth)
        const bridge=step(.589,.21,u)*step(waist*.87,-.094,y)*step(fork-.41,fork,y)
        if(bridge>0){
          const ratio=clamp((y-fork*.25)/(fork*.75)),turn=ratio**1.32*cos(PI*.5*min(1,u/.459))
          const contour=front?lerp(pelvic.hi,sec.hi,step(.09,.51,u))+.045*bell(u/.26):sec.lo+.044*bell(u/.25)
          z=lerp(z,cz+(contour+f*width-cz)*Math.sqrt(max(0,1-turn*turn)),bridge)
        }
        if(loose)z+=f*depth*.024*sin(35*u+3*v)*step(.13,.72,v)*sin(PI*u)
        const q=new V(s*x,y,z)
        if(suit&&v<.18)q.lerp(this.contour(u,y,s,f,this.ease+o),step(.18,0,v))
        return q
      }
      this.panel('legs',pattern,flip,42,rows,1.7,(waist-hem)*.625,suit?'t':'bt',this.bind,Math.round(join*rows))
      const waistPath=(u:number,v:number,o=.017)=>pattern(u,soften(band*v/(top(u)-end(u)),.68,.948),o)
      const hemPath=(u:number,v:number,o=.013)=>pattern(u,1-v/(top(u)-end(u)),o)
      if(!suit){
        this.ribbon(this.binding,(u,v)=>waistPath(u,v,.016+.008*sin(v*PI)),flip,42,6)
        for(const v of [0,1])this.tube(this.binding,u=>waistPath(u,v),.012+.43*this.thickness,.91,42)
        this.seam(u=>waistPath(u,.846,.031),.006)
        if(this.stitch&&(d.line==='Men'||sport))for(const v of [.223,.36])this.tube(this.thread,u=>waistPath(u,v,.031),v===.36?.006:.012,.964,42)
      }
      const facing=thermal?.437:loose?.066:brief?.063:.098
      const border=(u:number)=>(lace&&this.stitch?.13+.054*cos(PI*28*u):facing)
      this.ribbon(lace&&this.stitch?this.lace:this.binding,(u,v)=>hemPath(u,v*border(u)),!flip,lace?84:42,5)
      this.tube(this.binding,u=>hemPath(u,0),.011+.47*this.thickness,.95,42)
      this.seam(u=>hemPath(u,border(u),.02),lace?.008:.0057)
      if(this.stitch&&d.collection!=='Seamless')this.seam(v=>pattern(.941,v,.013),.006,.91)
      if(this.stitch&&(sport||d.family==='Shapewear'||lace||satin||d.fly&&!loose)){
        const edge=(v:number)=>.713-.176*sin(PI*v)+(brief?.052:0)
        this.ribbon(lace?this.lace:this.binding,(u,v)=>pattern(lerp(edge(v),1,u),v,.023),flip,18,rows,this.bind,sport?.9:.82)
        this.seam(v=>pattern(edge(v),v,.033),sport?.009:.006)
      }
      if(this.stitch&&d.fly&&front){
        if(loose||thermal){
          if(s>0){
            this.ribbon(this.shell,(u,v)=>pattern(.099*u,.085+v*.348,.023),flip,7,13)
            this.seam(v=>pattern(.09,.10+.334*v,.031))
            for(const v of [.194,.329])this.button(pattern(.04,v,.054),.039)
          }
        }else{
          const seam=(k:number)=>pattern(.235*(1-k**3)+.024*sin(k*PI),lerp(.12,join,k),.022)
          this.tube(this.binding,seam,.017,.9);this.seam(seam,.006)
          if(s<0)this.seam(v=>pattern(.18*v,.19+.326*v,.02),.009)
        }
      }
    }
  }
  private sleeved(){
    const {r,t,g,cut:d}=this,kind=d.upper!,long=kind==='thermal'||kind==='henley',raglan=kind==='raglan'
    const hem=this.hem=r.positions[8487].y-d.drop!*(r.h/4.4)-cutDelta(g.length)*.012-this.grade*.053
    const pit=t.pit+.085,e=this.ease+(raglan?.015:.052),arms:Record<string,Panel>={}
    this.sleeve=long?r.at('wrist_L').y+.13:r.h-.94
    for(const s of [-1,1])for(const f of [-1,1]){
      const flip=around(s,f),front=f===1
      const chest=(u:number,y:number,o:number)=>{
        const fold=step(pit,pit-.972,y)*(.019*sin(u*24+1.7*sin(y*5))+.009*sin(19*y+u*4))*sin(PI*u)
        return this.contour(u,y,s,f,e+fold+o+this.overlap(y,e)-.024*this.support*step(hem+this.band+.12,hem,y))
      }
      const panel:Panel=arms[s+':'+f]=(u,v,o=0)=>{
        if(v<.56)return chest(u,lerp(hem,pit,v/.56),o)
        const bottom=chest(u,pit,o),k=(v-.56)/.44,neck=clamp(u/.65),cy=r.h-.64,cz=r.shoulder.z
        const collar=r.shoulder.x*(kind==='v'?.423:.373),edge=u<.65?collar*sin(PI*.5*neck):lerp(collar,r.shoulder.x,(u-.65)/.35)
        const x=lerp(abs(bottom.x),edge,step(0,.948,k)),profile=kind==='v'&&front?(1-neck)**1.55:cos(PI*.5*neck)
        const a=lerp(Math.atan2(pit-cy,max(.134,f*(bottom.z-cz))),PI*.5-profile*soften((front?(kind==='v'?1.21:.739):.534)+cutDelta(g.neck)*.004,1.39,1.682),k)
        const dist=t.girth(x,a,f)+e+o+.029+.074*sin(PI*k)+.085*step(.51,.82,u)*step(.9,.58,k)
        return new V(s*x,cy+sin(a)*dist,cz+f*cos(a)*dist).lerp(bottom,step(.34,0,k))
      }
      this.panel('torso',panel,flip,36,48,1.6,2.95,'b',this.bind,21)
      this.ribbon(this.binding,(u,v)=>panel(.65*u,1-.043*v,.029),!flip,30,4)
      this.tube(this.binding,u=>panel(.65*u,1,.012),.026)
      this.seam(u=>panel(.65*u,.956,.032))
      this.ribbon(this.binding,(u,v)=>panel(u,v*this.band/(pit-hem)*.56,.015),flip)
      this.seam(u=>panel(u,this.band/(pit-hem)*.56,.024))
      if(this.stitch){
        this.seam(u=>panel(u,this.band/(pit-hem)*.39,.026),.005)
        if(raglan||long)this.seam(k=>panel(.566+.42*k,1-.525*k,.025),raglan?.016:.007)
        if(raglan)this.ribbon(this.binding,(u,v)=>panel(.83+.165*u,.527*v,.016),flip,10,20)
        if(kind==='henley'&&front){
          this.ribbon(this.binding,(u,v)=>panel(.066*u,1-.224*v,.026),!flip,6,13)
          if(s===1)for(const v of [.82,.879,.941])this.button(panel(0,v,.067),.048)
        }
      }
    }
    for(const s of [-1,1]){
      const side=sideName(s),a=r.at('upperarm01'+side),b=r.at('lowerarm01'+side),c=r.at('wrist'+side)
      const sleeve:Panel=(u,v,o=0)=>{
        const frac=v*(long?.95:.39),dir=b.clone().sub(a).lerp(c.clone().sub(b),step(.364,.81,frac)).normalize()
        const cross=dir.clone().cross(new V(0,0,1)).normalize().multiplyScalar(-s),depth=cross.clone().cross(dir).normalize().multiplyScalar(-s)
        const q=frac<.52?a.clone().lerp(b,frac/.52):b.clone().lerp(c,(frac-.52)/.48)
        const angle=TAU*u,bulk=step(80,330,r.p.shape.muscle)
        const muscle=(r.p.male?.092+.002*cutDelta(r.p.shape.muscle):.012+.267*bulk)*step(.835,.38,frac)+.1*bulk*bell((frac-.71)/.2)
        const arm=t.sleeve(frac,.415+muscle+.155*step(.39,0,frac)+.066*sin(PI*frac)-.133*frac+.00145*cutDelta(r.p.shape.arms))
        const rad=soften(arm+e*.622+.0019*cutDelta(g.cuff)*step(.57,.97,v),.291,.204)+o
        q.addScaledVector(cross,-rad*cos(angle)).addScaledVector(depth,rad*sin(angle))
        return q.lerp(arms[s+':'+(u>.5?-1:1)](1,1-.5625*abs(u*2-1),o),step(.25,0,frac))
      }
      // Each sleeve-cap vertex coincides with one of rows 21–48 of the torso.
      // Blend away from the shared seam weights rather than splitting it on motion.
      const sleeveBind=(q:Vec,v:number)=>{
        const w=step(0,.205,v*(long?.95:.39)),arm=r.armBind(q)
        if(w===1)return arm
        const body=r.torsoBind(q)
        return [body[0],body[1]*(1-w),body[2],body[3]*(1-w)+w*arm[1],body[4],body[5]*(1-w),arm[2],arm[3]*w]
      }
      this.panel('sleeve',sleeve,s>0,54,30,1.8,long?2.4:1,'t',sleeveBind)
      this.ribbon(this.binding,(u,v)=>sleeve(u,1-v*(long?.092:.079),.026),s>0,54,6,r.armBind)
      this.tube(this.binding,u=>sleeve(u,1,.014),.024,1,54,r.armBind)
      this.seam(u=>sleeve(u,.935,.033),.008,1,r.armBind)
    }
  }
}
