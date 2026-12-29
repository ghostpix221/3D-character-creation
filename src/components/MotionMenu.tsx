import {useEffect,useRef,useState,type RefObject} from 'react'
import {Check,ChevronDown,Clapperboard,FlipHorizontal2,Repeat2,Search,X} from 'lucide-react'
import {motions,type Edit,type Project} from '../model'
import type {Studio} from '../engine/Studio'
import {clipFor,library} from '../engine/motionLibrary'
import {Popup,Toggle} from './Controls'
import './motionMenu.css'

const categories=[...new Set(library.map(m=>m.category))]
const label=(name:string)=>name==='Still'?'Stationary':name
const code=(id:number)=>String(id).padStart(3,'0')
const direction=(key:string,fast:boolean)=>({x:(key==='d'?1:key==='a'?-1:0)*(fast?166:85),z:key==='s'?-72:key==='w'?fast?275:124:0})

// Movement keys are momentary. A change of speed or direction issues one new
// trajectory query, rather than continually restarting the best matching step.
export function useSteering(studio:RefObject<Studio|null>,enabled:boolean,edit:Edit,play:(b:boolean)=>void,close:(s:string)=>void){
 useEffect(()=>{
  if(!enabled)return
  const keys=new Set<string>()
  function drive(fast:boolean){
   const s=studio.current;if(!s?.rig)return
   const key=[...keys].at(-1)
   const next=key?s.matcher.pick(direction(key,fast)):{motion:'Idle',phase:.14,mirrored:false}
   if(next.motion!==s.p.motion||next.mirrored!==!!s.p.mirrored)edit(next,'steer')
   close('');play(true)
  }
  function down(e:KeyboardEvent){
   if(e.repeat||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open],[role=dialog]')||/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName))return
   const k=e.key.toLowerCase()
   if(k==='shift'&&keys.size)drive(true)
   if(!['a','s','d','w'].includes(k))return
   e.preventDefault();keys.add(k);drive(e.shiftKey)
  }
  function up(e:KeyboardEvent){if(keys.delete(e.key.toLowerCase())||e.key==='Shift'&&keys.size)drive(e.shiftKey)}
  function stop(){if(keys.size){keys.clear();drive(false)}}
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',stop)
  return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',stop)}
 },[studio,enabled,edit,play,close])
}

type MenuProps={p:Project;edit:Edit;current:string;select:(motion:string)=>void;lab?:boolean;close:()=>void}
export function MotionMenu({p,edit,current,select,lab,close}:MenuProps){
 const [query,search]=useState(''),[category,filter]=useState('')
 const list=useRef<HTMLDivElement>(null),matching=p.matching!==false
 const text=query.trim().toLowerCase()
 const items=library.filter(m=>(!category||m.category===category)&&`${code(m.id)} ${m.name} ${m.category}`.toLowerCase().includes(text))
 const quick=(lab?['Still',...motions]:motions).filter(name=>!category&&label(name).toLowerCase().includes(text))
 useEffect(()=>{
  const el=list.current;if(!el)return
  const active=el.querySelector<HTMLElement>('.take[aria-pressed=true]')
  el.scrollTop=active&&!query&&!category?active.offsetTop-el.clientHeight*.38:0
 },[category,query])
 return <Popup className="up motion-menu">
  <div className="motion-heading spread"><strong><Clapperboard size={15}/>{lab?'Mannequin motions':'Motion library'}</strong><a href="/data/motions-license.txt" title="Animation credits and MIT license" target="_blank" rel="noreferrer">JAKL Studios · MIT</a></div>
  <div className="motion-fields" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close()}if(e.key==='Enter'&&text&&items.length+quick.length===1)select(items[0]?.name??quick[0])}}>
   <label><Search size={14}/><input aria-label="Search motions" value={query} placeholder="Search motions" onChange={e=>search(e.target.value)}/>{query&&<button onClick={()=>search('')} aria-label="Clear motion search"><X size={13}/></button>}</label>
   <label><select aria-label="Motion category" value={category} onChange={e=>filter(e.target.value)}><option value="">All · {library.length}</option>{categories.map(c=><option key={c}>{c}</option>)}</select><ChevronDown size={13}/></label>
  </div>
  <div className="motion-list scroll" ref={list}>
   {quick.length>0&&<div className="quick-motions">{quick.map(n=><button key={n} aria-pressed={n===current} onClick={()=>select(n)}>{label(n)}</button>)}</div>}
   {categories.map(c=>{const group=items.filter(m=>m.category===c);return group.length>0&&<section key={c}>
    <h3>{c}<span>{group.length}</span></h3>
    {group.map(m=><button key={m.name} className="take" aria-pressed={m.name===current} aria-label={m.name} title={`${m.name} · ${m.frames} frames · 30 fps · ${m.loop?'Loop':'One shot'}`} onClick={()=>select(m.name)}>
     <span className="number">{m.name===current?<Check size={14}/>:code(m.id)}</span><span className="take-name">{m.name}</span>
     {m.loop&&<Repeat2 size={13} aria-label="Loop"/>}<span className="seconds">{m.duration.toFixed(1)}s</span>
    </button>)}
   </section>})}
   {!items.length&&!quick.length&&<div className="motion-empty">No matching motions<button onClick={()=>{search('');filter('')}}>Clear filters</button></div>}
  </div>
  <div className="motion-settings">
   <div className="spread"><Toggle name="Motion matching" value={matching} onToggle={()=>edit({matching:!matching})}/>
    {!lab&&<Toggle name="Physics" value={p.physics} onToggle={()=>edit({physics:!p.physics})}/>}
   </div>
   {!lab&&<div className="motion-hint spread">
    <span>{matching?<>Hold <kbd>WASD</kbd> to move · <kbd>Shift</kbd> to run</>:'Clips start at frame one'}</span>
    {clipFor.has(current)&&<button title="Mirror motion" aria-label="Mirror motion" aria-pressed={!!p.mirrored} onClick={()=>edit({mirrored:!p.mirrored})}><FlipHorizontal2 size={15}/></button>}
   </div>}
  </div>
 </Popup>
}
