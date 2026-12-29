import {useEffect,useState,type RefObject} from 'react'
import {Box,Hand,Pause,Play,Zap} from 'lucide-react'
import type {Studio} from '../engine/Studio'
import {regions} from '../engine/tissue'
import {joltFailed} from '../engine/jolt'
import type {Edit,Project} from '../model'
import {Accordion,Range,Select,Toggle} from './Controls'

const controls=[['intensity','Physics intensity'],['stiffness','Stiffness'],['elasticity','Elasticity'],['damping','Damping']] as const
const action='flex h-9 items-center justify-center gap-1.5 rounded-md border border-[#393a40] bg-[#25262b] text-xs font-medium hover:bg-[#303137] active:text-(--accent) disabled:opacity-50 aria-pressed:border-(--accent) aria-pressed:bg-[#ff704412] aria-pressed:text-(--accent)'

export function TissuePanel({p,edit,studio}:{p:Project;edit:Edit;studio:RefObject<Studio|null>}){
 const t=p.tissue,enabled=p.physics&&t.enabled,jiggle=!!t.booboink,jolt=!jiggle&&t.jolt!==false
 const [overlay,show]=useState(false)
 const [drag,setDrag]=useState(true)
 const [reading,report]=useState({playing:false,paired:false,dynamic:0,kinematic:0,failed:false,values:regions.map(()=>0)})
 const active=jolt&&enabled&&t.intensity>0,ready=active&&!!reading.dynamic
 const interactive=jiggle&&enabled&&t.intensity>0
 useEffect(()=>{
  const s=studio.current
  s?.setDragJiggle(interactive&&drag)
  return ()=>s?.setDragJiggle(false)
 },[studio,interactive,drag])
 useEffect(()=>{
  const s=studio.current
  s?.showColliders(overlay&&active)
  return ()=>s?.showColliders(false)
 },[studio,overlay,active])
 useEffect(()=>{
  // Read the solver without driving it. A paused frame retains its measurements.
  function sample(){
   const s=studio.current,playing=!!s?.play,tissue=s?.rig?.tissue,engine=tissue?.jolt,paired=!!tissue?.booboink
   const dynamic=engine?.dynamic??0,kinematic=engine?.kinematic??0
   const values=regions.map(region=>Math.round(10*(tissue?.displacement(region)??0))/10)
   report(prev=>prev.playing===playing&&prev.paired===paired&&prev.dynamic===dynamic&&prev.failed===joltFailed&&values.every((v,i)=>v===prev.values[i])?prev:{playing,paired,values,dynamic,kinematic,failed:joltFailed})
  }
  const id=window.setInterval(sample,100)
  return ()=>clearInterval(id)
 },[studio])
 function test(motion:string){
  const s=studio.current
  if(motion!==p.motion)edit({motion,phase:motion==='Jump'?0:.14})
  s?.onPlayback(motion!==p.motion||!s.play)
 }
 return <div className="tissue-panel">
  <Accordion name="Secondary motion">
   <Toggle name="Soft-tissue simulation" value={enabled} onToggle={()=>edit({physics:true,tissue:{...t,enabled:!enabled}})}/>
   {!p.physics&&<p className="text-xs text-(--muted)">Turning this on also resumes cloth and hair physics.</p>}
   <Select label="Solver" value={jiggle?'Booboink':jolt?'Jolt Physics':'Built-in'} items={['Jolt Physics','Booboink','Built-in']} onChange={v=>edit({tissue:{...t,jolt:v==='Jolt Physics',booboink:v==='Booboink'}})}/>
   {interactive&&<div className="-mt-1 grid grid-cols-2 gap-1.5">
    <button className={action} aria-pressed={drag} title="Drag one side or use two fingers to move both independently" onClick={()=>setDrag(!drag)}><Hand size={15}/>Drag test</button>
    <button className={action} title="Test the paired springs without changing the pose" disabled={!reading.paired} onClick={()=>studio.current?.impulse()}><Zap size={15}/>Impulse</button>
    {drag&&<p className="col-span-2 mt-1 text-xs leading-relaxed text-(--muted)">In Orbit mode, drag either side independently: chest from the front, hips from the back.</p>}
   </div>}
   {active&&(reading.failed?<p role="status" className="text-xs text-(--muted)">Jolt could not load. The built-in solver is active.</p>:<div className="-mt-1 grid grid-cols-2 gap-1.5">
    <button className={action} aria-pressed={overlay} title="Show the live Jolt collision shapes" disabled={!ready} onClick={()=>show(!overlay)}><Box size={15}/>Colliders</button>
    <button className={action} title="Apply a short impulse to the simulated masses" disabled={!ready} onClick={()=>studio.current?.impulse()}><Zap size={15}/>Impulse</button>
    {(!ready||overlay)&&<div className="col-span-2 mt-1 flex items-center justify-center gap-3 text-xs text-(--muted)" role="status">{!ready?'Preparing Jolt Physics…':<><span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-(--accent)"/>{reading.dynamic} dynamic</span><span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-[#46dac7]"/>{reading.kinematic} kinematic</span></>}</div>}
   </div>)}
   {controls.map(([key,label])=><Range key={key} label={label} unit="%" value={t[key]} change={value=>edit({tissue:{...t,[key]:value}},'tissue.'+key)}/>)}
  </Accordion>
  <Accordion name="Motion test">
   <div role="group" aria-label="Preview movement" className="grid grid-cols-3 gap-1.5">
    {['Walk','Run','Jump'].map(name=>{
      const active=p.motion===name&&reading.playing,Icon=active?Pause:Play
      return <button key={name} aria-pressed={active} aria-label={(active?'Pause ':'Play ')+name} onClick={()=>test(name)} className={action}><Icon size={12} fill="currentColor"/>{name}</button>
    })}
   </div>
   <div className="rounded-lg border border-(--border) bg-[#17181c] px-3 py-2.5 text-xs" title="Maximum tissue displacement in each region, relative to the skeletal pose">
    <div className="spread mb-2 font-medium text-[#ededf0]">Displacement<span className="text-[11px] text-(--muted)">mm</span></div>
    {regions.map((name,i)=><div key={name} className="grid h-6 grid-cols-[70px_1fr_33px] items-center gap-1.5 text-[11.5px]">
      <span>{name}</span><div className="h-1 overflow-hidden rounded-full bg-[#36373e]" aria-hidden="true"><div className="h-full rounded-full bg-(--accent)" style={{width:Math.min(100,reading.values[i]*2.5)+'%'}}/></div>
      <span className="text-right tabular-nums">{reading.values[i].toFixed(1)}</span>
    </div>)}
   </div>
  </Accordion>
 </div>
}
