import {V,PI,TAU,sin,cos,abs,min,clamp,lerp,step,bell,type Vec} from './math'
import {polar} from './scalp'
import type {Groom,Flow,Point} from './groom'
import {soften,triple} from '../ranges'

// Close sides are combed down and back from the parietal ridge. They end
// above the ear or behind it; they never originate out on the forehead.
function sides(g:Groom,amount:number,fade:number){
  const count=Math.round(43*g.density),scalp=g.scalp
  for(const s of [-1,1])for(let i=0;i<count;i++){
    const a=lerp(1.075,PI,(i+.5+g.noise()*.27)/count),front=step(1.62,.983,a)
    const row=i%2,offset=(.163+.103*g.random())*step(PI,2.56,a)*step(1.071,1.38,a)
    const low=scalp.line(a)+fade*(.364+.209*row+.28*g.random())+.016
    const high=lerp(.776+.081*g.noise(),.47+.147*g.noise(),step(1.79,2.74,a))
    const r=amount*(.61+.45*g.random())
    const path=(t:number)=>{
      const th=a-offset*(1-t)+.013*sin(4*t+a*17),height=lerp(high,min(low,high-.19),t)
      const d=polar(s*th,height)
      return g.shell(d,-.033+(r+.033)*sin(t*PI)**.8)
    }
    const fine=row===1||fade>.27&&(!front||fade>.41)
    g.lock(path,{fine,width:(fine?.095:.067)*(.89+.216*g.random()),steps:19,tip:.394,depth:fine?.19:.194,start:.094,end:.421,shade:g.pigment()*.821})
  }
}

// Distribute clipped tufts in equal sine-latitude bands, with the grain
// bending down at the nape and sweeping back across the crown.
function stubble(g:Groom){
  const count=Math.round(1840*g.density),{a}=g,guides=new Map<number,number>()
  for(let i=0;i<count;i++){
    const th=2.399963*i+.035*g.noise(),start=g.scalp.line(th)
    const phi=Math.asin(lerp(sin(start),1,(i+.5)/count))
    const {p,n}=g.shell(polar(th,phi),-.011)
    const direction=new V(.28*sin(4*th)+.3*g.noise()-.51*g.scalp.part,-.79,-.75+.2*g.noise())
    direction.addScaledVector(n,-direction.dot(n)).normalize()
    const fringe=step(.62,.91,n.z)*step(.47,.02,phi-start)
    const length=triple(a.length,.029,.00063)*(.88+.18*g.noise())*(.55+.45*step(0,.22,phi-start))*(1+fringe*(a.bangs-12)*.003)
    const across=direction.clone().cross(n),lift=.61+.104*(g.volume-1)+.17*g.fly*sin(th*21)
    const path:Flow=t=>({p:p.clone().addScaledVector(direction,t*length)
      .addScaledVector(n,length*(lift*t+(.075+.0008*a.curl)*sin(PI*t)))
      .addScaledVector(across,length*.00051*a.wave*sin(t*TAU)),n})
    // Neighbouring bristles share a tiny motion guide, not a long-hair hinge.
    const patch=Math.floor(i/count*8)*16+Math.floor((th%TAU)*16/TAU)
    if(!guides.has(patch))guides.set(patch,g.guide(path,.041*g.length))
    g.lock(path,{fine:true,stubble:true,steps:4,width:.028*(1.07-.0014*a.separation),depth:.16,root:.78,tip:.79,start:.026,end:.26,guide:guides.get(patch)})
  }
}

export function shortCut(g:Groom){
  const {style,a,scalp}=g,crop=style==='Crop',fade=style==='Fade',buzz=style==='Buzz',high=style==='Undercut',big=style==='Blowout'
  // The crown takes up a little of the growth. The remainder falls down the
  // nape, instead of wrapping farther and farther around the skull.
  const size=soften(g.volume*(.38+.62*soften(g.length,1.5,2.12)),2.88,5.47)
  const shift=scalp.part*1.22+(style==='Taper'?.417:big?-.34:high?.625:0)
  const part=Math.sign(shift)*soften(abs(shift),.69,.972)
  const crown=(fade?.055:high?.136:big?.207:crop?.109:.099)*size
  const taper=buzz?.136:fade?.687:high?.487:crop?.158:big?.217:.325
  const bulk=(buzz?.014:fade?.006:high?.009:crop?.041:big?.045:.026)*size
  const field=(d:Vec)=>{
    const front=step(.19,.816,d.z),rise=d.y+d.z*.275,top=step(high||fade?.287:.081,high?.647:.761,rise)
    const ridge=step(-.74,.55,d.y)
    const tuft=1+.033*sin(17*d.x+3*d.z)+.043*cos(d.z*17-7*d.x)
    const valley=1-(crop||fade||buzz?.129:.285)*bell((d.x-part*.736+.19*d.z-.19)/.149)*step(-.14,.71,d.z)
    return buzz?bulk*(.54+.72*top):(bulk*(.22+.78*ridge)+crown*top*(.886+front*(big?.524:.204))*valley)*tuft
  }
  g.cover(field,taper,.329)
  if(buzz){stubble(g);return}
  sides(g,bulk*.381,taper)
  if(g.type>7&&(fade||crop||style==='Taper')){
    const surface=(theta:number,v:number)=>g.shell(scalp.dir(theta,v))
    textureCurls(g,surface,fade?.087:.124,true);g.hairline();return
  }
  // Ordered longitudinal comb lanes. The side part deflects neighbouring
  // guides gradually, without removing a wedge of the crown between them.
  const swish=fade?.046:crop?.16:high?-.459:big?.382:-.281
  const flow=(u:number,t:number,extra:number)=>{
    const th=u*1.139,base=scalp.dir(th,0),from=Math.atan2(base.y,base.z),beta=Math.asin(base.x)
    const center=step(1,.112,abs(u)),relax=step(-.02,.269,t)*step(.96,.343,t)
    const side=(crop||fade?0:Math.tanh((u-part)*6)*.057)+swish*(.58+.42*size)
    const swing=side*relax*center+.034*sin(8*u-8*t)*sin(PI*t)*center
    const finish=high?2.51:fade?2.684:2.953
    const b=lerp(beta,u*(high?.96:fade?.993:1.23),step(0,.393,t))*(1-.307*step(.5,1,t))+swing
    const entry=crop?.025:.066+.018*sin(9*u+.8)+.009*cos(34*u)
    const alpha=lerp(from+entry,finish,t)+.049*sin(t*TAU*1.46+u*4)*sin(t*PI)
    const d=new V(sin(b),cos(b)*sin(alpha),cos(b)*cos(alpha))
    const crest=bell((t-.168)/.172)*(.088+.912*center)*size*step(-.016,.136,t)
    const lift=crest*(big?.153:high?.092:crop?.017:fade?.004:.049)
    const q=g.shell(d,extra+lift)
    q.p.x+=swish*crest*.227;q.p.z+=crest*(big?.106:high?.072:.027)
    if(crop&&t<.145)q.p.z+=.036*step(.145,-.012,t)*center
    return q
  }
  const lane=(u:number,t:number)=>step(.004,.089,t)*step(1,.699,t)*step(1,.703,abs(u))
  g.layers.locks.grid(80,49,(x,t)=>{
    const u=2*x-1,coverage=lane(u,t),wave=sin(42*u+sin(t*10))+cos(24*u-t*3)
    const q=flow(u,t,lerp(-.044,.053+.009*wave,coverage)-.059*step(.109,0,t))
    const color=lerp(.075,.438,coverage)+.092*t
    g.layers.locks.vertex(q.p,1.21*x,1.71*t,g.tone(color,.857+.106*wave))
  })
  const locks=Math.round(19*g.density),ripple=g.type>=6?.081:g.radius*.363
  for(let layer=0;layer<3;layer++)for(let i=0;i<locks;i++){
    const u=((i+.493+.291*g.noise())/locks)*2-1,edge=step(.659,1,abs(u)),front=layer===2
    const curl=soften((ripple+.013)*.021*(g.type>5?a.curl:.43*a.curl+.57*a.wave),.133,.397)
    const phase=g.random()*TAU,fringe=crop&&front
    const from=fringe?.489+.133*g.noise():front?.022+.025*g.random():layer===1?.166+.074*g.noise():.452+.047*g.noise()
    const span=(layer===0?.545:layer===1?.634:.589)*(.777+.237*(g.length-3*g.extra))+.076*g.noise()
    const stop=soften(-.069-.043*size+.019*g.noise()+.014*sin(7*u)-.00088*(a.bangs-12),-.157,-.384)
    // Coiled cuts spend more length in the crown than in the free fall.
    const release=1+step(.79,1.47,g.frequency)*(big?.176+.226*step(1.47,4.85,g.frequency):high?.193:.081)
    const growth=g.extra*release*(big?6.11:fade?4.38:crop?5.72:high?5.31:5.09)*(.79+.1*layer)*(.941+.059*sin(phase))
    const to=fringe?lerp(stop,.057,edge):soften(from+span,1.039,1.123)+growth/2.41
    const width=(.068+.043*g.random())*soften(1.159-.0035*a.separation,.48,.159)*(.844+.144*size)
    const height=(.022+.038*g.random())*(.526+.474*size)*(fade?.517:1)
    const path:Flow=t=>{
      const distance=lerp(from,to,t),v=soften(distance,1.044,1.206),fall=2.41*(distance-v)
      const arc=sin(PI*t),track=lane(u,v),phi=t*(g.type>5?14.67:8.54)+phase
      const bend=(.025+curl*.535)*sin(phi)*arc*(1-.716*edge)
      const up=(height+(front?.013:.007)+.013*sin(phi*1.307)+curl*.502*cos(phi))*arc
      const lift=lerp(-.044,.029,track)+up*(.116+.884*track)+.02*arc*(1-edge)
      const q=flow(u+bend,v,lift)
      if(fall>0){
        const free=step(0,1.19,fall),theta=fall*3.14+phase
        q.p.y-=fall
        q.p.x+=free*(.36*u+curl*cos(theta)+a.wave*.00065*sin(theta*.69+2*u))
        q.p.z=lerp(q.p.z,scalp.h.z-1.4+.212*u*u+curl*sin(theta)+.069*layer,free)
        q.n.lerp(new V(u*.51,0,-1),free).normalize()
        g.dyn.contact(q.p,.051)
      }
      if(fringe){
        // The temple fringe bends in the tangent plane, not across the skin.
        const k=step(.18,-.04,v),sweep=k*(.116-.083*edge+.041*sin(6*u+phase))
        q.p.x-=sweep*q.n.z
        q.p.y+=.039*sin(phase+3.147*t)*k
        q.p.z+=sweep*q.n.x
        q.p.addScaledVector(q.n,k*(.109+.019*sin(phase+t*4)-.023*edge))
      }
      return q
    }
    const shade=g.pigment()*(.857+.073*layer)
    const guide=g.lock(path,{width,depth:.279,steps:34+Math.round(growth*8),start:front&&!crop?.039:.179,root:front&&!crop?.455:.114,rootBlend:front&&!crop?.104:0,end:fringe?.749:.65,shade,tip:fringe?.778:.626,twist:.175*g.noise(),fringe:fringe?.079:0,free:fringe?.122:.095+.096*growth})
    const drift=.049*g.noise(),frizz=g.fly*.066
    g.lock(t=>{
      const q=path(.958*t+.024),k=sin(t*PI)
      q.p.x+=drift*k*.81;q.p.addScaledVector(q.n,(.03+frizz*(.165+.56*sin(6*t+phase)))*k*(1-.57*edge))
      if(fringe){
        const tip=step(.62,.98,t)*(1-edge)
        q.p.y-=(.052+.029*sin(phase))*tip
        q.p.x-=.043*tip
      }
      return q
    },{width:width*((fringe?1.32:.577)+.453*g.random())*(1-.34*edge),fine:true,depth:.148,steps:25+Math.round(growth*8),start:.105,end:.75,shade:shade*1.071,tip:fringe?.852:.778,guide})
  }
  g.hairline()
}

type Cover=(theta:number,v:number)=>Point
// Nested clusters of coils, each lying partly below a sculpted, textured
// continuous surface. The outer spirals break the silhouette without spikes.
function textureCurls(g:Groom,surface:Cover,radius:number,top=false){
  const count=Math.round((top?228:365)*g.density),{a,type}=g
  const threshold=(d:Vec)=>step(.314,.738,d.y+.335*d.z)
  const bed=g.layers.curls,areas:number[]=[],width=132,rows=39
  let total=0
  bed.grid(132,39,(u,t)=>{
    const theta=TAU*u,v=top?lerp(.14,1,t):t,d=g.scalp.dir(theta,v)
    const {p,n}=surface(theta,v),level=top?threshold(d):step(.008,.16,v)
    const swells=(sin(theta*21+v*23)*cos(v*21)+.71*sin(theta*17-v*32))*step(1,.76,v)+.55*sin(16*d.y+24*d.x+19*d.z)
    p.addScaledVector(n,lerp(-.077,radius*(.083+.174*swells),level))
    const offset=bed.p.length
    if(u*t>0){
      // A circular crown, a steep nape and a shallow temple cover very
      // different areas per UV cell. Allocate tufts by fitted area.
      const left=new V().fromArray(bed.p,offset-3).sub(p),up=new V().fromArray(bed.p,offset-3*(width+1)).sub(p)
      total+=left.cross(up).length()*level
      areas.push(total)
    }
    bed.vertex(p,u*(top?2.73:3.6),v*1.837,g.tone(.283+.347*level,.91+.206*g.noise()+.163*swells))
  })
  let cell=0
  for(let i=0;i<count;i++){
    const area=(i+.5+.131*g.noise())*total/count
    while(cell<areas.length-1&&areas[cell]<area)cell++
    const theta=(cell%width+.5+.415*g.noise())*TAU/width
    const y=(Math.floor(cell/width)+.5+.417*g.noise())/rows,v=top?lerp(.14,1,y):y
    const d=g.scalp.dir(theta,v),strength=top?threshold(d):step(0,.156,v)
    if(strength<.037)continue
    const {p,n}=surface(theta,v)
    const lateral=n.clone().cross(abs(n.y)>.95?new V(1,0,0):new V(0,1,0)).normalize()
    const up=lateral.clone().cross(n).normalize(),phase=TAU*g.random(),slant=.38+.77*g.random()
    const spacing=Math.sqrt(total/count)
    // Hair in a coil grows in *arc length*. Split that growth between lift
    // and extra turns. Curl diameter remains independent of turn count.
    const r=clamp(.477*radius+.565*spacing,.917*radius,1.433*radius)*(.818+.376*g.random())*(.58+.42*strength)
    const radius0=soften(r*triple(a.curl,.878,.0027),.422,.651)
    const pitch=soften(.77+.0045*a.curl,1.22,1.39)
    const turns=(.86+g.random()*.843)*(type>7?1.22:.956)*pitch*(1+(top?2.384:g.style==='Short afro'?1.788:1.68)*g.extra),shade=g.pigment()*.931
    const sign=g.random()<.5?-1:1
    const path=(t:number)=>{
      const angle=phase+sign*t*TAU*turns,k=sin(PI*t),arc=radius0*(.56+.412*k)
      const part=g.scalp.part*step(.09,.85,d.z)*bell((d.x-g.scalp.part)/.56)
      const center=p.clone().addScaledVector(n,radius0*(k-.522)+arc*.354*cos(angle))
        .addScaledVector(lateral,arc*(type===10?Math.asin(sin(angle))*.79:sin(angle)))
        .addScaledVector(up,radius0*(.477-slant*t)+arc*.69*cos(angle))
        .addScaledVector(lateral,k*radius0*(part+.0021*(a.wave-50)*sin(t*TAU+phase)))
      return {p:center,n}
    }
    const guide=g.lock(path,{width:radius0*(.283+.141*g.random())*(1.097-.002*a.separation),depth:.648,shade,steps:Math.ceil(turns*12),coils:true,start:.17,end:.921,tip:.62,free:radius0*.91})
    if(i%4===0&&g.fly>.01)g.lock(t=>{
      const q=path(t);q.p.addScaledVector(n,g.fly*radius0*.693*sin(PI*t));return q
    },{width:radius0*.689,steps:17+Math.round(g.extra*27),fine:true,start:.34,end:.96,shade,guide})
  }
}

export function puff(g:Groom){
  const {h,style,scalp}=g,full=style==='Afro',compact=style==='Short afro'
  const amount=soften(g.volume*(.42+.58*soften(g.length,1.5,3.22)),1.62,5.63)
  const bulk=amount*(full?.624:compact?.161:.309),size=(compact?.093:full?.126:.132)*Math.sqrt(amount)
  g.cover(d=>.033+(.026+.054*d.y)*step(0,1,d.y))
  const surface=(theta:number,v:number)=>{
    const line=scalp.line(theta),phi=lerp(line,PI*.5,v),d=polar(theta,phi)
    const lift=step(0,.278,v)**.639,edge=step(.527,1,cos(theta))
    const n=scalp.normal(d),side=1-edge*.69
    const puff=bulk*lift*(1-.048*cos(12*d.x+7*d.y-3*d.z)+.039*sin(7*d.y+11*d.z))
    const p=scalp.point(d,.039)
    p.x+=puff*d.x*(full?1.27:compact?.99:1.076)
    p.y+=puff*(d.y-.395*side*step(.42,0,v))+.026*lift*h.ry
    if(!full&&!compact)p.y+=puff*(.178*step(0,.924,v)-.364*edge*step(.58,.25,v))
    p.z+=puff*d.z*(1.031-.29*edge)
    return {p,n}
  }
  textureCurls(g,surface,size);g.hairline()
}
