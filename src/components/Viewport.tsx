import {useEffect,useRef,useState,type RefObject} from 'react'
import {Box,ChevronDown,Orbit,Scan,ZoomIn,Hand,Grid2X2,Sun,Maximize,Minimize,Play,Pause,Bone,Check,LoaderCircle,Clapperboard} from 'lucide-react'
import {Studio,type SceneInfo} from '../engine/Studio'
import {lights,type Project,type Edit, type CameraState} from '../model'
import {Tool,Popup,Range} from './Controls'
import {MotionMenu,useSteering} from './MotionMenu'
import {useOutside} from '../hooks'
import {FlaskConical,Wind} from 'lucide-react'
import type {Metrics} from '../engine/cloth'
import {isCloth,type LabControls} from '../clothMaterial'
import {LabTools,TestTransport} from './FabricLab'
function Gizmo({cam,select}:{cam:CameraState;select:(s:string)=>void}){
 const {yaw:y,pitch:p}=cam,cos=Math.cos,sin=Math.sin,axes=[['X',cos(y),sin(y)*sin(p),sin(y),'#ed6867','Right','Left'],['Y',0,-cos(p),sin(p),'#8bc973','Top','Front'],['Z',-sin(y),cos(y)*sin(p),cos(y),'#558ff5','Front','Rear']] as const
 return <svg viewBox="0 0 92 92" className="gizmo" aria-label="Orientation"><circle cx="46" cy="46" r="4" fill="#d8d9dc"/>{axes.map(([label,x,v,,color])=><g key={label}><line x1={46-x*28} y1={46-v*28} x2={46+x*28} y2={46+v*28} strokeWidth="1.65" stroke={color}/></g>)}{[-1,1].flatMap(k=>axes.map(([label,x,v,z,color,f,b])=>({k,label,x:46+x*k*28,v:46+v*k*28,z:z*k,color,f,b}))).sort((a,b)=>a.z-b.z).map(({k,label,x,v,color,f,b})=><g onClick={()=>select(k===1?f:b)} key={label+k} className="axis"><circle cx={x} cy={v} r={k===1?9:4.9} stroke={color} strokeWidth={1.4} fill={k===1?color:'#75767b'}/>{k===1&&<text x={x} y={v+.4} fill="#161821" textAnchor="middle" dominantBaseline="central" fontWeight="700" fontSize="10">{label}</text>}</g>)}</svg>
}
export function Viewport({studio,connect,p,edit,onStats,saveView,full,toggleFull,hair,test,lab,sample,notify}:LabControls&{studio:RefObject<Studio|null>;connect:(s:Studio|null)=>void;p:Project;edit:Edit;onStats:(v:SceneInfo)=>void;saveView:()=>void;toggleFull:()=>void;full:boolean;hair:boolean;sample?:string;notify:(message:string)=>void}){
 const [metrics,report]=useState<Metrics>()
 const canvas=useRef<HTMLCanvasElement>(null),initial=useRef(p),[cam,showCam]=useState(p.camera),[panel,setPanel]=useState(''),[tool,choose]=useState('Orbit'),[xray,setXray]=useState(false),[loading,load]=useState(true),[err,fail]=useState(''),[playing,play]=useState(false),[phase,setPhase]=useState(p.phase)
 const ref=useOutside(()=>setPanel('')),popup=(n:string)=>setPanel(panel===n?'':n)
 useSteering(studio,!test&&p.matching!==false,edit,play,setPanel)
 useEffect(()=>{
  const el=canvas.current!;let s:Studio;try{s=new Studio(el,initial.current)}catch(e){queueMicrotask(()=>fail(String(e)));return}connect(s);s.onCamera=showCam;s.onReady=v=>{onStats(v);load(false)};s.onPhase=setPhase;s.onError=fail;s.onPause=()=>play(false)
  s.onPlayback=play;s.onFabric=report
  const pointers=new Map<number,{x:number;y:number;pull?:(dx:number,dy:number)=>void}>();let moved=false,wheelID=0
  function down(e:PointerEvent){
   const pull=e.button===0&&!e.shiftKey?s.grip(e.clientX,e.clientY):undefined
   el.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pull});moved=false;setPanel('');el.classList.add('dragging')
  }
  function move(e:PointerEvent){const a=pointers.get(e.pointerId);if(!a)return;const dx=e.clientX-a.x,dy=e.clientY-a.y
   if(a.pull){a.pull(dx,dy);a.x=e.clientX;a.y=e.clientY;return}
   if(pointers.size===2){const b=Array.from(pointers.values()).find(v=>v!==a)!;if(b.pull)return;const d=Math.hypot(a.x-b.x,a.y-b.y)-Math.hypot(e.clientX-b.x,e.clientY-b.y);s.move(0,d,'Zoom');s.move(dx*.5,dy*.5,'Pan')}
   else s.move(dx,dy,e.shiftKey||e.buttons===2||e.buttons===4?'Pan':s.tool);a.x=e.clientX;a.y=e.clientY;moved=true}
  function up(e:PointerEvent){pointers.delete(e.pointerId);el.classList.remove('dragging');if(moved)saveView()}
  function wheel(e:WheelEvent){e.preventDefault();s.move(0,e.deltaY*.29,'Zoom');clearTimeout(wheelID);wheelID=window.setTimeout(saveView,300)}
  function keyboard(e:KeyboardEvent){if(e.code==='Space'&&!document.querySelector('[role=dialog]')&&!['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement).tagName)){e.preventDefault();play(k=>!k)}}
  el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);el.addEventListener('wheel',wheel,{passive:false});window.addEventListener('keydown',keyboard)
  return()=>{clearTimeout(wheelID);s.dispose();connect(null);el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',up);el.removeEventListener('wheel',wheel);window.removeEventListener('keydown',keyboard)}
 },[connect,onStats,saveView])
 useEffect(()=>{studio.current?.session(p,playing,tool,xray,test)},[studio,p,playing,tool,xray,test])
 const view=(name:string)=>{studio.current?.orient(name);setPanel('');saveView()};const focus=(name:string)=>{studio.current?.focus(name);setPanel('');saveView()}
 const viewName=Math.abs(cam.pitch)>1.5?'Top':Math.abs(cam.pitch)>.001?'Perspective':Math.abs(cam.yaw)<.001?'Front':cam.yaw===Math.PI?'Rear':cam.yaw===Math.PI/2?'Right':cam.yaw===-Math.PI/2?'Left':'Perspective'
 return <div className={'viewport '+p.light.split(' ')[0]}>
  <canvas className={'render '+tool} ref={canvas} aria-label="3D character viewport" onDoubleClick={()=>focus(test?'Garment':cam.zoom>1.5?'Full':'Head')} onContextMenu={e=>e.preventDefault()}/>
  {(loading||err)&&<div className="loading">{err?<><strong>3D view unavailable</strong><span>{err}</span><button className="btn" onClick={()=>location.reload()}>Reload</button></>:<><LoaderCircle className="spin"/>Preparing character</>}</div>}
  <div className="viewport-ui" ref={ref}>
   <div className="camera-view"><button className="float-btn" onClick={()=>popup('views')}><Box size={15}/>{viewName}<ChevronDown size={14}/></button>{panel==='views'&&<Popup>{['Perspective','Front','Right','Left','Rear','Top'].map(n=><button key={n} onClick={()=>view(n)}>{n}{viewName===n&&<Check/>}</button>)}<hr/>{(test?['Garment','Full']:sample&&p.outfit.shoes?['Head','Bust','Footwear','Full']:['Head','Bust','Full']).map(n=><button key={n} onClick={()=>focus(n)}>{n} view</button>)}</Popup>}</div>
   <Gizmo cam={cam} select={view}/>
   {test?<LabTools studio={studio} lab={lab} test={test} notify={notify}/>:sample&&<button className="lab-entry" onClick={()=>lab({slot:sample,heat:false,motion:'Still'},true)}><FlaskConical size={14}/>Fabric lab</button>}
   {hair&&<div role="group" aria-label="Hair inspection" className="hair-angles float-panel">{['Front','Side','Rear','Close-up'].map((label,i)=>{
     const active=i===3?cam.pitch===.371:cam.pitch===0&&cam.yaw===i*Math.PI*.5
     return <button key={label} title={label+' hair view'} aria-pressed={active} onClick={()=>focus('Hair '+label)}>{label}</button>
   })}</div>}
   <div className="toolbelt float-panel">{[Orbit,Hand,ZoomIn].map((Icon,i)=>{const n=['Orbit','Pan','Zoom'][i];return <Tool key={n} title={n} active={tool===n} onClick={()=>choose(n)}><Icon/></Tool>})}<Tool title={test?'Frame garment (F)':'Frame character (F)'} onClick={()=>focus(test?'Garment':'Full')}><Scan/></Tool><hr/>
    <Tool title="Lighting" active={panel==='light'} onClick={()=>popup('light')}><Sun/></Tool><Tool title="Show floor grid" active={p.grid} onClick={()=>edit({grid:!p.grid})}><Grid2X2/></Tool><Tool title="Show skeleton" active={xray} onClick={()=>setXray(!xray)}><Bone/></Tool>
    {panel==='light'&&<Popup className="lights"><h3>Lighting</h3>{lights.map(n=><button key={n} className={p.light===n?'active':''} onClick={()=>edit({light:n})}>{n}{p.light===n&&<Check/>}</button>)}<hr/><Range label="Exposure" unit="%" value={p.intensity} min={20} max={350} change={intensity=>edit({intensity},'intensity')}/></Popup>}
   </div>
   {test?<TestTransport studio={studio} lab={lab} test={test} playing={playing} play={play} p={p} edit={edit} panel={panel} popup={popup} metrics={metrics}/>:<div className="transport float-panel"><button title={playing?'Pause':'Play animation'} aria-label={playing?'Pause':'Play animation'} className="play" onClick={()=>play(!playing)}>{playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
    <button className="motion" onClick={()=>popup('motion')} title={'Motion library · '+p.motion+(p.mirrored?' (mirrored)':'')} aria-expanded={panel==='motion'}><Clapperboard size={15}/><span>{p.motion}</span><ChevronDown size={14}/></button><i className="sep"/>
    <input aria-label="Animation timeline" type="range" min="0" max="1000" value={Math.round(phase*1000)} onChange={e=>{play(false);const phase=e.target.valueAsNumber/1000;studio.current?.scrub(phase);edit({phase},'phase')}} style={{background:`linear-gradient(to right,var(--accent) ${phase*100}%,#616266 0)`}}/>
    {!hair&&Object.values(p.outfit).some(isCloth)&&<button className="gust" aria-label="Apply wind gust" title={p.physics?'Apply wind gust to outfit':'Enable physics to apply wind'} disabled={!p.physics} onClick={()=>{setPanel('');studio.current?.gust()}}><Wind size={16}/><span>Gust</span></button>}
    <button className="speed" title="Playback speed" onClick={()=>popup('speed')}>{p.speed}×<ChevronDown size={13}/></button>
    {panel==='motion'&&<MotionMenu p={p} edit={edit} current={p.motion} close={()=>setPanel('')} select={motion=>{edit(studio.current!.selectMotion(motion));setPanel('');play(true)}}/>}
    {panel==='speed'&&<Popup className="up right">{[.25,.5,1,1.5,2].map(speed=><button key={speed} onClick={()=>{edit({speed});setPanel('')}}>{speed}× {p.speed===speed&&<Check/>}</button>)}</Popup>}
   </div>}
   <Tool title={full?'Exit full view':'Full view'} className="full-tool" onClick={toggleFull}>{full?<Minimize/>:<Maximize/>}</Tool>
  </div>
 </div>
}
