import {C,Surface,PI,TAU,cos,sin,lerp,step,abs,max,type Vec,type Weights} from './math'
import type {Item} from '../model'
import {drafts,type Draft} from '../fashion'

type Panel=(u:number,v:number,offset?:number)=>Vec
type Bind=(p:Vec)=>Weights
type Dye=InstanceType<typeof C>
const cream=new C('#fcf4df'),black=new C('#24232a'),brass=new C('#dba75e')

// Pattern-space parts use the same panel functions and bindings as the main
// piece. Cloth.attach transfers the solved displacement to these surfaces.
export class Tailoring {
  readonly trim=new Surface()
  private d:Draft
  private ink:Dye
  private main:Dye
  private shadow:Dye
  private detail:boolean
  private bind:Bind=()=>0
  constructor(g:Item){
    this.d=drafts[g.id];this.main=new C(g.color);this.shadow=this.main.clone().multiplyScalar(.58)
    this.ink=new C(g.trim??g.thread??g.color);this.detail=g.detail>10
  }
  private panel(color:Dye,fn:Panel,n=24,m=5){
    this.trim.grid(n,m,(u,v)=>{const q=fn(u,v);this.trim.add(q,u,v,color.clone().multiplyScalar(.91+.09*sin(PI*v)),this.bind(q))})
  }
  private line(color:Dye,path:(t:number)=>Vec,r=.013,n=32){
    this.trim.thread(Array.from({length:n+1},(_,k)=>path(k/n)),r,color,this.bind,5)
  }
  private button(p:Vec,r:number,color=brass){
    this.trim.grid(12,6,(u,v)=>{const a=TAU*u,b=PI*(v-.5),q=p.clone();q.x+=r*cos(a)*cos(b);q.y+=r*sin(a)*cos(b);q.z+=.67*r*sin(b);this.trim.add(q,u,v,color,this.bind(p))})
  }
  private bow(q:Vec,s:number,size:number,color:Dye){
    this.panel(color,(u,v)=>{
      const p=q.clone();p.x+=s*size*u;p.y+=size*((v-.5)*(.38+.781*u)+.048*u)
      p.z+=size*(.26*sin(PI*u)+.07*cos(v*TAU));return p
    },12,9)
    if(s===1)this.button(q,size*.248,color)
  }
  bodice(at:Panel,bind:Bind,s:number,f:number){
    const {d,ink,main,shadow}=this;if(!d)return;this.bind=bind
    const {collar,finish,trim}=d,front=f>0,tailored=finish==='blazer'||finish==='double'||finish==='tux'
    const neck=(u:number,v:number,o=.053)=>at(u*.661,1-.039*v,o)
    if(trim==='tip'||trim==='college'||trim==='raglan'||trim==='lace'||trim==='piping'){
      this.panel(ink,(u,v)=>neck(u,v*(trim==='lace'?.829+.31*sin(PI*u*29):.88),.065),48)
      this.line(ink,u=>neck(u,0,.061),.043)
      if(trim==='college')this.line(shadow,u=>neck(u,.48,.079),.018)
      if(trim==='lace'&&this.detail)this.line(ink,u=>neck(u,.89+.32*sin(PI*u*29),.073),.016,128)
    }
    if(collar==='roll'||collar==='zip'||collar==='stand'){
      const h=collar==='roll'?.561:.288
      const rim=(u:number,v:number)=>{const q=neck(u,0,.041);q.y+=v*h;q.x*=1+v*.03+.042*sin(v*PI);q.z+=f*(.039*sin(PI*v)-.184*v)*cos(PI*u*.5);return q}
      this.panel(main,rim,28,8);this.line(shadow,u=>rim(u,1),.029)
      if(collar==='roll')this.line(main,u=>rim(u,.61),.047)
      if(front&&s>0&&collar==='zip'){
        this.line(shadow,v=>at(0,.66+.34*v,.065),.049);this.line(ink,v=>at(0,.66+.34*v,.087),.019)
        this.line(ink,v=>rim(0,v),.024);this.button(at(0,.872,.111),.046)
      }
    }
    if(trim==='rally'||trim==='arc'){
      const curve=(u:number)=>trim==='arc'?.591+.182*sin(u*1.63):.674+.178*step(.33,.91,u)
      this.panel(ink,(u,v)=>at(u,curve(u)+v*(trim==='arc'?.086:.063),.043))
      this.line(trim==='rally'?black:cream,u=>at(u,curve(u)-.024,.042),.018)
    }
    if(trim==='western')for(const offset of [0,.016])this.line(ink,u=>at(u,.781-.096*sin(u*PI)+offset,.034),.014)
    if(trim==='college'||trim==='piping'||trim==='tip'&&d.block==='knit'){
      this.line(ink,u=>at(u,.028,.057),.028);if(trim==='college')this.line(ink,u=>at(u,.057,.067),.025)
    }
    if(finish==='belt'&&d.block!=='coat'){
      this.panel(ink,(u,v)=>at(u,.017+.077*v,.051))
      if(front&&s===1)this.button(at(.008,.055,.112),.088,brass)
    }
    if(!front)return
    if(collar==='polo'||collar==='camp'){
      const leaf=(u:number,v:number)=>{
        const q=at(.043+.492*u+.161*v,1-v*(.082+.111*sin(u*PI)),.084+.051*v)
        q.x+=s*.065*v;q.y+=.074*(1-v);return q
      }
      this.panel(trim==='tip'?ink:main,leaf,20,12);this.line(shadow,u=>leaf(u,1),.014)
      if(collar==='polo'){
        this.panel(shadow,(u,v)=>at(.039*u,.771+.229*v,.036),4,12)
        if(s>0)for(const v of [.798,.874,.949])this.button(at(0,v,.078),.032,cream)
      }
    }
    if(trim==='corset'){
      for(const a of [.142,.37,.62]){
        const bone=(v:number)=>at(a-.06*sin(v*PI),.037+.67*v,.043)
        this.line(shadow,bone,.032);this.line(ink,bone,.009)
      }
      if(this.detail)for(let k=0;k<6;k++){
        const y=.146+.086*k;this.button(at(.06,y,.059),.027,ink)
        this.line(ink,t=>at(.062*(1-t),y+.049*t,.062),.011,6)
        this.line(ink,t=>at(.062*t,y+.049+.034*t,.062),.011,6)
      }
    }
    if(trim==='sash'&&(s===1||d.block==='coat')){
      const arc=(u:number,v:number)=>{
        const x=2*u-1,q=at(.587*abs(x),.5+.32*x+.064*v,.066+.028*sin(v*PI));q.x*=x<0?-1:1;return q
      }
      this.panel(ink,arc,36,5);this.line(shadow,u=>arc(u,0),.017)
    }
    if(tailored){
      const tux=finish==='tux',double=finish==='double',tip=double?.395:.434
      // Contrast shirt insert and the two folds of a notched lapel.
      this.panel(ink,(u,v)=>at(.292*u*v,lerp(tip,.998,v),.059),14,22)
      const flap=(u:number,v:number)=>{
        const notch=.079*step(.717,.766,v)*step(.83,.77,v)
        const x=.276*v+(.204*sin(v*2.51)+.023-notch)*u
        return at(x,lerp(tip,.985,v)-.063*u*(1-v),.091+.05*sin(PI*u))
      }
      this.panel(tux?black:shadow,flap,15,31);this.line(tux?black:main,t=>flap(1,t),.018)
      if(tux)this.bow(at(0,.913,.149),s,.313,black)
      else if(s>0)this.panel(double?navyTie:burgundy,(u,v)=>{const x=(2*u-1)*(.039+.022*v-.017*sin(PI*v));const q=at(abs(x),lerp(tip+.081,.984,v),.098);if(x<0)q.x*=-1;return q},8,21)
      if(double||s>0)for(const y of (double?[.28,.419,.554]:[.273,.411]))this.button(at(double?.134:0,y,.074),.067,double?brass:black)
      this.line(shadow,u=>at(.329+.369*u,.227+.04*u,.07),.052)
      if(s>0&&this.detail)this.line(ink,u=>at(.322+.213*u,.618+.017*u,.067),.033)
    }
    if(finish==='bow')this.bow(at(0,d.block==='shirt'?.866:.023,d.block==='shirt'?.261:.141),s,.311,ink)
    if(finish==='pouch'&&this.detail){
      const pocket=(u:number,v:number)=>at(u*(.48-.226*step(.37,.96,v)),.071+.302*v,.057+.043*sin(PI*v))
      this.panel(main,pocket,16,14);this.line(shadow,u=>pocket(u,1),.018);this.line(shadow,v=>pocket(1,v),.048)
    }
    if(finish==='twin'&&this.detail){
      const pocket=(u:number,v:number)=>at(.192+.322*u,.447+.203*v-.052*sin(u*PI)*(1-v),.046+.013*sin(PI*v))
      this.panel(main,pocket,16,16);this.line(shadow,u=>pocket(u,0),.014);this.line(shadow,u=>pocket(u,.831),.025)
      this.button(pocket(.5,.877),.037,brass)
    }
    if(finish==='varsity'||finish==='button'||finish==='puffer'||finish==='zip'){
      const zip=finish==='zip'||finish==='puffer'
      this.line(shadow,v=>at(.013,v,.059),zip?.043:.061)
      if(zip)this.line(ink,v=>at(.009,v,.086),.013)
      else if(s>0)for(let i=0;i<7;i++)this.button(at(.009,.086+i*.139,.112),.049,cream)
      if(this.detail&&d.block!=='knit'&&d.block!=='biker')this.line(shadow,u=>at(.377+.202*u,.18+.198*u,.057),.051)
    }
    if(trim==='piping')this.line(ink,v=>at(.029,v,.068),.021)
  }
  sleeve(at:Panel,bind:Bind){
    const {d,ink,shadow}=this;if(!d)return;this.bind=bind
    const {trim,finish}=d
    if(trim==='tape'||trim==='double'||trim==='rally'||trim==='piping'){
      const count=trim==='double'?2:1
      for(let j=0;j<count;j++)this.panel(ink,(u,v)=>at(.5+(j-(count-1)*.5)*.058+(u-.5)*(trim==='rally'?.144:trim==='piping'?.016:.032),.056+.903*v,.034),5,28)
    }
    if(trim==='tip'||trim==='double'||trim==='piping'||trim==='college'||trim==='arc'||trim==='rally'||trim==='lace'){
      const band=trim==='college'?.034:.058
      this.panel(ink,(u,v)=>at(u,.93+v*band,.037),44,4)
      if(trim==='college'||trim==='double')this.line(ink,u=>at(u,.888,.037),.028,44)
      if(trim==='rally'||trim==='arc')this.panel(ink,(u,v)=>at(u,.377+.153*v+.079*cos(TAU*u),.039),44,6)
    }
    if(finish==='puffer')for(let i=2;i<7;i++)this.line(shadow,u=>at(u,i/7,.016),.014,48)
  }
  leg(get:Panel,bind:Bind,f:number,s:number,waist:number,hem:number,knee:number,topHem:number){
    const {d,ink,main,shadow}=this;if(!d)return;this.bind=bind
    const {front,trim}=d,full=waist-hem,short=d.block==='shorts'
    if(trim==='double'||trim==='tape'||trim==='arc'){
      const line=trim==='double'?.063:trim==='arc'?.136:.052
      this.panel(ink,(u,v)=>get(1-line*(u+(trim==='double'?.292:0))-(trim==='arc'?.128*sin(PI*v):0),lerp(waist-.244,hem+.021,v),.032),6,short?32:66)
    }
    if(trim==='double'||trim==='arc'||trim==='piping'||trim==='lace'){
      this.panel(ink,(u,v)=>get(u,hem+.018+v*(trim==='lace'?.131+.051*sin(u*TAU*12):.082),.032),trim==='lace'?72:32,5)
    }
    if(front==='pressed'||front==='pleat'||front==='dart'){
      const path=(v:number)=>get(.503-.209*step(.42,.92,v),lerp(hem+.031,waist-.299,v),.026)
      this.line(main,path,.018,63)
      if(f===1&&front!=='pressed')for(const k of (front==='dart'?[.35]:[.192,.315])){
        this.line(shadow,v=>get(k+.095*v,waist-.29-v*1.391,.027),.016)
      }
    }
    if(front==='turnup'||front==='jogger'){
      const end=(u:number,v:number)=>get(u,hem+.39*v,.047)
      this.panel(front==='turnup'?main.clone().lerp(cream,.216):shadow,end,36,5);this.line(shadow,u=>end(u,1),.025)
      if(front==='turnup')this.line(main,u=>end(u,.914),.019)
    }
    if((front==='jogger'||front==='draw')&&f===1&&this.detail&&topHem>waist-.23){
      this.line(ink,t=>get(.053+.037*sin(5*t),waist-.14-.851*t,.072+.055*t),.023)
      this.button(get(.053,waist-.14,.095),.043,ink)
    }
    if(front==='cargo'&&this.detail){
      const top=max(hem+1.19,knee*.442),h=short?.921:1.266
      const pocket=(u:number,v:number)=>get(.604+.396*u,top-v*h-.044*sin(PI*u),.097+.061*sin(PI*v)+.036*cos(PI*u*5))
      this.panel(main,pocket,16,19);this.line(shadow,u=>pocket(u,1),.025);this.line(shadow,v=>pocket(0,v),.016)
      this.panel(shadow,(u,v)=>get(.583+.417*u,top+.064-v*.298,.196),16,5)
      this.button(get(.682,top-.124,.225),.044,ink)
    }
    if(front==='patch'&&this.detail){
      this.line(shadow,u=>get(u,waist-full*.655+.095*sin(TAU*u),.043),.022)
      if(f>0){
        const top=waist-full*.455
        this.panel(main.clone().multiplyScalar(.78),(u,v)=>get(.24+.556*u,top-full*.216*v,.046),17,12)
        this.line(shadow,v=>get(.24,top-full*.216*v,.057),.015)
      }
    }
    if(front==='distressed'&&this.detail&&f>0){
      for(let j=0;j<3;j++){
        const y=short?hem+.13+.295*j:knee+.22+.903*j+.291*s
        for(let n=0;n<9;n++){
          const width=.166+.128*sin(n*PI/9)+.054*cos(n*8+j)
          this.line(n===4?shadow:ink,t=>get(.511+(2*t-1)*width,y+.024*n+.031*cos(9*t+j)+.023*sin(n+11*t)+s*.064*t,.047),n===4?.032:.01,19)
        }
      }
    }
  }
  skirt(at:Panel,bind:Bind){
    const {d,ink,main,shadow}=this;if(!d)return;this.bind=bind
    const {edge}=d
    // A small normal offset instead of a second skeleton for the welt.
    const layer=(u:number,v:number,o=.038)=>{const p=at(u,v);p.x+=sin(TAU*u)*o;p.z+=cos(TAU*u)*o;return p}
    if(edge==='band'||edge==='buttons'||d.block==='skirt'){
      this.panel(edge==='band'&&d.accent?ink:main,(u,v)=>layer(u,v*.066),108,4)
      this.line(shadow,u=>layer(u,.064),.017,108)
    }
    if(!this.detail)return
    if(edge==='lace'||edge==='tipped'||edge==='ruffle'||edge==='tiers'){
      for(const v of edge==='tiers'?[.38,.667,.998]:[.992]){
        this.panel(edge==='ruffle'?main:ink,(x,k)=>{
          const border=edge==='lace'?.049+.024*cos(24*TAU*x):.023
          return layer(x,v-k*border,.034+.035*sin(PI*k))
        },edge==='lace'?216:108,5)
        if(edge==='tipped')this.line(ink,x=>layer(x,v-.042),.029,108)
      }
    }
    if(edge==='buttons'||edge==='wrap'){
      const fly=(k:number,t:number)=>layer(.013*k+(edge==='wrap'?.091+.211*t**2:0),t,.054)
      this.panel(main,fly,6,38);this.line(shadow,t=>fly(1,t),.016,38)
      if(edge==='buttons')for(let j=0;j<6;j++)this.button(fly(.34,.064+.161*j),.061,ink)
    }
  }
}
const burgundy=new C('#722333'),navyTie=new C('#233149')
