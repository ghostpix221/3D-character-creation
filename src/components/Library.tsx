import { useState } from 'react'
import { Search,Heart,Dices,Plus,X,Check,Trash2,Shirt,Wind, Ban, Footprints, Glasses,Venus,Layers,UserRound,SwatchBook } from 'lucide-react'
import {characters,makeLook,hairStyles,item,type PanelProps,type Look,type Style} from '../model'
import {baseDesigns,pairings,collections,cuts,equipBase,isBase,worn,patternBook,type BaseDesign} from '../baseLayers'
import {drafts,themes} from '../fashion'
import {shelf,dressLook,rails,lookRails,matches} from './wardrobeShelf'
import './wardrobe.css'
import {Tool} from './Controls'
type Card={key:string;name:string;age?:number;preview?:string;active:boolean;load:()=>void;remove?:()=>void;asset?:Style;subtitle?:string;tags?:string;count?:number}
const layers=[...baseDesigns.map(d=>({id:d.id,name:d.name,parts:[d]})),...pairings]
const featured=['daily-bra','boxer-core','satin-cami','soft-bralette','sport-bra','sport-short','cotton-vest','daily-brief','rib-body','boxer-check','lace-bra','lace-brief']
layers.sort((a,b)=>(featured.includes(a.id)?featured.indexOf(a.id):100)-(featured.includes(b.id)?featured.indexOf(b.id):100))
function pick<T>(list:T[]){return list[Math.floor(Math.random()*list.length)]}
function variation(){return Math.round(27+Math.random()*48)}
export function Library({p,edit,mode,setSelected,close,looks,addLook,removeLook,refocus,womenOnly}:PanelProps&{looks:Look[];addLook:()=>void;removeLook:(id:number)=>void;refocus:()=>void;womenOnly:boolean}){
 const [term,search]=useState(''),[filter,choose]=useState('All'),[only,favorites]=useState(false),[favs,setFavs]=useState<string[]>(()=>JSON.parse(localStorage.getItem('forma:favorites')||'[]'))
 const [tab,selectTab]=useState(p.baseView?'Base layers':'Outfits'),[facet,selectFacet]=useState('All'),[line,changeLine]=useState('All')
 const character=mode==='Character',hair=mode==='Hair'
 const base=mode==='Clothing'&&tab==='Base layers',visible=worn(p)
 const fashion=mode==='Clothing'&&!base,styled=tab==='Looks'
 const switchTab=(value:string)=>{selectTab(value);search('');choose('All');selectFacet('All');changeLine('All')}
 const show=(male:boolean)=>womenOnly?!male:filter==='All'||(filter==='Male')===male
 const change=(id:number)=>{const c=characters[id],look=makeLook(c);edit(mode==='Clothing'?{...look,outfit:p.outfit,baseView:p.baseView}:look);refocus()}
 const add=(asset:Style)=>{
  if(isBase(asset.slot)){fit([patternBook[asset.id]]);return}
  const outfit={...p.outfit},slot=asset.slot
  if(slot==='dress'){delete outfit.top;delete outfit.bottom;delete outfit.outer}
  if(slot==='bottom'||slot==='top')delete outfit.dress
  if(slot==='top')delete outfit.outer
  if(p.baseView&&slot==='bottom'&&(visible.baseSuit||visible.baseTop)){delete outfit.outer;delete outfit.top}
  if(p.baseView&&(slot==='top'||slot==='outer')&&(visible.baseSuit||visible.baseBottom))delete outfit.bottom
  if(outfit[slot]?.id!==asset.id)outfit[slot]=item(asset.id)
  edit({outfit,baseView:['top','bottom','dress','outer'].includes(slot)?false:p.baseView});setSelected(slot);close()
 }
 function wearLook(parts:Style[]){edit(dressLook(parts));setSelected('');close();refocus()}
 function fit(parts:BaseDesign[]){edit({outfit:equipBase(p.outfit,parts,item),baseView:true});setSelected(parts[0].slot);close()}
 let cards:Card[]=character?[
  ...looks.filter(v=>show(v.data.male)).map(v=>({key:'custom'+v.id,name:v.name,age:characters[v.data.base].age,preview:v.preview,active:false,remove:()=>removeLook(v.id),load:()=>{const {base,male,hair,skin,shape,iris,outfit,pose,baseView,tissue=p.tissue}=v.data;edit({base,male,hair,skin,shape,iris,outfit,pose,baseView,tissue});refocus()}})),
  ...characters.filter(c=>show(c.male)).map(c=>({name:c.name,age:c.age,key:'p'+c.id,preview:`/presets/${c.id}.webp`,active:c.id===p.base,load:()=>change(c.id)}))
 ]:hair?hairStyles.filter((_,i)=>filter==='All'||(filter==='Short'?[5,6,7,9,18,19,20,21]:[0,1,2,3,4,8,10,11,12,13,14,15,16,17]).includes(i)).map((name)=>({key:'h'+name,name,preview:name==='None'?undefined:`/library/hair-${hairStyles.indexOf(name)}.webp`,active:p.hair.style===name,load:()=>edit({hair:{...p.hair,style:name}})})):
 base?layers.filter(({parts})=>{
  if(filter==='Sets'?parts.length!==2:filter!=='All'&&parts[0].line!==filter)return false
  return facet==='All'||parts.some(d=>d.family===facet||d.collection===facet)
 }).map(({id,name,parts})=>({key:'g'+id,name,asset:parts[0],preview:`/library/base/${id}.webp`,subtitle:parts.length===2?'2-piece set':parts[0].fabric,tags:parts.map(d=>`${d.line} ${d.family} ${d.name} ${d.collection} ${d.fabric}`).join(' '),active:parts.every(d=>visible[d.slot]?.id===d.id),load:()=>fit(parts)})):
 shelf(styled,filter,facet,line,term).map(({id,name,preview,parts,set,theme,category})=>({
   name,key:'g'+id,preview,asset:parts[0],count:set?parts.length:undefined,subtitle:styled?theme:undefined,
   tags:set?`Wear together: ${parts.map(g=>g.name).join(', ')}`:`${category} · ${theme} · ${parts[0].fabric}`,
   active:parts.every(g=>visible[g.slot]?.id===g.id),load:()=>set?wearLook(parts):add(parts[0])
 }))
 cards=cards.filter(c=>(!only||favs.includes(c.key))&&(fashion||!term.trim()||(base?matches(`${c.name} ${c.tags}`,term):c.name.toLowerCase().includes(term.trim().toLowerCase()))))
 const shuffleOne=hair||base||styled||only||!!term.trim()||filter!=='All'
 function shuffleAssets(){
  if(character){const pool=characters.filter(c=>show(c.male)&&c.id!==p.base),v=makeLook(pick(pool)||characters[0]);for(const k of ['noseWidth','waist','hips','cheeks','chin','mouth','muscle','shoulders'])v.shape[k]=variation();edit(v);refocus()}
  else if(shuffleOne)pick(cards.filter(c=>!c.active))?.load()
  else{
   const options=shelf(true,'All',facet,line==='All'?(p.male?'Men':'Women'):line,'').filter(t=>!t.parts.every(g=>visible[g.slot]?.id===g.id))
   if(options.length)wearLook(pick(options).parts);else pick(cards.filter(c=>!c.active))?.load()
  }
 }
 return <aside className="library panel"><div className="library-head"><div className="panel-title"><h2>{character?'Character presets':hair?'Hairstyles':'Wardrobe'}{fashion&&<span className="count-label wardrobe-count">{cards.length}</span>}</h2><div className="flex"><Tool title="Show favorites" active={only} onClick={()=>favorites(!only)}><Heart fill={only?'currentColor':'none'}/></Tool><Tool title="Close library" className="mobile-close" onClick={close}><X/></Tool></div></div>
 {mode==='Clothing'&&<div className="layer-menu wardrobe-tabs"><button aria-pressed={tab==='Outfits'} onClick={()=>switchTab('Outfits')}><Shirt size={14}/>Outfits</button><button aria-pressed={styled} onClick={()=>switchTab('Looks')}><SwatchBook size={14}/>Looks</button><button aria-pressed={base} onClick={()=>switchTab('Base layers')}><Layers size={14}/>Base layers</button></div>}
 <label className="search"><Search size={16}/><input id="asset-search" aria-label="Search assets" placeholder={'Search '+(character?'presets':hair?'hairstyles':base?'layers':styled?'looks':'clothing')+'...'} value={term} onChange={e=>search(e.target.value)}/>{term?<Tool title="Clear search" onClick={()=>search('')}><X/></Tool>:<kbd>/</kbd>}</label>
 {base?<div className="base-filter"><div className="segment">{['All','Women','Men','Sets'].map(k=><button className={filter===k?'active':''} aria-pressed={filter===k} key={k} onClick={()=>{choose(k);selectFacet('All')}}>{k}</button>)}</div><div className="spread">
  <select className="category" aria-label="Base layer category" value={facet} onChange={e=>selectFacet(e.target.value)}><option value="All">{filter==='Sets'?'Coordinated sets':'All styles'}</option>{[['Collections',collections],['Garments',cuts]].map(([label,options])=><optgroup key={String(label)} label={String(label)}>{(options as string[]).filter(n=>layers.some(({parts})=>(filter==='Sets'?parts.length===2:filter==='All'||parts[0].line===filter)&&parts.some(d=>d.collection===n||d.family===n))).map(k=><option key={k}>{k}</option>)}</optgroup>)}</select><span className="count-label">{cards.length}</span>
 </div></div>:character&&womenOnly?<div className="figure-library"><Venus size={16}/>Fictional adult women<span>{cards.length}</span></div>:character||hair?<div className="segment">{(character?['All','Female','Male']:['All','Short','Long']).map(k=><button className={k===filter?'active':''} key={k} onClick={()=>choose(k)}>{k}</button>)}</div>:<div className="wardrobe-filters">
  <div className="segment" aria-label="Clothing line">{['All','Women','Men'].map(k=><button key={k} aria-pressed={line===k} className={line===k?'active':''} onClick={()=>changeLine(k)}>{k}</button>)}</div>
  <div className="wardrobe-picks"><select className="category" aria-label="Clothing category" value={filter} onChange={e=>choose(e.target.value)}><option value="All">{styled?'All looks':'All clothing'}</option>{styled?lookRails.map(n=><option key={n}>{n}</option>):rails.map(([label,options])=><optgroup key={label} label={label}>{options.map(n=><option key={n}>{n}</option>)}</optgroup>)}</select>
  <select className="category" aria-label="Fashion style" value={facet} onChange={e=>selectFacet(e.target.value)}><option value="All">All styles</option>{themes.map(n=><option key={n}>{n}</option>)}</select></div>
 </div>}</div>
 <div className="library-scroll scroll" key={tab+filter+facet+term+line+String(only)}><div className="cards">{cards.map(c=><div key={c.key} className={'asset '+(base?'base-tile ':fashion&&c.asset&&(drafts[c.asset.id]||isBase(c.asset.slot)||c.count)?'wardrobe-tile ':'')+(fashion&&styled?'look-tile ':'')+(c.active?'chosen':'')}>
  <button className="card-select" title={c.count?c.tags:c.name} aria-label={c.name} aria-description={c.age?`Fictional adult, age ${c.age}`:c.tags} aria-pressed={c.active} onClick={c.load}><span className="asset-icon" style={{color:c.asset?.color}}>{c.name==='None'?<Ban/>:hair?<Wind/>:c.asset?.slot==='shoes'?<Footprints/>:c.asset?.group==='Accessories'?<Glasses/>:<Shirt/>}</span>{c.preview&&<img src={c.preview} alt="" loading={fashion?'lazy':'eager'} onError={e=>e.currentTarget.style.display='none'} draggable="false"/>}{c.count&&<span className="set-count"><Layers size={11}/>{c.count}</span>}<span className="card-name">{c.name}{c.age&&<small className="character-age"> · {c.age}</small>}{c.subtitle&&<small>{c.subtitle}</small>}</span>{c.active&&<span className="tick"><Check strokeWidth={3} size={11}/></span>}</button>
  {c.remove?<button title="Delete custom preset" className="favorite" onClick={c.remove}><Trash2/></button>:<button aria-label={'Favorite '+c.name} className={'favorite '+(favs.includes(c.key)?'liked':'')} title={'Favorite '+c.name} onClick={()=>{const next=favs.includes(c.key)?favs.filter(v=>v!==c.key):[...favs,c.key];setFavs(next);localStorage.setItem('forma:favorites',JSON.stringify(next))}}><Heart fill={favs.includes(c.key)?'currentColor':'none'}/></button>}
 </div>)}</div>{!cards.length&&<div className="empty"><Search/><p>{only?'No favorites here yet.':'No matching assets.'}</p><button onClick={()=>{switchTab(tab);favorites(false)}}>Show all</button></div>}</div>
 {mode==='Clothing'?<div className="base-foot library-foot"><label className="fit-model" title="Change the fitting model and keep the outfit"><UserRound size={15}/><select aria-label="Adult fitting model" value={p.base} onChange={e=>change(+e.target.value)}>{[false,true].map(m=><optgroup key={String(m)} label={m?'Adult men':'Adult women'}>{characters.filter(c=>c.male===m).map(c=><option key={c.id} value={c.id}>{c.name} · {c.age}</option>)}</optgroup>)}</select></label><Tool className="btn" title={base?'Random base layer':styled?'Random look':shuffleOne?'Random matching piece':'Random outfit'} disabled={!cards.some(c=>!c.active)} onClick={shuffleAssets}><Dices/></Tool></div>:
 <div className="library-foot"><button className="btn grow" onClick={shuffleAssets} disabled={hair&&!cards.some(c=>!c.active)}><Dices/>{character?'Randomize':hair?'Random style':'Random outfit'}</button>{character&&<Tool title="Save as preset" className="btn plus" onClick={addLook}><Plus/></Tool>}</div>}
 </aside>
}
