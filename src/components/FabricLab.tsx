import {useEffect, useRef, useState, type RefObject} from 'react'
import {Activity, ArrowLeft, Camera, Check, ChevronDown, Download, Film, FlaskConical, Pause, Play, RotateCcw, Square, StepForward, Video, Wind, X} from 'lucide-react'
import {Accordion,Colors,Popup,Range,Select,Toggle,Tool} from './Controls'
import {fabrics, swatches, type Item, type Project, type Edit} from '../model'
import {MotionMenu} from './MotionMenu'
import {isBase,baseFabrics} from '../baseLayers'
import {limits,materialChange,mechanics,qualities,type LabControls,type Mechanics,type Trial} from '../clothMaterial'
import {assetDownload,type Studio} from '../engine/Studio'
import type {Metrics} from '../engine/cloth'
import './fabricLab.css'

type Patch=(v:Partial<Item>,key?:string)=>void
import {gaugeMax} from '../ranges'
type Settings={g:Item;patch:Patch;p:Project;edit:Edit}
const properties=Object.keys(limits) as (keyof Mechanics)[]
function Response({g,patch,lab=false}:{g:Item;patch:Patch;lab?:boolean}){
  const profile=mechanics(g),base=isBase(g.slot)
  return <>
    {properties.map(k=>{const [name,min,max]=limits[k]
      return <Range key={k} label={name} value={profile[k]} min={min} max={max} unit={k==='mass'?'g/m²':'%'} change={n=>patch({cloth:{...g.cloth,[k]:n}},'fabric:'+g.slot+':'+k)}/>
    })}
    {(!base||lab)&&<Range label="Fabric thickness" value={profile.mm} min={base?.3:.1} max={gaugeMax(base)} step={.1} unit="mm" change={thickness=>patch({thickness},'thickness')}/>}
  </>
}
function restore(g:Item,patch:Patch){patch({...materialChange(g,g.fabric),thickness:isBase(g.slot)?Math.max(.3,mechanics({...g,thickness:undefined}).mm):undefined,motion:63})}
export function PhysicsSettings({p,edit,g,patch,start}:Settings&{start:()=>void}){
 return <Accordion name="Fabric physics">
  <Toggle name="Cloth & hair physics" value={p.physics} onToggle={()=>edit({physics:!p.physics})}/>
  <Select label="Quality" value={p.quality??'Auto'} items={qualities} onChange={quality=>edit({quality})}/>
  <button className="btn" onClick={start}><FlaskConical/>Test on mannequin</button>
  <Response g={g} patch={patch}/>
  <button className="text-tool" onClick={()=>restore(g,patch)}><RotateCcw size={14}/>Restore {g.fabric.toLowerCase()} preset</button>
 </Accordion>
}

const examples=[
 {id:'silk',name:'Silk · wind & settling',text:'The mannequin stays still. A short gust lifts the midi dress, then gravity and damping settle the folds.'},
 {id:'cotton',name:'Cotton · sleeves',text:'Watch the cuffs and the creases inside each elbow as the mannequin raises and lowers its arms.'},
 {id:'satin',name:'Satin · walking',text:'Pleats open around the moving legs. The hem lags behind each change of direction.'},
 {id:'denim',name:'Denim · sit & stand',text:'Watch the jeans fold at the hips and knees as the mannequin sits, then relax as it stands.'}
]
function Examples({close}:{close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null),[i,choose]=useState(0),[still,photo]=useState(false)
  const current=examples[i],source='/drapes/'+current.id
  useEffect(()=>{const el=ref.current!;el.showModal();return()=>el.close()},[])
  return <dialog ref={ref} role="dialog" aria-label="Fabric test captures" className="test-film" onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
   <div className="film-wrap"><div className="spread"><h2>Fabric test captures</h2><Tool title="Close captures" onClick={close}><X/></Tool></div>
    <div className="film-tabs">{examples.map(({name},j)=><button key={name} aria-pressed={i===j} onClick={()=>choose(j)}>{name.split(' · ')[0]}</button>)}</div>
    <div className="test-media">{still?<img src={source+'.jpg'} alt={current.name}/>:<video key={source} poster={source+'.jpg'} src={source+'.mp4'} autoPlay muted loop playsInline controls/>}</div>
    <div className="spread"><strong>{current.name}</strong><div className="film-actions"><Tool title={still?'Show video':'Show screenshot'} onClick={()=>photo(!still)}>{still?<Video/>:<Camera/>}</Tool><a className="tool" href={source+(still?'.jpg':'.mp4')} download title={still?'Download screenshot':'Download video'} aria-label="Download capture"><Download size={16}/></a></div></div>
    <p>{current.text}</p><small>Recorded in Forma at fixed time steps. Live frame rates depend on your device.</small>
    <div className="test-results"><span>Results (CSV)</span>
     <a href="/drapes/materials.csv" download title="Compare 18 fabrics on the same pleated skirt"><Download size={13}/>18 fabrics</a>
     <a href="/drapes/garments.csv" download title="Stationary and motion tests for 59 garments"><Download size={13}/>59 garments</a>
    </div>
   </div>
  </dialog>
}
export function FabricPanel({p,edit,g,patch,test,lab,items,close}:Settings&LabControls&{test:Trial;items:Item[];close:()=>void}){
  const [film,show]=useState(false)
  return <aside className="inspector panel fabric-panel">
    <div className="panel-title"><h2><FlaskConical size={17}/>Fabric lab</h2><div className="flex items-center"><button className="text-tool" onClick={()=>lab(null,false)}><ArrowLeft size={14}/>Outfit</button><Tool className="mobile-close" title="Close inspector" onClick={close}><X/></Tool></div></div>
    <div className="inspect-scroll scroll" key={g.id}>
     <div className="lab-selection">
      <label className="test-piece"><img src={'/library/'+(isBase(g.slot)?'base/':'')+g.id+'.webp'} alt=""/><span><small>Test garment</small><select aria-label="Test garment" value={g.slot} onChange={e=>lab({...test,slot:e.target.value},true)}>{items.map(it=><option key={it.slot} value={it.slot}>{it.name}</option>)}</select></span><ChevronDown size={15}/></label>
      <Select label="Fabric" value={g.fabric} items={isBase(g.slot)?baseFabrics:fabrics} onChange={fabric=>patch(materialChange(g,fabric))}/>
      <Select label="Quality" value={p.quality??'Auto'} items={qualities} onChange={quality=>edit({quality})}/>
      <div className="spread lab-links"><button className="text-tool" onClick={()=>{lab(test,false);show(true)}}><Film size={15}/>Test captures</button><button className="text-tool" onClick={()=>restore(g,patch)} title={'Restore '+g.fabric+' physics'}><RotateCcw size={13}/>Reset fabric</button></div>
     </div>
     <Accordion name="Material response"><Response g={g} patch={patch} lab/></Accordion>
     <Accordion name="Drape & fit">
       <Range label="Fabric motion" value={g.motion} change={motion=>patch({motion},'motion')}/>
       <Range label="Ease" value={g.fit} change={fit=>patch({fit},'fit')}/>
       <Range label="Length" value={g.length} change={length=>patch({length},'length')}/>
       <Colors value={g.color} list={swatches} label="Color" change={color=>patch({color},'color')}/>
     </Accordion>
     <Accordion name="About this test" open={false}><div className="lab-notes">
      <p>Use the wardrobe to change the test garment. Fit and material edits stay in your outfit. The mannequin, camera and test motion are temporary.</p>
      <p>On a stationary form, apply a gust to see how fast the cloth settles. Drape is the RMS distance from the skinned fit. Strain measures mean stretch. Blue shows compression and orange shows tension.</p>
      <p>Auto adjusts solver work to your device. High uses the full panel grid. Surface contacts are approximate; fast moves, tight layers and extreme poses can still clip.</p>
      <p>Test captures includes two CSV files. The fabric test applies the same gust to one skirt with 18 material presets. The garment test checks 59 patterns on a stationary form and samples all nine motions. Both use Fast quality. These are simulations, not measurements of real textiles.</p>
      <p>Pose-only 3D exports preserve the current outfit drape. Animated exports use the fitted mesh and skeletal motion, not a cloth cache.</p>
     </div></Accordion>
    </div>
    {film&&<Examples close={()=>show(false)}/>}
  </aside>
}

export function LabTools({test,lab,studio,notify}:LabControls&{test:Trial;studio:RefObject<Studio|null>;notify:(s:string)=>void}){
 const recorder=useRef<MediaRecorder|null>(null),[recording,set]=useState(false)
 useEffect(()=>()=>{if(recorder.current?.state==='recording')recorder.current.stop()},[])
 const snap=async()=>{const s=studio.current;if(!s)return
  try{notify(await s.export('png','Pose only','Forma - '+s.p.outfit[test.slot].name))}catch{notify('Unable to capture this frame.')}
 }
 function record(){
  const s=studio.current;if(!s)return
  if(recorder.current?.state==='recording'){recorder.current.stop();return}
  let stream:MediaStream|undefined
  try{
    const type=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/mp4','video/webm'].find(x=>MediaRecorder.isTypeSupported(x))
    if(!type)throw Error('no video encoder')
    stream=s.canvas.captureStream(30)
    const r=recorder.current=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:4800000})
    const data:Blob[]=[],name='Forma - '+s.p.outfit[test.slot].name+' - '+test.motion
    const stop=()=>{stream?.getTracks().forEach(t=>t.stop());recorder.current=null;set(false)}
    r.ondataavailable=e=>{if(e.data.size)data.push(e.data)}
    r.onstop=()=>{stop();if(data.length){assetDownload(new Blob(data,{type}),name+(type.includes('mp4')?'.mp4':'.webm'));notify('Test recording downloaded')}else notify('No frames recorded.')}
    r.onerror=()=>{stop();notify('Recording interrupted.')}
    r.start(1000);set(true);lab(test,true)
    window.setTimeout(()=>{if(r.state==='recording')r.stop()},60000)
  }catch{stream?.getTracks().forEach(t=>t.stop());notify('Video capture is not supported by this browser.')}
 }
 return <div className="lab-tools float-panel">
   <button className="strain-btn" aria-pressed={test.heat} onClick={()=>lab({...test,heat:!test.heat})}><Activity size={15}/>Strain</button><i className="sep"/>
   <Tool title="Save test screenshot" onClick={()=>void snap()}><Camera/></Tool>
   <Tool title={recording?'Stop & download video':'Record test video'} className={recording?'is-recording':''} onClick={record}>{recording?<Square fill="currentColor"/>:<Video/>}</Tool>
   {test.heat&&<div className="strain-key"><span>Compression</span><i/><span>Tension</span></div>}
 </div>
}

type Transport=LabControls&{test:Trial;studio:RefObject<Studio|null>;playing:boolean;play:(b:boolean)=>void;metrics?:Metrics;panel:string;popup:(k:string)=>void;p:Project;edit:Edit}
export function TestTransport({studio,playing,play,test,lab,metrics:m,panel,popup,p,edit}:Transport){
 const name=(s:string)=>s==='Still'?'Stationary':s
 return <div className="lab-dock float-panel">
  <div className="lab-readings" title={m?`${m.quality} · ${m.nodes.toLocaleString()} particles · ${m.constraints.toLocaleString()} constraints · ${m.ms.toFixed(1)} ms`:'Live cloth measurements'}>
    <span><i className={playing?'running':''}/>{(m?.time??0).toFixed(1)} s</span><span>Drape <b>{(m?.offset??0).toFixed(1)} mm</b></span><span>Speed <b>{(m?.speed??0).toFixed(2)} m/s</b></span><span>Strain <b>{(m?.strain??0).toFixed(1)}%</b></span>
  </div>
  <div className="transport">
   <button title={playing?'Pause simulation':'Play simulation'} aria-label={playing?'Pause simulation':'Play simulation'} className="play" onClick={()=>play(!playing)}>{playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
   <Tool title="Step simulation" onClick={()=>studio.current?.nextDrape()}><StepForward/></Tool>
   <Tool title="Reset drape" onClick={()=>studio.current?.resetDrape()}><RotateCcw/></Tool><i className="sep"/>
   <button className="motion" onClick={()=>popup('motion')} title={'Motion library · '+name(test.motion)} aria-expanded={panel==='motion'}><span>{name(test.motion)}</span><ChevronDown size={13}/></button><i className="sep"/>
   <button className="gust" title="Apply wind gust" onClick={()=>studio.current?.gust()}><Wind size={16}/>Gust</button><i className="sep"/>
   <button className="speed" title="Playback speed" onClick={()=>popup('speed')}>{p.speed}×<ChevronDown size={13}/></button>
   {panel==='motion'&&<MotionMenu lab p={p} edit={edit} current={test.motion} close={()=>popup('')} select={motion=>{if(test.motion===motion)studio.current?.resetDrape();lab({...test,motion},true);popup('')}}/>}
   {panel==='speed'&&<Popup className="up right">{[.25,.5,1,1.5,2].map(speed=><button key={speed} onClick={()=>{edit({speed});popup('')}}>{speed}× {p.speed===speed&&<Check/>}</button>)}</Popup>}
  </div>
 </div>
}
