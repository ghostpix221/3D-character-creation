import {garments,item,type Style,type Project} from '../model'
import {isBase,patternBook} from '../baseLayers'
import {drafts,looksBook,type Line} from '../fashion'

const rail=[
  'T-shirts','Shirts','Knitwear','Crop tops','Trousers','Jeans','Shorts','Skirts','Dresses','Hoodies','Jackets','Tracksuits','Swimwear','Lingerie','Sleepwear','Footwear','Accessories'
]
export const rails=[['Categories',rail],['Departments',['Tops','Bottoms','Outerwear','Sportswear','Underwear']]] as const
export const lookRails=['Styled looks','Tracksuits','Swimwear','Lingerie','Sleepwear']
const originals:Record<string,string[]>={
  tee:['T-shirts','Casual'],tank:['Crop tops','Casual'],denim:['Jeans','Casual'],shirt:['Shirts','Smart casual'],hood:['Hoodies','Streetwear'],biker:['Jackets','Alternative'],coat:['Jackets','Elegant'],trousers:['Trousers','Office'],skirt:['Skirts','Smart casual'],dress:['Dresses','Romantic'],blouse:['Shirts','Office'],slip:['Dresses','Evening'],knit:['Knitwear','Casual'],bike:['Shorts','Sportswear'],active:['Crop tops','Sportswear'],sport:['Trousers','Sportswear'],lace:['Lingerie','Bedroom'],brief:['Underwear','Bedroom'],boot:['Footwear','Smart casual'],sneaker:['Footwear','Casual']
}
function describe(g:Style){
  const d=drafts[g.id],base=patternBook[g.id]
  const original=originals[g.id]
  const line:Line=base?.line??d?.line??(['skirt','slip','dress','blouse','lace','tank','active','brief','bike'].includes(g.id)?'Women':'Unisex')
  const theme=d?.theme??original?.[1]??(base?base.collection==='Swimwear'?'Resort':base.collection==='Athletic basics'?'Sportswear':'Bedroom':'Elegant')
  const category=d?.category??original?.[0]??(base?(['Swimwear','Lingerie','Sleepwear'].includes(base.collection)?base.collection:['Lace detail','Satin'].includes(base.collection)&&line==='Women'?'Lingerie':'Underwear'):g.group)
  const words=[g.name,theme,category,g.group,g.fabric,d?.tags,d?.print,d?.graphic,base?.family,base?.collection,'wear']
  if(g.slot==='shoes')words.push('shoes')
  if(category==='Trousers')words.push('pants')
  if(category==='Swimwear')words.push('swimming swimsuit beach swim')
  if(category==='Tracksuits')words.push('track suit')
  if(category==='Sleepwear'||category==='Lingerie')words.push('bedroom wear')
  if(theme==='Smart casual'||theme==='Office')words.push('casual official business formal')
  return {g,category,line,theme,words:words.filter(Boolean).join(' ')}
}
const entries=garments.map(describe)
const byId=new Map(entries.map(entry=>[entry.g.id,entry]))
// Alternate silhouettes, lengths and colour so the front of the rail is a
// useful cross-section rather than the first two dozen cuts of a single kind.
const front=['college','rivage','four','fatigue','letterman','look-track','nocturne','club-polo','baby-tee','baggies','stiletto','city','puffer','tennis','cuban','prep','look-sail','race-tee','force','banker','trucker','tweed','look-sleep','giant-tee','diner','rivet','utility','oxford-pant','look-noir','raw','tank','denim']
type Tile={id:string;name:string;theme:string;category:string;line:Line;tags:string;parts:Style[];preview:string;set:boolean}
const sets:Tile[]=looksBook.map(({id,name,theme,line,ids,category})=>{
  const pieces=ids.map(k=>byId.get(k)!)
  const tags=[theme,category,'look outfit set',...pieces.map(p=>p.words)].join(' ')
  return {id,name,theme,category,line,tags,parts:pieces.map(p=>p.g),preview:`/library/looks/${id}.webp`,set:true}
})
const pieces:Tile[]=entries.map(({g,category,theme,line,words})=>({id:g.id,name:g.name,line,theme,category,parts:[g],tags:words,preview:`/library/${isBase(g.slot)?'base/':''}${g.id}.webp`,set:false}))
const priority=(t:Tile)=>{const k=front.indexOf(t.id);return k>=0?k:t.set?front.length:front.length+1}
const all=[...pieces,...sets.filter(t=>t.category!=='Styled looks')].sort((a,b)=>priority(a)-priority(b))
function normalize(s:string){return s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/t[ -]?shirts?/g,'tshirt').replace(/(wo)?men[’']?s\b/g,'$1men').replace(/womenswear/g,'women').replace(/menswear/g,'men').replace(/female/g,'women').replace(/male/g,'men').replace(/[^a-z0-9]+/g,' ').trim()}
const token=(s:string)=>s.replace(/(dress|glass)es$/,'$1').replace(/([^s])s$/,'$1')
export function matches(label:string,query:string){
  const source=normalize(label).split(' ')
  return normalize(query).split(' ').every(s=>source.some(w=>w.startsWith(token(s))))
}
const lineTags=(line:Line)=>line==='Unisex'?'Men Women Unisex':line
export function shelf(looks:boolean,filter:string,theme:string,line:string,query:string){
  const pool=looks?sets:all
  const results=pool.filter(t=>{
    if(line!=='All'&&t.line!==line&&t.line!=='Unisex')return false
    if(filter!=='All'&&t.category!==filter&&!(t.parts.some(g=>g.group===filter)&&!t.set))return false
    if(theme!=='All'&&t.theme!==theme)return false
    return !query.trim()||matches(`${t.name} ${t.tags} ${lineTags(t.line)}`,query)
  })
  if(!query.trim())return results
  // An exact piece should appear before a look that happens to contain it.
  const key=normalize(query)
  const score=(t:Tile)=>normalize(t.name)===key?0:matches(t.name,query)?1:
    matches(`${t.category} ${t.theme} ${lineTags(t.line)}`,query)?2:t.set?4:3
  return results.sort((a,b)=>score(a)-score(b))
}
export function dressLook(parts:Style[]){
  const outfit:Project['outfit']={}
  for(const part of parts)outfit[part.slot]=item(part.id)
  return {outfit,baseView:parts.every(g=>isBase(g.slot))}
}
