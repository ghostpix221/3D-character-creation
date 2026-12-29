import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Download, FilePlus2, FolderOpen, FolderUp, HardDriveDownload, LoaderCircle, Pencil, Redo2, Save, Shirt, Undo2, UserRound, Wind, X, Trash2, Keyboard, Camera, Box, CloudCheck, Triangle, Bone, Mouse, MousePointer2, RotateCcw, Maximize } from 'lucide-react'
import { del, entries, set } from 'idb-keyval'
import { defaultProject, type Project, type Workspace, type Edit, type Look, characters, makeLook, parseProject } from './model'
import { assetDownload, type Studio, type SceneInfo } from './engine/Studio'
import { curveGroups } from './engine/curves'
import { worn } from './baseLayers'
import {isCloth,softSlots,type Trial} from './clothMaterial'
import { Library } from './components/Library'
import { Inspector } from './components/Inspector'
import { Viewport } from './components/Viewport'
import { Popup, Tool } from './components/Controls'
import { useOutside } from './hooks'

const studios = { Character: UserRound, Clothing: Shirt, Hair: Wind }
type Dialog = '' | 'Open' | 'Save' | 'Export' | 'New' | 'Shortcuts' | 'Preset' | 'Reset'
const draftKey = 'forma:v1:draft'
const copy = <T,>(v:T):T => structuredClone(v)
function initial(): Project {
  try { return parseProject(JSON.parse(localStorage.getItem(draftKey) || 'null')) } catch { return copy(defaultProject) }
}
export default function App() {
  const [p, setState] = useState(initial)
  const project = useRef(p), undo = useRef<Project[]>([]), redo = useRef<Project[]>([]), gesture = useRef('')
  const [mode, changeMode] = useState<Workspace>('Character'), [part, setPart] = useState(p.male?'Body':'Body silhouette')
  const [mobile, setMobile] = useState(''), [full, setFull] = useState(false)
  const [selected,setSelected] = useState('top')
  const [trial,setTrial] = useState<Trial|null>(null)
  const [menu,setMenu] = useState(false), [dialog,setDialog] = useState<Dialog>(''), [title,setTitle] = useState('')
  const [busy,setBusy] = useState(''), [message,setMessage] = useState(''), [stored,setStored] = useState(true)
  const [saved,setSaved] = useState<[string,Project][]>([])
  const [looks, setLooks] = useState<Look[]>(() => JSON.parse(localStorage.getItem('forma:looks')||'[]'))
  const [format,setFormat] = useState<'glb'|'gltf'|'png'>('glb'), [clips,setClips] = useState('All motions')
  const [stats,setStats] = useState<SceneInfo>({triangles:0,bones:0})
  const [historyState,setHistoryState]=useState({back:false,forward:false})
  const studio = useRef<Studio|null>(null), file = useRef<HTMLInputElement>(null), toastId = useRef(0)
  const connect=useCallback((s:Studio|null)=>{studio.current=s},[])
  const menuRef = useOutside(() => setMenu(false))
  const notify = useCallback((s:string)=>{ window.clearTimeout(toastId.current); setMessage(s);toastId.current=window.setTimeout(()=>setMessage(''),4100) },[])
  const snapshot = useCallback(()=>({...project.current, camera:studio.current?.savedView?.camera??studio.current?.getCamera()??project.current.camera, phase:studio.current?.savedView?.phase??studio.current?.phase??project.current.phase}),[])
  const test=mode==='Clothing'&&trial&&isCloth(p.outfit[trial.slot])?trial:null
  const lab=useCallback((next:Trial|null,run?:boolean)=>{
    if(next)setSelected(next.slot)
    setTrial(next)
    if(run!==undefined)studio.current?.onPlayback(run)
  },[])
  function selectPiece(slot:string){
    setSelected(slot)
    if(test)lab(softSlots.includes(slot)?{...test,slot}:null,softSlots.includes(slot))
  }
  const retain = useCallback(()=>{ try { localStorage.setItem(draftKey,JSON.stringify(snapshot())); setStored(true) } catch { setStored(false) } },[snapshot])
  const install = useCallback((n:Project)=>{ project.current=n; setState(n);setHistoryState({back:!!undo.current.length,forward:!!redo.current.length}); setStored(false) },[])
  const edit:Edit = useCallback((patch,key='')=>{
    const prev=project.current, next={...prev,...patch}
    if (!key||key!==gesture.current) { undo.current.push(prev); if(undo.current.length>80)undo.current.shift() }
    gesture.current=key;redo.current.length=0;install(next)
  },[install])
  const history=useCallback((forward=false)=>{
    const to=forward?redo.current:undo.current, from=forward?undo.current:redo.current, next=to.pop()
    if(next){ from.push(project.current);gesture.current='';install(next) }
  },[install])
  function closeLab(){const s=studio.current;if(!trial)return;lab(null,false);if(s)s.session(p,false,s.tool,s.skeleton)}
  function load(n:Project){closeLab();undo.current=[];redo.current=[];gesture.current='';install(copy({...n,tissue:n.tissue??defaultProject.tissue})); studio.current?.setCamera(n.camera);studio.current?.scrub(n.phase); setPart(n.male?'Body':'Body silhouette');changeMode('Character');setSelected('top');setDialog(''); setMobile('') }
  function switchMode(m:Workspace){closeLab();changeMode(m); setPart(m==='Character'&&!p.male?'Body silhouette':'Body'); setMobile(''); if(m==='Clothing'){const shown=worn(p);setSelected((shown.baseSuit||shown.baseTop||shown.baseBottom||Object.values(shown)[0])?.slot||'top')}studio.current?.focus(m==='Hair'?'Hair Front':'Full') }
  function inspect(s:string){setPart(s);studio.current?.focus(s==='Face'||s==='Eyes'?'Head':s==='Skin'?'Bust':s)}
  const open=useCallback((d:Dialog)=>{ if(studio.current?.savedView&&['New','Export','Reset'].includes(d))lab(null,false);setTitle(d==='Preset'?'My preset':project.current.name);setDialog(d);setMenu(false); if(d==='Open')void entries<string,Project>().then(rows=>setSaved(rows.filter(([k])=>String(k).startsWith('project:')))).catch(()=>notify('Browser storage is unavailable. Open a project file instead.')) },[notify,lab])
  const save=useCallback(async (name:string)=>{
    const n={...snapshot(),name:name.trim()||'Untitled project'}
    try{ await set('project:'+n.name,n);install(n);setDialog(''); notify('“'+n.name+'” saved on this device') }catch{ notify('Could not save here. Download a project file from the project menu.') }
  },[snapshot,notify,install])
  function addLook(){ const preview=studio.current?.picture(300);const next=[{name:title.trim()||'My preset',id:Date.now(),data:copy(p),preview},...looks]; try{ localStorage.setItem('forma:looks',JSON.stringify(next));setLooks(next);setDialog('');notify('Preset added to your library') }catch{ notify('Preset storage full. Remove a custom preset first.') } }
  function removeLook(id:number){ const next=looks.filter(x=>x.id!==id);localStorage.setItem('forma:looks',JSON.stringify(next));setLooks(next) }
  async function download(){
    const s=studio.current;if(!s||!stats.triangles)return
    setBusy(format==='png'?'Rendering image…':'Building and checking the 3D file…')
    try{const result=await s.export(format,clips,p.name);setDialog('');notify(result)}catch(e){console.error(e);notify('Export failed: '+(e as Error).message)}finally{setBusy('')}
  }
  async function importFile(f?:File){ if(!f)return;try{const n=parseProject(JSON.parse(await f.text()));load(n);notify(n.name+' opened')}catch{notify('Choose a valid Forma .json project file.')};if(file.current)file.current.value='' }
  useEffect(()=>{const id=setTimeout(retain,500);return()=>clearTimeout(id)},[p,retain])
  useEffect(()=>{
    function done(){gesture.current='';studio.current?.finishCurveGesture()}
    function keys(e:KeyboardEvent){
      if(document.querySelector('dialog[open]'))return
      if(e.key==='Escape'){if(busy)return;setMenu(false);if(dialog)setDialog('');else if(mobile)setMobile('');else if(full)setFull(false);else if(test)lab(null,false);return}
      if(dialog||['INPUT','SELECT','TEXTAREA'].includes((e.target as HTMLElement)?.tagName))return
      if(e.ctrlKey||e.metaKey){ const k=e.key.toLowerCase(); if(['s','z','y','o','e'].includes(k))e.preventDefault(); if(k==='z'||k==='y')history(e.shiftKey||k==='y');if(k==='s')void save(project.current.name);if(k==='o')open('Open');if(k==='e')open('Export');return }
      if(e.key==='?')open('Shortcuts'); if(e.key==='f')studio.current?.focus(test?'Garment':'Full'); if(e.key==='/' ){e.preventDefault();document.getElementById('asset-search')?.focus()}
      if(e.key==='1'||e.key==='2'||e.key==='3')studio.current?.orient(({1:'Front',2:'Right',3:'Rear'} as Record<string,string>)[e.key]);
    }
    window.addEventListener('pointerup',done);window.addEventListener('pointercancel',done);window.addEventListener('keyup',done);window.addEventListener('pagehide',retain);window.addEventListener('keydown',keys)
    return()=>{window.removeEventListener('pointerup',done);window.removeEventListener('pointercancel',done);window.removeEventListener('keyup',done);window.removeEventListener('pagehide',retain);window.removeEventListener('keydown',keys)}
  },[history,dialog,mobile,busy,save,retain,open,lab,test,full])
  const toggleFull=()=>setFull(v=>!v)
  const props={p, edit, mode, selected, setSelected:selectPiece,notify}
  const sample=mode==='Clothing'?Object.values(worn(p)).filter(v=>isCloth(v)).sort((a,b)=>Number(b.slot===selected)-Number(a.slot===selected))[0]:undefined
  return <main className={'studio '+(full?'expanded ':'')+(mobile?'mobile-'+mobile:'')} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void importFile(e.dataTransfer.files[0])}}>
    <header className="topbar flex items-center justify-between">
      <div className="flex items-center min-w-0 h-full">
        <div className="brand flex items-center"><img src="/favicon.svg" alt=""/>Forma</div>
        <div className="project-menu relative" ref={menuRef}>
          <button className="project-title flex items-center" onClick={()=>setMenu(!menu)} title="Project menu"><span className="truncate">{p.name}</span><ChevronDown size={15}/></button>
          {menu&&<Popup><button onClick={()=>open('New')}><FilePlus2/>New project</button><button onClick={()=>open('Open')}><FolderOpen/>Open project<kbd>⌘ O</kbd></button><button onClick={()=>open('Save')}><Pencil/>Rename / save as</button><hr/><button onClick={()=>{setMenu(false);file.current?.click()}}><FolderUp/>Import project file</button><button onClick={()=>{setMenu(false);assetDownload(new Blob([JSON.stringify(snapshot())],{type:'application/json'}),p.name+'.forma.json')}}><HardDriveDownload/>Download project</button><hr/><button onClick={()=>open('Reset')}><RotateCcw/>Reset character</button><button onClick={()=>open('Shortcuts')}><Keyboard/>Keyboard shortcuts</button></Popup>}
        </div>
      </div>
      <nav className="workspaces flex items-center h-full" aria-label="Workspace">{(Object.keys(studios) as Workspace[]).map(m=>{const Icon=studios[m];return <button className={mode===m?'active':''} key={m} onClick={()=>switchMode(m)}><Icon size={18}/>{m}</button>})}</nav>
      <div className="top-actions flex items-center">
        <Tool title="Undo (Ctrl Z)" disabled={!historyState.back} onClick={()=>history()}><Undo2/></Tool><Tool title="Redo (Ctrl Shift Z)" disabled={!historyState.forward} onClick={()=>history(true)}><Redo2/></Tool><i className="sep"/>
        <button className="btn save" onClick={()=>open('Save')} title="Save project"><Save/><span>Save</span></button>
        <button className="btn primary" onClick={()=>open('Export')} title="Export"><Download/><span>Export</span></button>
      </div>
    </header>
    <div className="workspace-area">
      {mobile&&<button aria-label="Close panel" className="mobile-shade" onClick={()=>setMobile('')}/>}
      <Library key={mode} {...props} womenOnly={!p.male&&part in curveGroups} looks={looks} addLook={()=>open('Preset')} removeLook={removeLook} close={()=>setMobile('')} refocus={()=>studio.current?.focus(test?'Garment':mode==='Hair'?'Head':'Full')}/>
      <Viewport studio={studio} connect={connect} p={p} edit={edit} onStats={setStats} saveView={retain} toggleFull={toggleFull} full={full} hair={mode==='Hair'} lab={lab} test={test} sample={sample?.slot} notify={notify}/>
      <Inspector key={'inspector-'+mode} {...props} studio={studio} part={part} setPart={inspect} info={stats.curves} close={()=>setMobile('')} lab={lab} test={test}/>
    </div>
    <footer className="status flex items-center justify-between"><div className="status-left flex items-center"><span className="dot"/>{stored?'Saved locally':'Saving…'}<i className="sep"/><Triangle/>{stats.triangles.toLocaleString('en-US')} tris <Bone/>{stats.bones} bones</div>
      <div className="hints flex items-center"><span><Mouse/>Orbit</span><span><kbd>Shift</kbd> + <Mouse/>Pan</span><span><MousePointer2/>Scroll to zoom</span></div>
      <button onClick={()=>open('Shortcuts')}><Keyboard/>Shortcuts</button>
    </footer>
    <div className="mobile-tabs"><button onClick={()=>setMobile('library')}>{mode==='Character'?'Presets':mode==='Hair'?'Hairstyles':'Wardrobe'}</button><button onClick={toggleFull}><Maximize size={16}/></button><button onClick={()=>setMobile('inspector')}>Customize</button></div>
    <input type="file" hidden accept=".json,.forma" ref={file} onChange={e=>void importFile(e.target.files?.[0])}/>
    {dialog&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setDialog('')}}><section role="dialog" aria-modal="true" className="dialog">
      <div className="dialog-title"><h2>{dialog==='Shortcuts'?'Keyboard shortcuts':dialog==='Preset'?'Save as preset':dialog==='Reset'?'Reset character':dialog==='Export'?'Export character':dialog+' project'}</h2><Tool title="Close" disabled={!!busy} onClick={()=>setDialog('')}><X/></Tool></div>
      {dialog==='Export'?<><div className="format-grid">{(['glb','gltf','png'] as const).map(f=><button disabled={!!busy} className={format===f?'selected':''} key={f} onClick={()=>setFormat(f)}>{f==='png'?<Camera/>:<Box/>}{f.toUpperCase()}</button>)}</div><p>{format==='png'?'Save a transparent image of the current view.':(format==='glb'?'Binary glTF':'glTF with embedded buffers')+' · Includes the rig, fitted wardrobe, hair, materials and facial blend shapes.'}</p>{format!=='png'&&<label className="spread">Animation<select value={clips} disabled={!!busy} onChange={e=>setClips(e.target.value)}><option>All motions</option><option>Current motion</option><option>Pose only</option></select></label>}<button className="btn primary large" onClick={()=>void download()} disabled={!!busy||!stats.triangles}>{busy?<LoaderCircle className="spin"/>:<Download/>}{busy||'Export '+format.toUpperCase()}</button></>:dialog==='Save'||dialog==='Preset'?<form onSubmit={e=>{e.preventDefault();if(dialog==='Save')void save(title);else addLook()}}><label>{dialog==='Save'?'Project':'Preset'} name<input autoFocus maxLength={50} value={title} onFocus={e=>e.target.select()} onChange={e=>setTitle(e.target.value)}/></label><p>{dialog==='Save'?'Stored in this browser. Saving the same name replaces its previous version.':'Store the current character, wardrobe and hair together in your preset library.'}</p><button className="btn primary large"><Save/>Save {dialog==='Preset'?'preset':'project'}</button></form>:dialog==='Open'?<><div className="saved-list">{saved.length?saved.map(([key,val])=><div className="spread" key={key}><button className="grow truncate text-left" onClick={()=>load(val)}>{val.name}</button><Tool title="Delete saved project" onClick={()=>{void del(key);setSaved(saved.filter(r=>r[0]!==key))}}><Trash2/></Tool></div>):<p>No named projects saved on this device yet.</p>}</div><button className="btn large" onClick={()=>file.current?.click()}><FolderOpen/>Open project file</button></>:dialog==='Shortcuts'?<div className="shortcuts">{[['Orbit','Drag'],['Pan','Shift + drag'],['Zoom','Wheel / pinch'],['Fit character','F'],['Front / side / rear','1 / 2 / 3'],['Play or pause','Space'],['Search assets','/'],['Undo / redo','Ctrl Z / Ctrl Y'],['Save / open','Ctrl S / Ctrl O'],['Export','Ctrl E'],['Exit full view','Esc']].map(([k,v])=><div className="spread" key={k}>{k}<kbd>{v}</kbd></div>)}</div>:<><p>{dialog==='New'?'Start with a fresh project? Your current draft will be replaced. Named saves are kept.':'Restore the original body, face, clothing and hair? You can undo this change.'}</p><button className="btn primary large" onClick={()=>{if(dialog==='New')load(defaultProject);else { edit({...makeLook(characters[0]),pose:copy(defaultProject.pose)});setDialog('');studio.current?.focus('Full') }}}><Check/>{dialog==='New'?'New project':'Reset character'}</button></>}
    </section></div>}
    {message&&<div className="toast"><CloudCheck size={17}/>{message}</div>}
  </main>
}
