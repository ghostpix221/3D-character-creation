import { ChevronDown, Check } from 'lucide-react'
import {useState,type ReactNode,type ButtonHTMLAttributes} from 'react'
import {amountMax} from '../ranges'
export function Tool({children,title,active,className,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{title:string;active?:boolean}){return <button type="button" title={title} aria-label={title} aria-pressed={active} className={'tool '+(active?'active ':'')+(className||'')} {...props}>{children}</button>}
export function Popup({children,className=''}:{children:ReactNode;className?:string}){return <div className={'popup '+className}>{children}</div>}
export function Select({label,value,items,onChange}:{label:string;value:string;items:string[];onChange:(v:string)=>void}){return <label className="spread selector"><span>{label}</span><select aria-label={label} value={value} onChange={e=>onChange(e.target.value)}>{items.map(n=><option key={n}>{n}</option>)}</select></label>}
export function Accordion({name,children,open=true,extra}:{name:string;children:ReactNode;open?:boolean;extra?:ReactNode}){const [show,set]=useState(open);return <section className="accordion"><button className="ac-head" aria-expanded={show} onClick={()=>set(!show)}><span>{name}</span>{extra}<ChevronDown className={show?'':'closed'} size={16}/></button>{show&&<div className="parameters">{children}</div>}</section>}
export function Range({label,name=label,value,min=0,max=amountMax,step=1,unit='',change}:{label:string;name?:string;value:number;min?:number;max?:number;step?:number;unit?:string;change:(n:number)=>void}){
 const [typing,set]=useState<string|null>(null)
 const digits=String(step).split('.')[1]?.length??0
 const chars=Math.max(min.toFixed(digits).length,max.toFixed(digits).length)
 const progress=max>min?Math.min(100,Math.max(0,(value-min)*100/(max-min))):0
 const extent=`${name}: ${min}–${max}${unit} · step ${step}${unit}`
 function commit(){if(typing!==null&&typing!==''&&Number.isFinite(+typing)){
   const snapped=min+Math.round((+typing-min)/step)*step
   const n=+Math.max(min,Math.min(max,snapped)).toFixed(digits);if(n!==value)change(n)
 }set(null)}
 return <div className="range" title={extent}><div className="spread"><span>{label}</span><label className="numeric"><input aria-label={name+' value'} type="number" value={typing??Number(value.toFixed(digits))} min={min} max={max} step={step} style={chars>3?{minWidth:`${chars+.35}ch`}:undefined} onFocus={e=>e.currentTarget.select()} onChange={e=>set(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape')set(null)}}/>{unit&&<small>{unit}</small>}</label></div><input aria-label={name} type="range" value={value} min={min} max={max} step={step} aria-valuetext={`${Number(value.toFixed(digits))}${unit} of ${max}${unit}`} style={{background:`linear-gradient(to right,var(--accent) ${progress}%,var(--track) 0)`}} onChange={e=>change(e.target.valueAsNumber)}/></div>}
export function Colors({value,change,list,label}:{value:string;change:(v:string)=>void;list:string[];label:string}){return <div className="colorBlock"><div className="spread"><span>{label}</span><label className="color-input"><span>{value}</span><input type="color" aria-label={label+' custom color'} value={value} onChange={e=>change(e.target.value)}/></label></div><div className="colors">{list.map(c=><button key={c} className={value===c?'active':''} title={c} onClick={()=>change(c)} style={{background:c}}>{value===c&&<Check size={13}/>}</button>)}</div></div>}
export function Toggle({name,value,onToggle}:{name:string;value:boolean;onToggle:()=>void}){return <button className="spread toggle" onClick={onToggle} role="switch" aria-checked={value}>{name}<i className={value?'on':''}/></button>}
