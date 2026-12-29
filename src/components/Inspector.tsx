import {useState,type RefObject} from 'react'
import { PersonStanding, ScanFace, Droplets, Eye, RotateCcw, X, Trash2, Wind, Palette, Waves, Spline,FlaskConical,Activity } from 'lucide-react'
import type {Studio} from '../engine/Studio'
import {TissuePanel} from './TissuePanel'
import {FabricPanel,PhysicsSettings} from './FabricLab'
import {isCloth,materialChange,type LabControls} from '../clothMaterial'
import {Accordion,Colors,Range,Select,Toggle,Tool} from './Controls'
import {CurvePanel,OpenCurves} from './Curves'
import {BaseSettings} from './BaseSettings'
import {hasBase,isBase,worn} from '../baseLayers'
import {block,isSkirt} from '../fashion'
import {bounds,stature} from '../ranges'
import {curveGroups,curveKeys,maximum,type CurveInfo} from '../engine/curves'
import {type PanelProps, type Item, characters, makeLook, fabrics, item, swatches, types, typeText, tones, hairColors,hairDefaults,eyes,poseDefaults,tissueDefaults} from '../model'
const humanTabs={Body:PersonStanding,Curves:Spline,Face:ScanFace,Skin:Droplets,Eyes:Eye,Physics:Activity},hairTabs={Style:Wind,Color:Palette,Physics:Waves}
const proportion={shoulders:'Shoulder width',chest:'Chest',waist:'Waist',hips:'Hips',legLength:'Leg length',armLength:'Arm length'}
const faceParams={headWidth:'Face width',headHeight:'Face length',forehead:'Forehead',temples:'Temples',cheeks:'Cheekbones',fullness:'Cheek fullness',jaw:'Jaw angle',chin:'Chin width',chinHeight:'Chin length',prominence:'Chin depth',ears:'Ear size',earAngle:'Ear angle'}
const lips={mouth:'Mouth width',upperLip:'Upper lip',lowerLip:'Lower lip',lipVolume:'Lip fullness',corners:'Lip corners'}
const nose={noseWidth:'Nose width',noseLength:'Nose length',noseDepth:'Bridge depth',tip:'Nose tip',nostrils:'Nostrils'}
const detail={arms:'Arm width',biceps:'Biceps',handSize:'Hand size',fingers:'Fingers',legs:'Thighs',calves:'Calves',footSize:'Foot size'}
const expr={smile:'Smile',frown:'Frown',surprise:'Brow lift',pout:'Pout',blink:'Blink',squint:'Squint'}
export function Inspector({p,mode,part,setPart,selected:slot,setSelected,edit,close,notify,info,test,lab,studio}:PanelProps&LabControls&{part:string;setPart:(n:string)=>void;info?:CurveInfo;studio:RefObject<Studio|null>}){
 const showing=worn(p),layered=hasBase(p),wearing=Object.values(showing).sort((a,b)=>Number(isBase(b.slot))-Number(isBase(a.slot)))
 const selected=test?.slot??(showing[slot]?slot:wearing[0]?.slot??'')
 const [hpart,sub]=useState('Style'),hair=mode==='Hair',human=mode==='Character',h=p.hair,a=p.shape,base=makeLook(characters[p.base]),g=p.outfit[selected],tabs=human?humanTabs:hair?hairTabs:null
 const curves=human&&part in curveGroups
 const patch=(diff:Partial<Item>,key?:string)=>edit({outfit:{...p.outfit,[selected]:{...g,...diff}}},key)
 const update=(name:string,v:number)=>edit({shape:{...a,[name]:v}},name)
 const slider=(k:string,label:string,unit='',d=50)=><Range key={k} label={label} value={a[k]??d} {...(k==='height'?{min:stature.min,max:maximum(a,k),step:.1}:bounds(k))} unit={unit} change={v=>update(k,v)}/>
 const settings:Record<string,number>={...hairDefaults,...h.values}
 const fields=(names:Record<string,string>,which='shape',d=50)=>Object.entries(names).map(([k,label])=>{
  return which==='shape'?slider(k,label,'',d):<Range key={k} label={label} {...bounds(k)} value={(which==='pose'?p.pose:settings)[k]} change={v=>which==='pose'?edit({pose:{...p.pose,[k]:v}},k):edit({hair:{...h,values:{...h.values,[k]:v}}},k)}/>
 })
 function reset(){
  if(human&&part==='Physics'){edit({tissue:{...tissueDefaults}});notify('Motion settings restored');return}
  if(human){const shape={...a};const names=curves?curveKeys:part==='Eyes'?['iris','pupil','eyeSize','spacing','eyeOuter','eyelids','lash','browAngle','eyebrows','browWeight']:part==='Face'?[...Object.keys({...faceParams,...nose,...lips,...expr}),'square','oval','round','diamond']:part==='Skin'?['glow','pores','freckles']:['height','weight','fat','muscle','neck','neckLength','bust','glutes',...curveKeys,...Object.keys({...proportion,...detail})];for(const k of names){delete shape[k];if(k in base.shape)shape[k]=base.shape[k]}edit({shape,...(part==='Body'?{pose:{...poseDefaults}}:part==='Skin'?{skin:base.skin}:part==='Eyes'?{iris:base.iris}:{})})}else if(hair)edit({hair:base.hair});else if(g)edit({outfit:{...p.outfit,[selected]:item(g.id)}});notify('Settings restored')}
 function view(baseView:boolean,outfit=p.outfit){
  const visible=worn({...p,baseView,outfit})
  edit({outfit,baseView});setSelected((visible.baseSuit||visible.baseTop||visible.baseBottom||visible.top||Object.values(visible)[0])?.slot??'')
 }
 function remove(slot:string){const outfit={...p.outfit};delete outfit[slot];view(!!p.baseView&&Object.keys(outfit).some(isBase),outfit)}
 const samples=wearing.filter(v=>isCloth(v)),target=isCloth(g)?g:samples[0]
 const start=()=>{if(target){lab({slot:target.slot,motion:'Still',heat:false},true);close()}}
 if(test&&g)return <FabricPanel p={p} edit={edit} g={g} patch={patch} items={samples} lab={lab} test={test} close={close}/>
 return <aside className="inspector panel"><div className={'panel-title'+(mode==='Clothing'?' clothing-head':'')}><h2>{human?'Customize':hair?'Hair settings':'Outfit'}</h2><div className="flex items-center">{mode==='Clothing'&&<button className="lab-launch" onClick={start} disabled={!target} title={target?'Test '+target.name+' on a mannequin':'Wear a garment to test fabric'}><FlaskConical size={14}/>Fabric lab</button>}<button className="text-tool" onClick={reset} disabled={!human&&!hair&&!g}><RotateCcw size={14}/>Reset</button><Tool className="mobile-close" title="Close inspector" onClick={close}><X/></Tool></div></div>
 {tabs&&<div className="parts">{Object.entries(tabs).map(([n,Icon])=><button key={n} onClick={()=>hair?sub(n):setPart(n==='Curves'?'Body silhouette':n)} className={(hair?hpart:curves?'Curves':part)===n?'active':''}><Icon size={20}/>{n}</button>)}</div>}
 <div key={mode+part+hpart+(mode==='Clothing'?g?.id??'':'')} className="inspect-scroll scroll">
 {curves&&<CurvePanel part={part} choose={setPart} shape={a} edit={edit} info={info} adult={characters[p.base]}/>}
 {human&&part==='Physics'&&<TissuePanel p={p} edit={edit} studio={studio}/>}
 {human&&part==='Body'&&<><Accordion name="General">{slider('height','Height','cm')}{slider('weight','Weight','kg')}{slider('muscle','Muscle','%')}{slider('fat','Body fat','%')}</Accordion>
 <OpenCurves open={()=>setPart('Body silhouette')}/>
 <Accordion name="Proportions">{fields(proportion)}</Accordion><Accordion name="Torso" open={false}>{fields({neck:'Neck width',neckLength:'Neck length',...(!p.male?{bust:'Chest volume'}:{} as Record<string,string>),glutes:'Glutes'})}</Accordion>
 <Accordion name="Limbs" open={false}>{fields(detail)}</Accordion><Accordion name="Pose & joints" open={false}>{fields({stance:'Stance width',lean:'Torso lean',turn:'Head rotation',tilt:'Head tilt',look:'Head pitch',arms:'Arm spread',elbows:'Elbow bend',hands:'Finger curl'},'pose')}</Accordion></>}
 {human&&part==='Face'&&<><Accordion name="Expressions">{fields(expr,'shape',0)}</Accordion><Accordion name="Head & features">{fields(faceParams)}</Accordion><Accordion name="Nose">{fields(nose)}</Accordion><Accordion name="Lips">{fields(lips)}</Accordion><Accordion name="Face shape" open={false}>{fields({round:'Round',oval:'Oval',square:'Square',diamond:'Diamond'},'shape',0)}</Accordion></>}
 {human&&part==='Skin'&&<><Accordion name="Complexion"><Colors value={p.skin} change={v=>edit({skin:v},'skin')} list={tones} label="Skin tone"/>{fields({glow:'Sheen',pores:'Pore depth',freckles:'Freckles'})}</Accordion></>}
 {human&&part==='Eyes'&&<><Accordion name="Iris"><Colors value={p.iris} change={v=>edit({iris:v},'iris-color')} list={eyes} label="Eye color"/>{fields({iris:'Iris size',pupil:'Pupil size'})}</Accordion><Accordion name="Eyes & brows">{fields({eyeSize:'Eye size',spacing:'Spacing',eyelids:'Lid opening',eyeOuter:'Corner lift',lash:'Eyelash length',eyebrows:'Brow height',browAngle:'Brow tilt',browWeight:'Brow thickness'})}</Accordion></>}
 {hair&&hpart==='Style'&&<><Accordion name="Hair type"><div><div className="type-list">{types.map((t,i)=><button key={t} className={h.type===t?'selected':''} title={typeText[i]} onClick={()=>edit({hair:{...h,type:t}})}>{t}</button>)}</div><div className="type-detail">{h.type} · {typeText[types.indexOf(h.type)]}</div></div></Accordion>
 {h.style!=='None'&&<Accordion name="Strands & clumps">{fields({density:'Density',strandWidth:'Strand width',clumpSize:'Clump size',clumping:'Clump strength',flyaways:'Flyaways'},'hair')}</Accordion>}
 <Accordion name={h.style+' · shape'}>{fields({length:'Length',volume:'Volume',curl:'Curl',wave:'Wave',separation:'Separation',parting:'Parting',hairline:'Hairline',layers:'Layers',bangs:'Bangs'},'hair')}</Accordion></>}
 {hair&&hpart==='Color'&&<><Accordion name="Pigment"><div className="dyes">{hairColors.map(([n,root,mid,tip])=><button key={n} onClick={()=>edit({hair:{...h,root,mid,tip}})}><span style={{background:`linear-gradient(110deg,${root},${mid},${tip})`}}/>{n}</button>)}</div>{(['root','mid','tip']as const).map((key,i)=><label className="spread" key={key}>{['Roots','Mid-length','Tips'][i]}<span className="color-input">{h[key]}<input type="color" value={h[key]} onChange={e=>edit({hair:{...h,[key]:e.target.value}},key)}/></span></label>)}{fields({highlights:'Highlights',sheen:'Sheen'},'hair')}</Accordion></>}
 {hair&&hpart==='Physics'&&<Accordion name="Guide simulation"><Toggle name="Simulate during playback" value={p.physics} onToggle={()=>edit({physics:!p.physics})}/>{fields({gravity:'Gravity',damping:'Damping',bending:'Bend stiffness'},'hair')}</Accordion>}
 {!hair&&!human&&<><div className={layered?'outfit-rows':''}>
 {layered&&<div className="segment view-switch"><button aria-pressed={!!p.baseView} className={p.baseView?'active':''} onClick={()=>view(true)}>Base view</button><button aria-pressed={!p.baseView} className={!p.baseView?'active':''} onClick={()=>view(false)}>Full outfit</button></div>}
 <Accordion name="Wearing"><div className="layers">{wearing.map(v=><div className={'layer '+(selected===v.slot?'active':'')} key={v.slot}><button aria-label={'Edit '+v.name} onClick={()=>setSelected(v.slot)}><i style={{background:v.color}}/>{v.name}{v.size&&<span className="layer-size">{v.size}</span>}</button><Tool title={'Remove '+v.name} onClick={()=>remove(v.slot)}><Trash2/></Tool></div>)}{!wearing.length&&<p>Choose a piece from your wardrobe.</p>}</div>
 {layered&&wearing.length<Object.keys(p.outfit).length&&<p className="layer-caption">Hidden layers stay saved. Only visible pieces export.</p>}
 </Accordion></div>
 {g&&isBase(g.slot)?<BaseSettings g={g} patch={patch}/>:g&&<><Accordion name={g.name}>{g.fabric!=='Metal'&&<Select label="Fabric" value={g.fabric} items={fabrics} onChange={fabric=>patch(materialChange(g,fabric))}/>}<Colors value={g.color} list={swatches} label="Color" change={color=>patch({color},'color')}/>{([['roughness','Roughness'],...(['bottom','top','outer','dress'].includes(g.slot)?[['fit','Ease'],['length','Length'],['motion','Fabric motion']]:g.slot==='shoes'?[['fit','Width']]:g.slot==='chain'?[['length','Length']]:[]) ]).map(([k,n])=><Range key={k} value={Number(g[k as keyof Item])} label={n} change={v=>patch({[k]:v},k)}/>)}</Accordion>
 {g.group!=='Accessories'&&<Accordion name="Construction" open={false}>
 {['dress','top','outer'].includes(g.slot)&&<Range label="Neckline depth" value={g.neck??50} change={neck=>patch({neck},'neck')}/>}
 {isSkirt(g.id)&&<Range label="Pleat depth" value={g.pleat??50} change={pleat=>patch({pleat},'pleat')}/>}
 {['trousers','denim','sport','shirt','hood','knit','coat','biker','tee','blouse'].includes(block(g.id))&&<Range label="Cuff width" value={g.cuff??50} change={cuff=>patch({cuff},'cuff')}/>}
 {g.trim&&<Colors label="Accent" value={g.trim} list={swatches} change={trim=>patch({trim},'trim')}/>}
 <Colors value={g.thread??(g.fabric==='Denim'?'#c59e68':g.color)} label="Stitching" list={swatches} change={thread=>patch({thread},'thread')}/>
 <Toggle name="Extra trim" value={g.detail>10} onToggle={()=>patch({detail:g.detail>10?0:100})}/></Accordion>}</>}
 {isCloth(g)?<PhysicsSettings g={g} patch={patch} p={p} edit={edit} start={start}/>:<Accordion name="Simulation"><Toggle value={p.physics} name="Cloth & hair physics" onToggle={()=>edit({physics:!p.physics})}/></Accordion>}</>}
 </div></aside>
}
