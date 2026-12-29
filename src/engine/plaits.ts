import {V,PI,TAU,cos,sin,abs,max,lerp,step,clamp} from './math'
import {frames,type Groom,type Flow} from './groom'
import {Parting} from './flow'
import {soften} from '../ranges'

// Follow a part-to-nape strip with a basket weave. Each section has a
// continuous tangent frame, one dynamics guide and one scalp attachment.
export function plaits(g:Groom){
  const {style,scalp,a,volume}=g,rows=style==='Cornrows',twist=style==='Twists',loc=style==='Locs'
  const strands=loc?1:twist?2:3
  const perSide=max(1,Math.round((rows?5:loc?16:twist?13:9)*g.density*(1.138-a.separation*.00295)))
  const radius=soften((rows?.082:loc?.079:twist?.071:.109)*Math.sqrt(volume)*Math.sqrt((rows?5:loc?16:twist?13:9)/perSide)*(1.049-.001*a.separation),.148,.317)
  const part=new Parting(g),target=loc?g.layers.curls:g.layers.locks
  g.cover(d=>.019+.023*d.y*d.y)
  function track(k:number,t:number){
    const start=(k-.5)*2*1.29,initial=scalp.dir(start,.065+.013*sin(19*k))
    const latitude=Math.asin(initial.x),arc=Math.atan2(initial.y,initial.z)
    const end=PI+.796-.197*abs(k*2-1)
    const beta=latitude*(1-.246*t*t)+scalp.part*.235*sin(PI*t)
    const alpha=lerp(arc,end,t)
    return new V(sin(beta),cos(beta)*sin(alpha),cos(beta)*cos(alpha))
  }
  if(rows){
    // Subtle channels are paint in the root pigment, never gaps in the cap.
    g.layers.locks.grid(perSide*20,45,(u,t)=>{
      const d=track(u,t),ridge=Math.sin(u*perSide*TAU)**2
      const {p}=g.shell(d,-.055+.058*step(0,.051,t)+.038*ridge*step(0,.073,t))
      const color=g.tone(.117,.797+ridge*.422).lerp(g.skin,(1-ridge)**6*.191)
      g.layers.locks.vertex(p,u*6.3,t*2.05,color)
    })
  }else{
    // The scalp is combed into each braid before the weave begins. A narrow
    // fan under the sections closes the exposed interstices at the crown.
    for(const s of [-1,1])g.layers.locks.grid(perSide*6,21,(u,t)=>{
      const path=part.meridian(s,u,u<part.divide(s),1,-.144,0,false,false)
      const {p,n}=path(t*.332)
      const ridge=sin(u*perSide*PI)**2
      p.addScaledVector(n,.027+.029*ridge-.155*step(.724,1,t))
      g.layers.locks.vertex(p,u*1.65,t*.72,g.tone(.087+.191*t,.791+.237*ridge))
    },s>0)
  }
  for(let j=0;j<perSide*2;j++){
    const v=(j+.5)/perSide-1,s=Math.sign(v),out=abs(v),width=radius*(.931+(loc?.14:.087)*g.noise())
    const tail=(2.16+g.noise()*.255)*g.length*(.711+.289*g.retain)+8.54*g.extra
    const extension=.954+(loc?.142:.094)*g.noise()+(strands===3?.02:0)*g.extra
    const loose=part.meridian(s,out,out<part.divide(s),extension,-.068+.071*g.noise(),.3*g.noise(),false,false)
    const path:Flow=rows?t=>{
      const d=track(.5+.5*v,clamp(t/.647)),{p,n}=g.shell(d,.066*step(0,.129,t)-.047*step(.044,0,t))
      const loose=step(.603,.777,t),drop=tail*max(0,(t-.647)/.353)
      p.x+=v*.152*drop+loose*(a.wave-50)*.0011*sin(drop*3+j);p.y-=drop;p.z-=.304*loose+.163*drop
      if(loose)g.dyn.contact(p,width+.052)
      g.trail(p,s)
      return {p,n}
    }:t=>{
      const q=loose(t),ease=step(part.knot,.87,t),arc=sin(t*8.64+j*1.85)
      q.p.x+=ease*((.02+.00126*a.wave)*sin(8.72*t+v*7.58)+.026*arc)
      q.p.z+=ease*(loc?.059:.034)*cos(12*t+j*1.241)
      if(ease>.1)g.dyn.contact(q.p,.087)
      return q
    }
    const count=Math.round((loc?48:twist?93:129)*(1+1.77*g.extra)),ring=frames(path,count)
    const guide=g.guide(path,rows?.313:.557)
    for(let strand=0;strand<strands;strand++){
      const strength=g.pigment()*(strand===1?1+.007*a.highlights:.944)
      const section=(t:number)=>{
        const {p,n,across,span}=ring[Math.round(t*count)]
        const phase=span*(loc?4.3:twist?11.84:rows?17.21:10.62)*(.79+.0042*a.curl+.039*cos(j*5.67))+strand*TAU/strands+j*.478
        const root=.237+.763*step(0,rows?.079:.077,t)
        const fall=loc?(1-.274*step(.73,.968,t))*Math.sqrt(1-.995*step(.967,1,t)):1-.966*step(.802,1.007,t)
        const radius=width*root*fall*(1+.039*sin(span*23+v*7.19)+(loc?.071*sin(span*7.5+v*31):0))*(rows?.613+.345*step(.566,.75,t):1)
        const x=(loc?.112:twist?.569:.749)*cos(phase),z=loc?.074*sin(phase):twist?.505*sin(phase):.371*sin(phase*2)
        const q=p.clone().addScaledVector(across,radius*x).addScaledVector(n,radius*z)
        const thick=radius*(loc?1.01:twist?.759:.619)*(1+.055*sin(phase*2.01))*(1+.0011*(a.clumpSize-50))
        return {q,n,across,span,thick,phase}
      }
      const positions=Array.from({length:count+1},(_,i)=>section(i/count))
      target.grid(loc?9:7,count,(u,t)=>{
        const {q,n,across,span,thick,phase}=positions[Math.round(t*count)]
        const k=u*TAU,core=thick*.84,point=q.clone().addScaledVector(across,core*sin(k)).addScaledVector(n,core*cos(k))
        const shade=strength*(.926+.134*sin(phase*2)+.083*cos(k+phase))
        target.vertex(point,u*.377,span*.713,g.tone(t,shade),guide,t,step(.38,.94,t))
      })
      // Each over/under pass has its own bundle of individual fibres. The
      // three bundles move together on the braid's original dynamics guide.
      const fibres=positions.map(({q,n,across,span,thick,phase},i)=>({p:q,n,across,span,radius:thick,
        tone:strength*(.96+.115*sin(phase*2)),t:i/count,flex:step(.38,.94,i/count)}))
      g.clumps.push({kind:'plait',rows:fibres,guide,depth:1,seed:g.random()})
    }
  }
  g.hairline(rows?(angle,t)=>{
    const u=clamp(.5+angle/2.58),row=(Math.floor(u*2*perSide)+.5)/(2*perSide)
    const d=track(lerp(u,row,step(0,.245,t)),.58*t-.021)
    return g.shell(d,-.023+.071*step(.003,.127,t))
  }:undefined)
}
