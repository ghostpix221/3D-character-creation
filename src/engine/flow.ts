import {PI,TAU,V,cos,sin,abs,bell,clamp,lerp,step,max,spline,type Vec} from './math'
import {polar} from './scalp'
import type {Flow,Groom,Point} from './groom'
import {soften,triple} from '../ranges'

export function arc(from:Vec,to:Vec,t:number){
  const theta=Math.acos(clamp(from.dot(to),-.99999,.99999))
  return from.clone().multiplyScalar(sin((1-t)*theta)).addScaledVector(to,sin(t*theta)).normalize()
}

// Each meridian begins on the same fitted parting, not on two displaced
// ellipses. At ear height the field divides into front and back drapes.
export class Parting {
  readonly length;readonly wave;readonly ring;readonly bob;readonly half;readonly volume;readonly straight;readonly wavy
  readonly knot=.373
  constructor(readonly g:Groom){
    const {style,type,a,retain}=g
    this.half=style==='Half-up';this.bob=style==='Bob';this.straight=style==='Straight';this.wavy=style==='Wavy'
    const loose=style==='Curly',ring=type>=6||loose,shrink=.263+.737*retain
    // A straight or wavy profile can acquire a curl too. Keep a small
    // contribution around the preset, then grow the actual ring diameter.
    this.ring=(ring?max(loose?.133:0,g.radius)*triple(a.curl,.297,.014):(.038+.284*g.radius)*a.curl*.014)*(this.straight?.37:1)
    this.wave=(this.wavy?.208:this.straight?.009:this.bob?.026:loose?.093:.097)*a.wave*.019+(!ring?g.radius*(this.straight?.21:.714)*a.wave*.018:0)
    this.volume=g.volume*(.783+.00197*soften(a.density,100,177))*(this.straight?.733:1)*(loose?1.172:1)
    this.length=(this.bob?1.47:this.straight?4.053:3.837)*g.length*(this.bob?.83+.17*retain:shrink)*(loose?.953:1)
  }
  // Both panels sample exactly the same coordinates before the shoulder split.
  meridian(s:number,u:number,front:boolean,extension=1,plane=0,phase=0,body=false,styled=true):Flow{
    const {g,knot,volume,half,bob,ring}=this,{a,h,scalp}=g
    const fq=this.divide(s),k=front?clamp(u/fq):clamp((u-fq)/(1-fq)),lip=step(.291,0,u)
    const swish=styled?this.wave:0,curl=styled?ring:0
    const parted=step(.63,.902,u),fringe=g.style==='Bangs',layered=g.style==='Layered'
    const part=scalp.part*(1-step(.266,.944,u))+.0085*sin(31*u+.3)*(1-u)
    const begin=Math.asin(clamp(sin(scalp.partLine)/Math.sqrt(1-scalp.part**2),0,.928))
    const start=fringe?1.289:begin+(body?.156:.072)
    const alpha=lerp(start,1.932,sin(1.518*u))
    const root=new V(part,Math.sqrt(1-part*part)*sin(alpha),Math.sqrt(1-part*part)*cos(alpha))
    const theta=s*lerp(half?1.278:fringe?1.046:layered?1.015:1.059,PI,u),tip=polar(theta,.064)
    const natural=soften(a.layers*(bob?.00065:layered?.00465:.00295),.326,.752)*lip*(this.straight?.227:1)
    // Length includes the fixed part-to-temple arc. Spend its extra share
    // below the ear instead of stretching the roots off the scalp.
    const coilCost=Math.hypot(1,curl*g.frequency*3.55)
    const tightlyCoiled=step(1.89,4.89,g.frequency)
    const crown=bob?3.88:half?2.86:this.straight?3.94:4.78
    const allowance=g.extra*((crown+1.03*step(.6,1.14,g.frequency)*(1-tightlyCoiled))/coilCost+tightlyCoiled*(bob?1.65:styled?.756+8.6*curl:.71))
    const length=(this.length+allowance)*extension*(1+(bob?-.136:.059)*u-natural+(body?.018*sin(53*u):0))
    const edgeVolume=(.132+.071*sin(PI*u)+.016*lip)*volume+.037+.079*clamp(curl*9)
    const ridge=(u:number,v:number)=>sin(38*u+v*4.3)+.47*cos(74*u-v*3)+.23*sin(132*u+v*5)
    const fullness=edgeVolume+plane*(body?1:.819)
    const over=scalp.point(tip,fullness),side=scalp.normal(tip),mode=half?.774:1
    const bend=((g.style==='Curly'?4.59:2.68)+max(0,g.frequency-.706)*3.47)/(1+max(0,a.curl-100)*.0061),angle=24*u+.72*s+phase
    const partVolume=.021+.019*step(.013,.492,u)+(.071+.046*volume)*step(.332,.717,u)
    const leading=step(.142,0,u),faceFrame=leading*(s>0?.82:1)
    const sweep=styled&&!half&&!fringe?step(.279,0,u):0
    const motion=swish*(this.wavy?.83:layered?.414:.288)
    return (time:number):Point=>{
      if(time<knot){
        const t=time/knot,roll=sin(PI*t),swell=step(0,.353,t),vertical=step(.387,.959,t)
        const d=arc(root,tip,t)
        d.y+=roll*((fringe?.014:.137)*lip+.012);d.x+=s*.031*roll*sin(13*u+phase*.48);d.normalize()
        // Lift the front sections up and away from the brow before turning
        // down beside the temple. The two sides have slightly different weight.
        if(sweep){
          d.y+=sweep*step(.003,.474,t)*step(1,.627,t)*(.094+.041*s+.026*sin(29*u+phase))
          d.x+=s*sweep*(.066-.029*s)*roll
          d.normalize()
        }
        // Arrive vertically at the temple. A seam between a radial crown and
        // a straight curtain would otherwise cause a horizontal specular band.
        d.lerp(tip.clone().setY(0).normalize().multiplyScalar(Math.sqrt(max(0,1-d.y*d.y))).setY(d.y),vertical).normalize()
        const entry=styled?partVolume:.008
        const roof=fullness*(.696+.304*t)+.013*roll*ridge(u,t)+.032*volume*lip*roll
        const bridge=body?0:step(.001,.087,t)*step(.417,.07,t)*(.024+.011*sin(46*u+phase))
        // Anchor each actual lock on skin, growing through the undercoat.
        const lift=lerp(entry,roof,swell)+bridge-(body?0:(entry-.006)*step(.138,0,t))
        const n=scalp.normal(d),p=scalp.point(d,lift)
        p.y+=(.045*lip+.017)*volume*roll*(1-t)*swell
        p.z+=lip*roll*(.018*sin(phase*.61)-.022*faceFrame)*(1-vertical)
        if(!fringe)p.addScaledVector(n,-faceFrame*(body?.066:.036)*step(0,.211,t)*step(.831,.3,t))
        // Alternate which side crosses the back whirl. Keep the fine roots
        // embedded under the opposing panel on the rest of the part.
        p.x+=s*(body?0:-.006+.011*sin(15*u+phase))*step(.31,0,t)
        p.x+=(.025*sin(12*u+.714)+.006*sin(54*u))*step(.56,0,t)
        p.x-=s*parted*.032*step(.193,.722,t)
        p.x+=.059*parted*roll
        const wave=motion*step(.27,.63,t)*step(1,.742,t)*(.493+.251*lip)
        p.addScaledVector(n,wave*sin(t*6.65+u*10.87+phase*.58))
        if(half){
          const low=scalp.at(theta,.466-.234*step(1.49,2.752,abs(theta)),.026)
          const back=step(1.48,2.823,abs(theta))
          p.lerp(low,step(.953,.287,t));n.lerp(side,step(.96,.273,t)).normalize()
          p.addScaledVector(n,-(.054+.087*back)*roll*step(.925,.516,t))
        }
        if(curl){const twist=step(.097,.667,t)*curl*.723;p.addScaledVector(n,twist*sin(bend*t*1.381+angle)*roll);p.x+=twist*.814*cos(bend*t*1.381+angle)*roll}
        return {p,n}
      }
      const t=(time-knot)/(1-knot),drop=length*t,dir=scalp.normal(tip),p=over.clone()
      const split=step(.373,2.116,drop),tail=step(1.82,3.659,drop)
      const sway=drop*(this.wavy?3.777:2.94)/(1+.004*max(0,a.wave-100))+s*.781+u*(this.wavy?6.93:9.61)+phase*.741
      const wave=swish*step(.041,.884,drop),turn=t*.23*PI
      p.y-=drop
      if(bob){
        const curve=(.048*sin(PI*t)-.137*step(.643,1,t))*volume
        p.addScaledVector(dir,curve);p.z+=.031*sin(turn*4);p.x+=s*.073*lip*step(.4,.99,t)
      }
      const fall=bob?split*step(2.114,3.44,drop):split
      if(fall){
        const bulk=max(0,volume-1.26),base=h.rx+(front?.015:.161)+.19*bulk
        const sx=front?base-.105+.666*k:(base+.458)*cos(k*PI*.5)
        const sz=front?h.z+.772-.253*k:h.z-.953-.156*k
        const reach=(front?.475-.071*k:-.218)*tail+(front?1:-1)*(.118*bulk+step(4.03,6.87,drop)*.41)
        p.x=lerp(p.x,s*(sx+.093*tail*sin(13*u+.841*s)*(1-parted)+plane*(front?.53:.75)*sin(abs(theta))),fall)
        p.z=lerp(p.z,sz+reach+(front?1:-1)*(plane+.022),fall)
        if(front)p.z+=.263*bell((drop-2.562)/.682)*fall
        if(!front)p.z-=.286*bell((drop-2.43)/.713)*fall
        const target=front?new V(s*.55,0,1):new V(s*.43*(1-k),0,-1)
        dir.lerp(target.normalize(),fall).normalize()
      }
      p.x+=s*wave*mode*(sin(sway)+.119*sin(2.31*sway))*(.61+.39*step(.05,.5,t))*(1-parted)
      if(layered)p.x+=s*faceFrame*(.116*sin(drop*3.09-.65+s*.469)-.031)*step(.021,.541,drop)
      p.x+=parted*(.082*sin(drop*2+phase)-s*.032)
      p.z+=wave*(.634*cos(sway)+.199*sin(2*sway))*(1-parted*.67)
      if(curl){
        const phi=drop*bend*(.952+.004*(a.curl-50)+.064*sin(u*31+phase))+.496*sin(4*drop+phase)+angle,ringlet=curl*step(.038,.535,drop)*(body?.326:1)
        p.x+=s*ringlet*(g.type===10?Math.asin(sin(phi))*.841:sin(phi));p.z+=ringlet*cos(phi+sin(u*41)*.264)
      }
      // Clearance is evaluated on the guide, not on every tip independently.
      if(drop>1.407&&(!bob||fall)){
        const q=g.dyn.contact(p.clone(),max(.013,.067+plane*.59))
        p.lerp(q,step(1.407,1.884,drop)*(bob?fall:1))
      }
      g.trail(p,s,front)
      return {p,n:dir}
    }
  }
  divide(s:number){return this.half?.069:s>0?.317:.265}
  private mantle(s:number,front:boolean,lo:number,hi:number){
    const g=this.g,main=g.layers.locks,steps=42+Math.round(68*g.extra),cols=front?16:32
    const guides=Array.from({length:cols+1},(_,i)=>{
      const u=lerp(front&&!this.half?.028:lo,hi,i/cols),path=this.meridian(s,u,front,this.bob?.902:.757,-.037,0,true)
      return {path,id:i%4===0?g.guide(path,.33*g.retain):-1,u}
    })
    // A continuous inner and outer leaf forms the shadow silhouette underneath
    // the textured locks, including the inside edge visible from behind.
    for(const inside of [false,true])main.grid(cols,steps,(v,t)=>{
      const index=Math.round(v*cols),{path,u}=guides[index],{p,n}=path(t)
      const section=guides[4*Math.round(index/4)],lower=step(.107,.5,t)
      const rim=step(0,.128,v)*step(1,.824,v),fall=step(.732,1,t)
      const layer=(inside?-.128*rim*lower*(1-fall):0)-(front?.021*step(.28,.011,v)*step(0,.13,t):0)
      p.addScaledVector(n,layer)
      let tone=(inside?.58:.813)*(.91+.07*sin(63*u+t*4.3)+.048*cos(24*u+5*t))
      if(t<.045)tone=1.041
      const color=g.tone(.053+.781*t,tone)
      if(t===0&&!this.half)color.lerp(g.skin,.072*step(.633,.325,u))
      main.vertex(p,u*1.226+.1,t*1.62,color,section.id,t,step(.439,.94,t))
    },inside!==(s===1))
  }
  // Feather the first few centimetres of a part into the same two panels.
  // These short tufts start below the facing lock and rejoin the crown;
  // the opaque foundation remains responsible for silhouette and coverage.
  private rootFans(s:number){
    const g=this.g,front=this.divide(s)
    for(let i=0;i<24;i++){
      const u=.635*(i+.42+.198*sin(i*73+s))/24,shift=sin(i*2.781+s)
      const over=this.meridian(s,u,u<front,1,.043+.012*shift,shift)
      const path:Flow=t=>{
        const k=t*(.156+.039*shift),{p,n}=over(k)
        const lift=.052*sin(t*PI)+.011*sin(t*TAU)*shift
        p.addScaledVector(n,lift+.008*step(.091,0,t))
        p.x-=s*(.005+.009*shift)*step(.481,0,t)
        return {p,n}
      }
      g.lock(path,{fine:true,width:.056+.022*shift,steps:16,depth:.19,tip:.696,root:.46,shade:1.143+.163*shift,start:.017,end:.322})
    }
  }
  // The face edge is a graded, curved fringe of the front panel. Its inner
  // fibres peel from fitted roots, skim the hairline and tuck into the drape.
  private frameFace(s:number){
    const {g}=this
    for(let j=0;j<5;j++){
      const u=j/4,phase=j*2.369+s
      const base=this.meridian(s,.009+.031*u,true,.745+.187*sin(phase),.052*u-.045,sin(phase))
      const path:Flow=t=>{
        const {p,n}=base(t),along=t/this.knot,arc=sin(PI*clamp(along))
        const w=step(0,.322,along),c=step(1.31,.605,along)
        p.y-=w*c*(.058+.068*u+.025*cos(phase))
        p.x-=s*(.079+.031*sin(phase))*(arc+.546*step(.723,.112,t)*w)
        p.addScaledVector(n,(.058+.026*sin(t*15+phase))*sin(t*PI))
        p.z-=.074*arc*(1-u)
        if(t>this.knot)p.x+=s*.042*sin(11*t+phase)*step(this.knot,.64,t)
        return {p,n}
      }
      g.lock(path,{fine:true,width:.064+.015*cos(phase),depth:.114,root:.27,steps:46+Math.round(g.extra*67),roll:.41*sin(phase),twist:.24,shade:.89+.21*cos(phase),tip:.723,free:.63*g.retain})
    }
  }
  drape(){
    const {g,ring,bob,half}=this,{a}=g
    for(const s of [-1,1])for(const front of [true,false]){
      const lo=front?0:this.divide(s),hi=front?this.divide(s):1
      this.mantle(s,front,lo,hi)
      if(front&&!half)this.rootFans(s)
      const count=Math.ceil((front&&half?max(2,5*(hi-lo)):17*(hi-lo))*g.density)
      for(let layer=0;layer<2;layer++)for(let j=0;j<count;j++){
        const k=clamp((j+(layer?.784:.194)+.19*g.noise())/count),u=lerp(lo,hi,k)
        const feather=layer===1,phase=g.noise()*1.297+layer*1.073
        const plane=(feather?.063:.005)+.039*g.noise()
        const layered=soften((feather?.167:.024)*a.layers*.019*(this.straight?.12:bob?.27:1),.42,.739)
        const extension=1.04-layered+g.noise()*(bob?.033:this.straight?.042:.103)
        const width=(feather?.077:.12)*soften(1.173-a.separation*.0036,.61,.21)*(.806+.349*g.random())*(1-ring*.38)
        const path=this.meridian(s,u,front,extension,plane,phase)
        const shade=g.pigment()*(feather?1.052:.914)
        // Sample the physical turns rather than aliasing the extended end
        // of a tight coil to a straight chord.
        const steps=48+Math.round(69*g.extra+step(.044,.122,ring)*soften(this.length*6.45*g.frequency,126,232))
        const guide=g.lock(path,{width,steps,depth:feather?.362:.449,root:.248,rootBlend:front&&!half?.092:0,tip:bob?.861:.692,fringe:bob?.054:feather?.109:.072,shade,free:g.retain*.854,twist:.207*g.noise(),start:.047})
        for(let k=0;k<2;k++){
          const spread=(.022+.064*g.random())*(g.noise()<0?1:-1),shift=.053+.018*g.noise(),start=.035*g.random()
          const wisp:Flow=t=>{
            const v=lerp(start,.946+.049*cos(phase),t),q=path(v),sway=sin(t*PI)
            q.p.addScaledVector(q.n,(shift+.024*sin(17*t+phase)+(k?.078*g.fly:0))*sway)
            q.p.x+=spread*sway*(.62+.38*sin(9*t+phase))
            return q
          }
          g.lock(wisp,{fine:true,width:k?.017+.037*g.fly:.107,steps,depth:.16,shade:shade*(.862+.619*g.random()),tip:.827,guide})
        }
      }
    }
    if(!half&&g.style!=='Bangs')for(const s of [-1,1])this.frameFace(s)
  }
}

export function bangs(g:Groom){
  const {style,a,h,scalp}=g,fringe=style==='Bangs'
  if(!fringe&&!a.bangs)return
  const reveal=fringe?1:step(0,53,a.bangs)
  const length=fringe?triple(a.bangs,.33316,.00132):triple(a.bangs,-.1342,.0061),spread=fringe?1.09:.846
  const shape=(k:number,t:number,amount:number,offset:number)=>{
    const th=(k-.5)*2*spread+(.096+.14*scalp.part)*sin(5*t+5*k)*t-.042*sin(PI*k)*t
    const side=step(.357,.986,abs(th)),line=scalp.line(th)
    const top=lerp(line,PI*.5,.705)
    const edge=(fringe?.531:line)-length*amount-.215*side+.021*sin(13*k+1.3)+.017*sin(22*k+2.87)
    const raw=lerp(top,edge,t),phi=soften(raw,.148,-.067),over=phi-raw
    const d=polar(th+Math.tanh((k-.5)*12)*.371*over,phi),n=scalp.normal(d)
    const lift=.039+.134*sin(PI*t)+offset*step(0,.23,t)-.187*(1-reveal)
    const p=scalp.point(d,lift);p.z+=.072*g.volume*step(.44,1,t);p.y-=.055*sin(3.5*k)*t
    p.y-=over;p.z+=.13*sin(1.67*over)
    p.x+=.009*(h.rx/.71)*sin(17*k+t*3)
    return {p,n}
  }
  if(fringe)g.layers.locks.grid(40,18,(u,v)=>{
    const q=shape(u,v*.777,.397+.103*cos(17*u)+.076*cos(43*u+.19),-.062)
    g.layers.locks.vertex(q.p,u*1.46,v,g.tone(lerp(.19,.633,v),.811))
  })
  const count=Math.round((fringe?22:13)*g.density)
  for(let j=0;j<count;j++){
    const k=(j+.46+.238*g.noise())/count,end=1.034+.093*g.noise(),height=.013+.047*g.random()
    const angle=g.noise()*.027
    const path:Flow=t=>shape(k+angle*sin(PI*t),t,end,height)
    g.lock(path,{width:(.066+.037*g.random())*reveal,steps:28,depth:.298,tip:.665,fringe:.108,shade:g.pigment(),start:.093,end:.706})
    const loose=.125+.089*g.noise()
    g.lock(t=>shape(k+.015*sin(6*t+angle*66),t,end+loose,height+.048*sin(PI*t)),{width:.131*reveal,steps:25,depth:.133,fine:true,start:.115,end:.756,tip:.878})
  }
}

function gather(g:Groom,half:boolean,bun:boolean){
  const {scalp,volume}=g,angle=bun?.916:half?.195:.578,anchor=polar(PI,angle)
  const normal=scalp.normal(anchor),joint=scalp.point(anchor,.131)
  const count=Math.round(40*g.density),limit=half?1.324:PI
  const flow=(a:number,t:number,extra=0)=>{
    const initial=scalp.dir(a,.006+.009*sin(7*a)+.006*sin(29*a)),d=arc(initial,anchor,t)
    d.x+=sin(a)*.265*sin(PI*t);d.normalize()
    const v=step(.025,.184+.043*cos(a),t),rise=-.009+.026*step(0,.059,t)+v*(.079*volume+extra+.009*sin(14*a+3*t))
    const q=scalp.point(d,rise);q.lerp(joint,step(.846,1,t))
    return {p:q,n:scalp.normal(d)}
  }
  const foundation=g.layers.locks
  foundation.grid(112,36,(u,t)=>{
    const {p,n}=flow((u*2-1)*limit,t,-.019)
    p.addScaledVector(n,-.057*step(.14,0,t))
    foundation.vertex(p,u*5.7,t*1.441,g.tone(.053+.491*t,.914))
  })
  for(let i=0;i<count;i++){
    const a=limit*(2*(i+.471+.17*g.noise())/count-1),lift=.009+.033*g.random()
    const path=(t:number)=>flow(a+(.034*sin(8*t+4*a)+.16*scalp.part)*sin(PI*t),t,lift)
    g.lock(path,{width:(.106+.022*cos(19*a))*(1.088-.0018*g.a.separation),steps:35,depth:.268,root:.691,rootBlend:.147,tip:.621,start:.01,end:.57,twist:g.noise()*.089})
  }
  return {normal,joint,flow}
}

export function gathered(g:Groom){
  const {style,volume,length,h,retain}=g,bun=style==='Bun',half=style==='Half-up'
  g.cover(d=>.006+step(.167,.65,d.y)*.008)
  if(half)new Parting(g).drape()
  const {normal,joint,flow}=gather(g,half,bun),cross=new V(1,0,0).cross(normal).normalize(),size=Math.sqrt(volume)
  const width=(half?.136:.189)*size
  const wrap=(a:number,z:number,w:number)=>joint.clone().addScaledVector(normal,z).addScaledVector(cross,w*cos(a)).addScaledVector(new V(1,0,0),sin(a)*w)
  g.layers.locks.grid(28,7,(u,v)=>{
    const q=wrap(u*TAU,.129*v,width*(1-.093*sin(PI*v)))
    g.layers.locks.vertex(q,v*.06,u,g.tone(.119,.49))
  })
  if(bun){
    const size0=soften(.483*length**.509*size,.686,1.873)
    const center=joint.clone().addScaledVector(normal,.243+.39*max(0,size0-.64))
    const knot=(a:number,b:number,lift:number)=>{
      const radial=cross.clone().multiplyScalar(cos(a)).add(new V(sin(a),0,0))
      const r=size0*(.523+.521*cos(b)),q=center.clone().addScaledVector(radial,r).addScaledVector(normal,.751*size0*sin(b))
      const n=radial.multiplyScalar(cos(b)).addScaledVector(normal,sin(b)).normalize()
      return {p:q.addScaledVector(n,lift),n}
    }
    g.layers.locks.grid(43,31,(u,v)=>{
      const {p}=knot(u*TAU+2.18*v,(v-.5)*TAU,-.025)
      g.layers.locks.vertex(p,u*3.4,v,g.tone(.607,.81))
    })
    const count=28+Math.round(.128*max(0,g.a.density-100))
    for(let j=0;j<count;j++){
      const th=j/count*TAU,phase=.193*g.noise(),lift=.029*g.noise()
      const path=(t:number)=>knot(th+(1.97+phase)*t*(1+3.35*g.extra)+.0016*(g.a.wave-50)*sin(t*9),-1.682+4.617*t,lift+(.006+.0001*g.a.curl)*sin(t*9))
      g.lock(path,{width:.095*size,depth:.544,steps:30+Math.round(52*g.extra),start:.34,end:.814,root:.4,free:.168*size0})
    }
  }else{
    const len=length*(.51+.49*retain)*(half?2.647:3.668)+1.87*g.extra
    const path=[joint,wrap(0,.185,.007),new V(-.006,joint.y+.046,h.z-1.492),new V(-.036,joint.y-.467,h.z-1.675),new V(.049,joint.y-len*.38,h.z-1.689),new V(.115,joint.y-len*.627,h.z-1.56),new V(.035,joint.y-len*.826,h.z-1.613),new V(-.205,joint.y-len,h.z-1.545)]
    const count=Math.round((half?16:24)*g.density)
    for(let j=0;j<count;j++){
      const phase=j*2.39996,extension=.91+.097*g.noise(),depth=Math.sqrt((j+.1)/count)
      const flow=(t:number)=>{
        const center=spline(path,t*extension),growth=sin(PI*step(.143,1.38,t))
        const n=new V(sin(phase),cos(phase)*step(.51,.02,t),cos(phase)*step(.127,.45,t)).normalize()
        center.addScaledVector(n,depth*width*(.498+growth*1.182))
        center.x+=sin(t*(11+23*g.extra)+phase)*growth*g.radius*(.5+.01*g.a.curl)
        center.z+=cos(t*11+phase)*growth*(g.a.wave-50)*.0012
        if(t>.45)g.dyn.contact(center,.095)
        g.trail(center,Math.sign(sin(phase)))
        return {p:center,n}
      }
      g.lock(flow,{width:t=>lerp(.052,.133,step(.107,.39,t)),depth:.733,steps:44+Math.round(82*g.extra),shade:g.pigment(),start:.27,free:.79,tip:.716,root:.81})
    }
  }
  g.hairline((a,t)=>flow(a,t,.01))
}
