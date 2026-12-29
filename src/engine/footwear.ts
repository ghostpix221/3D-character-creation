import * as T from 'three'
import {C,V,Surface,PI,TAU,cos,sin,clamp,abs,step,lerp,sideName,min,max,bell,type Vec} from './math'
import type {Rig} from './human'
import type {Tailor} from './patterns'
import {fabric,solid} from './materials'
import {drafts,openShoe,shoeLift} from '../fashion'
import type {Item} from '../model'
import {cutDelta} from '../ranges'

type Dye=T.Color
type Face=(t:number,v:number)=>Vec
const dark=new C('#202026'),white=new C('#f9f8f5'),steel=new C('#b7bac0')

// Sections along the last run heel to toe. Sole, vamp, tongue, toe cap and
// quarters share those sections. Boot shafts flex from the foot to the shin.
export function footwear(r:Rig,g:Item,parent:T.Group,tailor:Tailor){
  const d=drafts[g.id],last=d.last,heel=d.heel??0,sole=d.sole!,floor=r.ground-shoeLift(g.id)
  const group=new T.Group();group.name=g.name;group.userData={slot:g.slot,pattern:g.id};parent.add(group)
  const upper=new Surface(),rubber=new Surface(),trim=new Surface(),metal=new Surface()
  const aj=last==='four',force=last==='force',court=last==='court',canvas=last==='canvas',run=last==='runner',combat=last==='boot',boot=last==='ankle'||combat
  const pump=last==='pump',mary=last==='mary',ballet=last==='ballet',moc=last==='moc',derby=last==='derby',open=openShoe(g.id),slim=open||last==='ankle'
  const sneaker=!slim&&!combat,low=pump||mary||ballet,point=pump||last==='ankle',raised=aj||canvas||boot
  const accent=new C(g.trim??g.color),leather=new C(g.color),shadow=leather.clone().multiplyScalar(.46)
  const stitch=new C(g.thread??(slim?g.color:'#dfdedb')),lacing=sneaker?white:shadow
  const W=r.footWidth*(point?.482:slim?.501:.533)+(slim?.029:.068)+cutDelta(g.fit)*.00102
  const L=r.footLen+(point?.377:slim?.196:.28),outsole=aj||combat||slim?dark:canvas?accent:white
  for(const sign of [-1,1]){
    const foot=r.at('foot'+sideName(sign)),bone=r.id['foot'+sideName(sign)]
    const shin=r.id['lowerleg01'+sideName(sign)]
    const bind=(q:Vec)=>{
      const blend=boot?step(1.252,1.951,q.y-r.ground):0
      return blend?[bone,1-blend,shin,blend]:bone
    }
    const behind=r.footLen*(r.p.male?.273:.246),base=foot.z-behind
    const xyz=(x:number,y:number,t:number)=>new V(foot.x+sign*(x+.041+.047*sin(t*PI)),floor+y,base+L*t)
    const drop=(t:number)=>heel*(1-step(.197,.716,t))
    const lift=(t:number)=>drop(t)+step(.797,1,t)*(point?.069:run?.172:.078)+.021*step(.113,0,t)
    const width=(t:number)=>{
      const shape=1-abs(2*t-1)**(slim?3.6:4.3)
      const taper=point?1-.96*step(.68,1.125,t):1-.148*step(.823,1,t)
      return W*max(0,shape)**.49*(.808+.192*step(.434,.66,t)-(slim?.084:.021)*bell((t-.424)/.127))*taper
    }
    const throat=low?.625:moc?.437:derby?.377:boot?.402:.414
    const height=(t:number)=>{
      const heelCup=step(.348,.038,t),rise=step(.748,.336,t),nose=step(.812,1,t)
      if(low)return .155+.48*heelCup+.138*step(.506,.739,t)-.172*nose
      if(moc||derby)return .245+.367*rise+.081*heelCup-.093*nose
      return .248+.523*rise+.108*heelCup+(raised?.218*rise:0)+(boot?.157*rise:0)-.11*nose-(force?.086*rise:0)
    }
    const lip=(t:number)=>width(t)*(low?.92:slim?.83:.862)
    // Shape the covered instep to the last, leaving the actual ankle/foot
    // surface visible through the topline of open shoes, including pumps.
    if(!boot)for(let i=0;i<r.t.head.n;i++){
      const q=r.positions[i];if(r.t.reg[i]!==9||sign*q.x<0)continue
      const t=clamp((q.z-base)/L),reach=step(foot.y+.209,foot.y-.115,q.y)
      const mid=foot.x+sign*(.041+.047*sin(t*PI)),w=lip(t)*.852
      if(!open){
        q.x=lerp(q.x,mid+clamp(q.x-mid,-w,w),reach)
        q.z=lerp(q.z,clamp(q.z,base+L*.064,base+L*.414),.77*reach)
        continue
      }
      const toe=step(throat-.262,throat-.032,t)
      q.x=lerp(q.x,mid+clamp((q.x-mid)*.87,-w,w),max(reach,toe))
      q.y+=(lift(t)-heel)*max(toe,reach)+.062*reach
      const top=floor+lift(t)+sole+height(t)+.117*step(.827,.401,t)-.032
      q.y=lerp(q.y,min(q.y,top),toe)
    }
    const patch=(surface:Surface,dye:Dye,fn:Face,n=28,m=7)=>{
      surface.grid(n,m,(u,v)=>{const q=fn(u,v);surface.add(q,2*u,v,dye,bind(q))})
    }
    const cord=(surface:Surface,dye:Dye,fn:(k:number)=>Vec,radius:number,n=30)=>{
      surface.thread(Array.from({length:n+1},(_,i)=>fn(i/n)),radius,dye,bind,6)
    }
    const stud=(s:Surface,p:Vec,rad:number,ink:Dye)=>{
      patch(s,ink,(u,v)=>p.clone().addScaledVector(new V(cos(u*TAU)*sin(PI*v),cos(PI*v),sin(u*TAU)*sin(PI*v)),rad),8,4)
    }
    const profile=(u:number,v:number,offset=0)=>{
      const t=.5+.5*cos(u*TAU),side=sin(TAU*u)<0?-1:1
      const x=side*width(t)*(1.038+.021*sin(v*PI)+offset-.014*cos(v*TAU))
      return xyz(x,lift(t)+sole*v,t)
    }
    patch(rubber,outsole,profile,84,9)
    patch(rubber,slim?accent:outsole,(u,v)=>{const p=profile(u,0);p.x=lerp(p.x,foot.x+sign*.061,v);return p},84,2)
    for(const v of [.065,.88])cord(rubber,slim?shadow:outsole,k=>profile(k,v,.012),.012,76)
    if(heel){
      // A tapering heel has its own contact patch at floor height. The front
      // platform stays on the same plane as the tip throughout the walk cycle.
      const post=(u:number,v:number)=>{
        const block=mary||last==='ankle',w=block?.242+.044*v:.042+.228*v**4
        return xyz(w*sin(TAU*u),v*(heel+.027),.187+cos(TAU*u)*w*(block?.384:.319)-.04*v)
      }
      patch(upper,white,post,28,14);cord(rubber,dark,u=>post(u,.023),.024,28)
      patch(rubber,dark,(u,v)=>post(u,0).lerp(xyz(0,0,.187),v),28,1)
    }
    const side=(edge:number,t:number,v:number,o=0)=>{
      const x=lerp(width(t),lip(t),v**2)+(.018*sin(PI*v)+o)*step(0,.036,min(1-t,t))
      return xyz(edge*x,lift(t)+sole+v*height(t),t)
    }
    const across=(t:number,x:number,offset=0)=>{
      const arc=low?.174:slim?.196:.231
      return xyz(lip(t)*x,lift(t)+sole+height(t)+offset+arc*max(0,1-x*x)**.576*step(1,.878,t),t)
    }
    const shoeRoof=(u:number,v:number)=>across(lerp(throat,1,u),v*2-1)
    patch(upper,white,shoeRoof,36,32)
    const opening=(u:number,v:number)=>{
      const x=u*2-1,t=throat+.059*(1-x*x)*(low?1:-1)-.039*v
      return across(t,x,.011+.007*v)
    }
    patch(upper,white,opening,32,4);cord(trim,low?leather:shadow,u=>opening(u,1),.018)
    const calf=boot?tailor.leg(r.ground+1.988):null
    const rim=(a:number)=>{
      const {outer,inner,hi,lo}=calf!
      return new V(sign*((outer+inner)*.5+((outer-inner)*.5+.103)*sin(a)),r.ground+1.988,(hi+lo)*.5-((hi-lo)*.5+.099)*cos(a))
    }
    if(boot)patch(upper,white,(u,v)=>across(throat,u*2-1).lerp(rim(PI),v),24,8)
    for(const edge of [-1,1]){
      const wall=(t:number,v:number,o=0)=>side(edge,t,v,o)
      patch(upper,white,wall,69,16)
      cord(trim,low?leather:shadow,k=>wall(k*throat,1),aj?.048:.019,38)
      if(!boot){
        // Turn the topline inward, then close the lining below the instep.
        const inner=(u:number,v:number)=>{
          const t=u*throat,q=wall(t,1),depth=height(t)-.052
          q.x-=edge*sign*lip(t)*v
          q.y-=depth*step(0,open?.43:.66,v)
          return q
        }
        patch(trim,shadow,inner,38,12)
        if(sneaker)patch(trim,leather,(u,v)=>inner(u,v*.186).add(new V(0,.012,0)),38,4)
      }
      if(slim){
        cord(trim,stitch,k=>wall(k,.054,.012),.007,48)
        if(!low)cord(trim,shadow,k=>wall(.15+.16*k,.08+.92*k,.012),.014,18)
      }
      if(boot){
        const shaft=(u:number,v:number)=>{
          const t=throat*u,p=wall(t,1)
          return p.lerp(rim(edge*PI*u),v)
        }
        patch(upper,white,shaft,32,9);cord(trim,shadow,u=>shaft(u,1),.045)
        if(!combat||edge<0)cord(metal,accent,t=>shaft(.54,t),.017,14)
      }
      if(sneaker||combat){
        const capColor=canvas?accent:court?accent:run?dark:leather
        const cap=(u:number,v:number)=>wall(lerp(.64+.116*(1-v),.991,u),.028+.89*v,.013)
        patch(trim,capColor,cap,22,6);cord(trim,stitch,k=>cap(k,.937),.008)
        const overlay=(u:number,v:number)=>wall(.014+u*(.266+.072*v),.038+v*.768,.019)
        patch(trim,aj?shadow:capColor,overlay,22,6)
        if(aj){
          // Perforated quarter grille between two triangulated lace supports.
          const cage=(u:number,v:number)=>wall(.309+.329*u+.028*v,.188+v*(.415+.119*u),.031)
          patch(trim,dark,cage)
          for(let i=0;i<=14;i++)cord(trim,steel,v=>cage(i/14,v),.008,7)
          for(let i=0;i<=7;i++)cord(trim,steel,v=>cage(v,i/7),.008,16)
          for(const [a,b] of [[.121,.367],[.575,.656]]){
            const wing=(u:number,v:number,o=0)=>wall(lerp(a,b,v)+(u-.5)*(.073+.051*v),.129+.771*v,.062+o)
            patch(trim,dark,wing,8,16);patch(trim,accent,(u,v)=>wing(u,.726+.271*v,.016),9,4)
            for(let k=0;k<3;k++)for(const j of [0,1])stud(rubber,wing(.208+.283*k,.806+j*.101,.021),.019,dark)
          }
          patch(rubber,white,(u,v)=>wall(.014+u*.969,.093*v,.017),48,3)
          patch(rubber,white,(u,v)=>profile(.5+edge*(.108+.365*u),.23+v*.698,.042),43,8)
          const air=(u:number,v:number,o=0)=>profile(.5+edge*(.112+.127*u),.282+v*.558,.074+o)
          patch(trim,dark,air,25,5);patch(trim,steel,(u,v)=>air(.075+.85*u,.183+v*.601,.019),24,3)
          for(const k of [.26,.54,.81])cord(trim,shadow,t=>air(k,t),.014,4)
        }
        if(force||court){
          const wing=(u:number,v:number,o=0)=>{
            const b=1-u,k=3*u*b
            const t=.054*b**3+k*((.554-.123*v)*b+(.826-.225*v)*u)+.635*u**3
            const y=.893*b**3+k*((-.128+.513*v)*b+(-.129+.431*v)*u)+.787*u**3
            return wall(t,y,.053+o)
          }
          patch(trim,accent,wing,42,9)
          for(const v of [.052,.944])cord(trim,stitch,k=>wing(k,v,.012),.007,46)
          for(const t of [.426,.471])stud(rubber,wall(t,.244,.018),.019,shadow)
          if(force&&g.detail>10){
            // Raised lettering follows the curved midsole on each side.
            const stamp=(x:number,y:number)=>profile(.5-edge*Math.acos(1-2*(.194+(.5-x)*.134*sign*edge))/TAU,.294+.444*y,.036)
            for(const [x,y,a,b] of [[0,0,.19,1],[.19,1,.371,0],[.071,.39,.302,.39],[.49,0,.49,1],[.65,0,.65,1],[.65,1,.902,1],[.902,1,.989,.785],[.989,.785,.926,.522],[.926,.522,.65,.522],[.811,.522,1,0]]){
              cord(trim,accent,k=>stamp(lerp(x,a,k),lerp(y,b,k)),.013,5)
            }
          }
        }
        if(run){
          for(let i=0;i<4;i++)patch(trim,i%2?accent:dark,(u,v)=>wall(.136+i*.116+v*.134+u*.042,.076+.786*v,.033),5,13)
          patch(trim,dark,(u,v)=>wall(.031+.952*u,.028+v*(.184+.087*cos(u*7*PI)),.037),44,4)
        }
        if(g.detail>10)for(let i=0;i<24;i++){
          const t=.042+.039*i
          cord(rubber,outsole,k=>wall(t+.009*k,.011,.026).add(new V(0,-sole*.65,0)),.012,2)
        }
      }
    }
    if(aj){
      const heelTab=(u:number,v:number)=>xyz((u-.5)*.561,sole+.654+v*.64,.016-.023*v+.145*(u-.5)**2)
      patch(rubber,dark,heelTab,20,7);for(const v of [.64,.78,.92])cord(trim,accent,u=>heelTab(u,v),.018,14)
    }
    if(sneaker||derby||combat){
      const tongue=(u:number,v:number)=>{
        const x=.639*(u*2-1),t=lerp(.703,.338,v)
        return across(t,x,.027+v**5*(combat?.719:raised?.278:.082))
      }
      patch(upper,white,tongue,16,19)
      if(!derby)patch(trim,accent,(u,v)=>tongue(.234+.532*u,.802+.184*v).add(new V(0,.009,.012)),10,7)
      if(g.detail>10){
        const holes=derby?4:combat?10:7
        for(let j=0;j<holes;j++){
          const v=.049+j*(combat?.887:.721)/(holes-1)
          for(const k of [-1,1]){
            const p=tongue(k>0?1:0,v)
            stud(metal,p,derby?.029:.044,combat?accent:steel)
            const lace=(u:number)=>tongue(k>0?u:1-u,v+.064*u).add(new V(0,.025+.026*sin(PI*u),0))
            cord(trim,lacing,lace,derby?.018:.028,10)
          }
        }
        if(force||court){
          for(let j=0;j<4;j++)for(let i=-3;i<=3;i++)stud(trim,across(.754+.042*j+.019*cos(i*.933),i*.206,.009),.015,shadow)
          cord(metal,steel,k=>tongue(.368+.264*k,.079).add(new V(0,.077,0)),.041,6)
        }
      }
    }
    if(moc||derby||canvas){
      const front=derby?.772:canvas?.751:.801
      cord(trim,canvas?accent:stitch,k=>across(front+.061*sin(PI*k),k*2-1,.014),.013)
      if(moc){
        patch(trim,leather,(u,v)=>across(.508+.123*v,2*u-1,.031),24,6)
        cord(metal,accent,k=>across(.585,k*.633-.317,.061),.029,16)
        for(const k of [-1,1])cord(trim,accent,t=>across(.479+.364*t,.81*k,.021),.021)
      }
      if(canvas)patch(trim,accent,(u,v)=>across(.801+.199*v,2*u-1,.021),28,12)
      if(derby&&g.detail>10)for(let j=0;j<=14;j++)stud(trim,across(front+.061*sin(PI*j/14)+.041,(j-7)/7,.016),.011,shadow)
    }
    if(mary){
      const strap=(u:number,v:number)=>{
        const t=.342+.066*v+.084*sin(PI*u)
        const arch=(foot.y-r.ground+.161-.124*v)*sin(PI*u)
        return xyz(-width(t)*cos(PI*u),sole+lift(t)+height(t)*.62+arch,t)
      }
      patch(trim,leather,strap,28,6);stud(metal,strap(.803,.5),.073,accent)
    }
    if(ballet&&g.detail>10)for(const k of [-1,1])cord(trim,accent,t=>across(.721+.046*sin(TAU*t),k*.544*sin(t*PI),.062),.026)
  }
  r.mesh(g.name,upper.geometry(),fabric(g),group)
  r.mesh(g.name+' · soles',rubber.geometry(),solid('#ffffff',.781),group)
  if(trim.length)r.mesh(g.name+' · panels',trim.geometry(),solid('#ffffff',.517),group)
  if(metal.length)r.mesh(g.name+' · eyelets',metal.geometry(),solid('#ffffff',.28,.48),group)
}
