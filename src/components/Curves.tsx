import {useState} from 'react'
import {ChevronLeft,ChevronRight,SlidersHorizontal,RotateCcw} from 'lucide-react'
import {Range,Select} from './Controls'
import {curveGroups,references,preset,maximum,hardMax,dialValue,dialStep,offsetFor,type CurveInfo} from '../engine/curves'
import type {Edit,Params} from '../model'
import './curves.css'

const title='Body Curves & Proportions'
type Group=keyof typeof curveGroups
const groups=Object.keys(curveGroups) as Group[]
const order=[0,6,1,2,7,3,8,4,5,9]
function Outline({index}:{index:number}){
  const [chest,waist,hip,leg]=[[8.6,6.4,9.3,8.3],[7.7,5.6,8,6.5],[10.4,7.1,8.7,8.4],[9.4,5.6,10.6,9],[10.5,8.6,11.4,10.7],[10.5,5.7,11.6,10],[7.1,5.2,8,6.3],[10.6,5,10.6,8.6],[9,7.6,12.7,12],[10.3,4.3,11.4,7.7]][index]
  const edge=`M2 1Q2.6 3 5 3.5L${chest+1.5} 5 Q${chest} 7 ${chest} 10 C${chest} 13 ${waist} 15 ${waist} 18 C${waist} 21 ${hip} 23 ${hip} 28 Q${hip} 31 ${leg} 37`
  return <svg aria-hidden="true" className="figure" viewBox="-14 0 28 38" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round"><g transform={index===6?'translate(0 5) scale(.88)':''}>{[1,-1].map(s=><g key={s} transform={`scale(${s} 1)`}><path d={edge}/><path d={`${edge}H0V1Z`} fill="currentColor" opacity=".12" stroke="none"/></g>)}<path d={`M-${waist} 18 Q0 20 ${waist} 18`} strokeDasharray="1 2" opacity=".75"/><path d="M-1.35 37 L0 30 L1.35 37"/></g></svg>
}
export function OpenCurves({open}:{open:()=>void}){
  return <button className="open-curves" onClick={open}><Outline index={3}/><span>{title}</span><ChevronRight size={15}/></button>
}
// Convert the same dial to real dimensions in the editor and in the limits view.
import {stature,curveMax} from '../ranges'
function units(band:number[]|undefined,ratio:boolean,height:boolean){
  if(!band)return {step:height?.1:1,display:height?(v:number)=>Math.round(v*10)/10:Math.round,raw:(v:number)=>v}
  const precision=ratio?1000:10
  return {step:1/precision,display:(v:number)=>{
    const i=Math.min(band.length-2,Math.floor(v/dialStep))
    return Math.round((band[i]+(band[i+1]-band[i])*(v/dialStep-i))*precision)/precision
  },raw:(v:number)=>{
    const j=band.findIndex(n=>n>=v)
    return j<0?(band.length-1)*dialStep:j===0?0:Math.min(j*dialStep,dialStep*(j-1+(v-band[j-1])/(band[j]-band[j-1])))
  }}
}
export function CurvePanel({part,choose,shape,edit,info,adult}:{part:string;choose:(v:string)=>void;shape:Params;edit:Edit;info?:CurveInfo;adult:{name:string;age:number;male:boolean}}){
  const [limits,showLimits]=useState(false),[area,select]=useState(part as Group)
  const selected=shape.curveProfile??0,group=limits?area:part as Group
  const adjust=(key:string,value:number,shown:number)=>{
    const next={...shape},cap='cap_'+key
    if(limits)next[cap]=shown
    if(!limits||dialValue(shape,key)>value)next[key]=value-offsetFor(next,key)
    edit({shape:next},limits?cap:key)
  }
  function defaults(){
    const next={...shape}
    for(const key of Object.keys(curveGroups[group])){
      delete next['cap_'+key]
      if(dialValue(shape,key)>maximum(next,key))next[key]=maximum(next,key)-offsetFor(next,key)
    }
    edit({shape:next})
  }
  const fields=Object.entries(curveGroups[group]).map(([key,label])=>{
    const height=key==='height',ratio=key==='waistHipRatio',band=info?.bands[key]
    const name=group==='Breasts'?'Breast '+label.toLowerCase():group==='Buttocks'?'Buttock '+label.toLowerCase():label
    const {display,raw,step}=units(band,ratio,height),saved=shape['cap_'+key]
    const cap=band&&saved!==undefined?Math.max(10,raw(saved)):maximum(shape,key)
    const lo=limits?(height?stature.limitMin:10):(height?stature.min:0),hi=limits?hardMax(key):cap
    const ends=!limits&&(key==='breastShape'?['Teardrop','Round']:key==='legBalance'?['Longer torso','Longer legs']:null)
    return <div key={key+limits}><Range label={label} name={name+(limits?' maximum':'')} value={display(limits?cap:Math.min(cap,dialValue(shape,key)))} min={display(lo)} max={display(hi)} step={step} unit={height||band&&!ratio?'cm':''} change={v=>adjust(key,v<=display(lo)?lo:v>=display(hi)?hi:raw(v),v)}/>{ends&&<div className="curve-ends spread"><span>{ends[0]}</span><span>{ends[1]}</span></div>}</div>
  })
  return <div className="curves">
    <button className="curve-back" aria-label="Back to Body" title="Back to Body" onClick={()=>choose('Body')}><ChevronLeft size={17}/>{title}</button>
    <div className="adult-context">{adult.name} · {adult.age} · Fictional adult {adult.male?'man':'woman'}</div>
    {info&&<div className="tape" aria-label="Estimated bind-pose measurements">{[['Bust',info.bust],['Waist',info.waist],['Hips',info.hips],['Thigh',info.thigh],['WHR',info.waist/info.hips]].map(([label,n])=><div key={label} title={label==='WHR'?'Waist-to-hip ratio':label+' circumference'}><span>{label}</span><output>{label==='WHR'?Number(n).toFixed(2):Math.round(+n)}{label!=='WHR'&&<small>cm</small>}</output></div>)}</div>}
    <div className="curve-tabs" role="group" aria-label="Curve controls">
      {groups.map(k=><button key={k} aria-label={k} aria-pressed={!limits&&part===k} onClick={()=>{showLimits(false);choose(k)}}>{k==='Body silhouette'?'Silhouette':k}</button>)}
      <button aria-pressed={limits} className="limit-toggle" title="Configure slider maximums" onClick={e=>{e.currentTarget.closest('.inspect-scroll')?.scrollTo(0,0);select(part as Group);showLimits(!limits)}}><SlidersHorizontal size={13}/>Limits</button>
    </div>
    <section className="parameters" aria-label={limits?'Slider maximums':group}>
      {limits?<>
        <div className="limit-heading"><div className="spread"><h3>Slider maximums</h3><button className="text-tool" onClick={defaults}><RotateCcw size={13}/>Defaults</button></div><p>Shape sliders go up to {curveMax}. Measurement limits follow the current build.</p></div>
        <Select label="Group" value={group} items={groups} onChange={v=>select(v as Group)}/>
      </>:group==='Body silhouette'&&<>
        <div><h3>Proportion presets</h3>
          <div className="references" role="group" aria-label="Body proportion presets">{order.filter(i=>!adult.male||i<6).map(i=>{
            const {name}=references[i]
            return <button key={name} title={name} aria-pressed={selected===i} onClick={()=>edit({shape:preset(shape,i,shape.curveBlend||100)})}><Outline index={i}/><span>{name}</span></button>
          })}</div>
        </div>
        {selected!==0&&<Range label="Preset blend" value={shape.curveBlend??100} unit="%" change={v=>edit({shape:preset(shape,selected,v)},'curveBlend')}/>}
      </>}
      {!limits&&(group==='Buttocks'||group==='Waist & hips'||group==='Thighs')&&<div className="natural-growth">
        <Range label="Natural Growth" value={shape.naturalGrowth??0} max={100} unit="%" change={naturalGrowth=>edit({shape:{...shape,naturalGrowth}},'naturalGrowth')}/>
        <div className="curve-ends spread"><span>Base</span><span>Fuller</span><span>Exaggerated</span></div>
      </div>}
      {fields}
      {limits&&<button className="btn" onClick={()=>{showLimits(false);choose(group)}}>Done</button>}
    </section>
  </div>
}
