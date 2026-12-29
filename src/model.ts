import {baseDefaults,baseDesigns,patternBook,baseFabrics,sizes,isBase} from './baseLayers'
import {limits,qualities,type Mechanics} from './clothMaterial'
import {amountMax,curveMax,gaugeMax,stature,bounds} from './ranges'
import {curveKeys} from './engine/curves'
import {collection,cutDefaults} from './fashion'
import motionList from './engine/motions.json'

export type Workspace='Character'|'Clothing'|'Hair'
export type Params=Record<string,number>
export type CameraState={yaw:number;pitch:number;zoom:number;x:number;y:number;z:number}
export type Style={id:string;name:string;slot:string;fabric:string;color:string;group:string}
export type Item=Style & {fit:number;length:number;detail:number;roughness:number;motion:number;neck?:number;cuff?:number;pleat?:number;thread?:string;size?:string;trim?:string;band?:number;strap?:number;thickness?:number;elastic?:number;rise?:number;cloth?:Partial<Mechanics>}
export type Hair={style:string;type:string;root:string;mid:string;tip:string;values:Params}
export const tissueDefaults={enabled:true,jolt:true,booboink:false,intensity:100,stiffness:100,elasticity:100,damping:100}
export type Project={version:1;name:string;base:number;male:boolean;shape:Params;skin:string;iris:string;hair:Hair;outfit:Record<string,Item>;baseView?:boolean;pose:Params;motion:string;matching?:boolean;mirrored?:boolean;speed:number;phase:number;light:string;intensity:number;grid:boolean;physics:boolean;tissue:typeof tissueDefaults;quality?:string;camera:CameraState}
export type Edit=(patch:Partial<Project>,key?:string)=>void
export type PanelProps={p:Project;edit:Edit;mode:Workspace;selected:string;setSelected:(v:string)=>void;close:()=>void;notify:(s:string)=>void}
export type Look={name:string;id:number;preview?:string;data:Project}
export const groups=['All','Tops','Bottoms','Outerwear','Dresses','Sportswear','Underwear','Footwear','Accessories']
export const garments:Style[] = [
 ['tank','Rib tank','top','Cotton','#28272a',1],['tee','Classic tee','top','Cotton','#ebe6dc',1],['denim','Straight jeans','bottom','Denim','#7993ad',2],['hood','Hoodie','outer','Cotton','#9a9b98',3],['shirt','Oxford shirt','top','Cotton','#b1c8dc',1],['biker','Moto jacket','outer','Leather','#302e2c',3],['trousers','Trousers','bottom','Wool','#5b564d',2],['skirt','Pleat skirt','bottom','Satin','#88544c',2],['dress','Midi dress','dress','Silk','#a35e56',4],['shorts','Denim shorts','bottom','Denim','#4d6884',2],['blouse','Blouse','top','Chiffon','#ead3bb',1],['knit','Sweater','top','Wool','#adb09b',1],['coat','Overcoat','outer','Wool','#94674a',3],['sneaker','Court shoes','shoes','Leather','#eeeae3',7],['boot','Chelsea boots','shoes','Leather','#453634',7],['active','Sports top','top','Jersey','#80434d',5],['bike','Cycle shorts','bottom','Jersey','#363440',5],['sport','Track pants','bottom','Jersey','#333841',5],['slip','Slip dress','dress','Satin','#4a635d',4],['lace','Lace top','top','Lace','#885463',6],['brief','Boyshorts','bottom','Jersey','#42383d',6],['chain','Fine chain','chain','Metal','#dcb575',8],['hoops','Hoops','ears','Metal','#f5c97f',8],['band','Wrist cuff','wrist','Leather','#554139',8]
].map(([id,name,slot,fabric,color,g])=>({id:String(id),name:String(name),slot:String(slot),fabric:String(fabric),color:String(color),group:groups[Number(g)]}))
garments.push(...collection,...baseDesigns.map(({id,name,slot,fabric,color,group})=>({id,name,slot,fabric,color,group})))
export const item=(id:string):Item=>({...garments.find(v=>v.id===id)!,fit:50,length:50,roughness:50,detail:100,motion:63,...(patternBook[id]?baseDefaults(patternBook[id]):cutDefaults(id))})
export const fabrics=['Cotton','Denim','Leather','Wool','Satin','Silk','Lace','Tulle','Chiffon','Jersey','Knitwear','Merino','Rib knit','Performance','Microfiber']
export const swatches=['#252629','#545861','#91979e','#efebe5','#d6bd9a','#7a5640','#8e2f33','#c4776a','#e6a45e','#dac884','#839278','#354e47','#344a64','#7292ad','#afa2cb','#dfb5bf']
export const tones=['#ffe6d6','#ffdbc1','#f3c5a6','#e3ae8d','#d19a78','#b77852','#985f41','#844a31','#693b29','#512c21']
export const eyes=['#30231d','#5b3926','#896848','#aa925f','#6e8458','#6c8e82','#80a6be','#45657d','#757b8d','#aaaeb2']
export const hairColors=[['Black','#191514','#241b18','#312421'],['Brown','#251611','#41251b','#603924'],['Chestnut','#311a14','#663824','#945639'],['Auburn','#351911','#75301e','#ad5c39'],['Copper','#4d2618','#a25025','#d08449'],['Red','#471d16','#92332b','#be5345'],['Blonde','#705036','#cfa775','#f2dbaf'],['Grey','#48423e','#88807c','#bcb2aa'],['Silver','#696565','#bdb9b6','#e0ded9'],['White','#94897e','#e5dfd6','#fffdf9']]
export const hairStyles=['Layered','Straight','Wavy','Curly','Bob','Crop','Taper','Fade','Bangs','Blowout','Ponytail','Bun','Half-up','Braids','Cornrows','Twists','Locs','Afro','Short afro','Coils','Undercut','Buzz','None']
export const types=['1A','1B','1C','2A','2B','2C','3A','3B','3C','4A','4B','4C']
export const typeText=['Fine straight','Soft straight','Full straight','Gentle waves','Defined S-waves','Deep waves','Loose ringlets','Springy curls','Tight corkscrews','Tight coils','Z-shaped coils','Dense microcoils']
export const motions=['Idle','Walk','Run','Turn','Jump','Crouch','Arm swing','Sit','Stand']
export const lights=['Studio','Soft daylight','Golden hour','Cool rim','Graphite']
export const characters=[
 ['Aria',false,'Layered','2A',1,3,1,172,60],['Ethan',true,'Crop','2B',1,3,5,184,80],['Zara',false,'Afro','4A',0,8,0,170,62],['Kai',true,'Taper','1C',0,2,0,177,68],['Freya',false,'Bob','1B',6,1,6,175,58],['Marcus',true,'Fade','4C',0,8,0,187,88],['Mei',false,'Bangs','1B',0,2,0,163,51],['Noah',true,'Blowout','2A',6,2,7,185,77],['Eva',false,'Curly','3A',4,0,4,171,64],['Diego',true,'Crop','2C',0,4,1,180,78],['Imani',false,'Braids','4B',0,7,1,173,63],['Adrian',true,'Taper','2A',8,3,6,181,74]
].map(([name,male,style,type,color,tone,eye,height,weight],id)=>({name:String(name),age:[27,32,31,28,29,37,26,30,28,35,34,53][id],male:Boolean(male),style:String(style),type:String(type),color:Number(color),tone:Number(tone),eye:Number(eye),height:Number(height),weight:Number(weight),id}))
export const hairDefaults={length:52,volume:48,density:63,clumping:64,clumpSize:50,strandWidth:50,curl:50,wave:50,separation:48,parting:50,hairline:50,layers:55,bangs:12,flyaways:40,highlights:28,sheen:42,gravity:50,damping:55,bending:50}
export const poseDefaults={stance:48,lean:50,tilt:50,turn:50,look:50,arms:35,elbows:36,hands:43}
export const zeroCam={yaw:0.262,pitch:0.07,zoom:1,x:.013,y:.5,z:0}
// Independent builds in preset order. These are the same editable channels as the body inspector.
const builds=[
  // shoulders, chest, waist, hips, seat, thighs, calves, leg length, muscle, fat
  [53,51,46,49,55,51,53,58,46,22], [63,60,56,46,54,61,63,47,69,14],
  [55,53,44,57,64,62,60,55,52,24], [54,49,52,43,49,49,51,52,54,15],
  [49,47,47,48,50,47,47,62,38,21], [68,65,57,49,63,70,68,45,79,15],
  [48,46,48,48,51,48,50,49,37,22], [60,53,53,45,51,54,56,55,58,15],
  [51,55,49,54,59,54,55,51,39,25], [61,58,55,47,56,62,60,44,66,16],
  [56,52,46,52,57,56,59,61,51,21], [57,52,59,49,50,53,55,49,49,20]
]
export const makeLook=(c:typeof characters[number])=>{
  const {id,male}=c, [,root,mid,tip]=hairColors[c.color]
  const [shoulders,chest,waist,hips,glutes,legs,calves,legLength,muscle,fat]=builds[id]
  const shape:Params={height:c.height,weight:c.weight,muscle,fat,east:[3,6].includes(id)?84:id===0?8:1,west:[2,5,10].includes(id)?84:id===9?23:7, eyeSize:male?53:63,eyelids:male?51:62,eyeOuter:57,headWidth:male?52:47,cheeks:59,fullness:male?46:53,noseWidth:male?45:35,noseLength:male?50:46,lipVolume:male?53:62,upperLip:male?48:58,mouth:male?52:58,corners:58,eyebrows:male?48:54,browAngle:54,forehead:49,faceFat:male?53:44,chin:male?58:43,jaw:male?58:45,waist,hips,glutes,legs,calves,chest,shoulders,legLength,glow:43,pores:48,freckles:id===8?70:8,browWeight:male?67:54,iris:53,pupil:42,lash:male?20:57,smile:id===0?10:4}
  if(id===0)Object.assign(shape,{smile:18,chinHeight:39,headWidth:50,noseWidth:36,eyeSize:59,eyelids:52,eyeOuter:65,eyebrows:50,browWeight:51,cheeks:63,chin:39,jaw:39})
  if(id===4)Object.assign(shape,{noseLength:52,chin:56,eyeSize:56,round:12,headHeight:48})
  if(id===8)Object.assign(shape,{mouth:53,oval:22,cheeks:64,eyelids:49,lipVolume:55})
  if(id===7||id===9)Object.assign(shape,{noseWidth:54,chinHeight:57,cheeks:52,noseDepth:id===7?55:61,square:23})
  if(id===11)Object.assign(shape,{jaw:59,noseLength:59,chinHeight:56,cheeks:41,eyelids:46,browWeight:78})
  const hair:Hair={style:c.style,type:c.type,root,mid,tip,values:{...hairDefaults,length:id===4?45:53,parting:id===0?43:50}}
  const outfit:Record<string,Item>={};for(const n of (male?['tee','trousers','sneaker']:['tank','denim','sneaker','hoops'])){const a=item(n);outfit[a.slot]=a}
  if(male)outfit.top.color=id===1?'#393b3e':id===3?'#202022':'#dedad2'
  else outfit.bottom.color='#5c7896'
  return {base:id,male,shape,hair,outfit,baseView:false,skin:tones[c.tone],iris:eyes[c.eye]}
}
export const defaultProject:Project={version:1,name:'Untitled project',...makeLook(characters[0]),pose:{...poseDefaults},motion:'Idle',speed:1,phase:.14,light:'Studio',intensity:100,physics:true,tissue:{...tissueDefaults},grid:true,camera:{...zeroCam}}
export function parseProject(v:unknown):Project {
  const p=v as Project
  if(!p||p.version!==1||typeof p.name!=='string'||!characters[p.base]||!p.hair||!types.includes(p.hair.type)||!hairStyles.includes(p.hair.style)||!p.pose||!p.shape||!p.camera||!p.outfit||!lights.includes(p.light))throw Error('Invalid project')
  if(!motions.includes(p.motion)&&!motionList.some(m=>m.name===p.motion))throw Error('Invalid motion')
  if([p.matching,p.mirrored].some(m=>m!==undefined&&typeof m!=='boolean'))throw Error('Invalid motion settings')
  if(!p.hair.values||Object.values(p.camera).some(n=>!Number.isFinite(n)||Math.abs(n)>300))throw Error('Invalid number')
  for(const obj of [p.shape,p.pose,p.hair.values])for(const [key,n] of Object.entries(obj)){
    // An additive preset can move a stored, unblended channel outside the
    // visible dial. Only its sum with the preset is a physical dimension.
    if(key==='naturalGrowth'&&(n<0||n>100))throw Error('Invalid growth percentage')
    const offset=obj===p.shape&&curveKeys.has(key)&&key!=='curveBlend'
    const {min,max}=bounds(key)
    if(!Number.isFinite(n)||(offset?Math.abs(n)>curveMax+amountMax:n<min||n>max))throw Error('Invalid number')
  }
  if(!(p.shape.height>=stature.min&&p.shape.height<=stature.limitMax)||!p.shape.weight||!Number.isFinite(p.phase)||!Number.isFinite(p.speed))throw Error('Invalid dimensions')
  if(p.quality!==undefined&&!qualities.includes(p.quality))throw Error('Invalid simulation quality')
  if(p.tissue===undefined)p.tissue={...tissueDefaults}
  if(typeof p.tissue?.enabled!=='boolean'||[p.tissue.intensity,p.tissue.stiffness,p.tissue.elasticity,p.tissue.damping].some(n=>!Number.isFinite(n)||n<0||n>amountMax))throw Error('Invalid tissue response')
  if(p.tissue.booboink===undefined)p.tissue.booboink=false
  if(p.tissue.jolt===undefined)p.tissue.jolt=!p.tissue.booboink
  if(typeof p.tissue.jolt!=='boolean'||typeof p.tissue.booboink!=='boolean')throw Error('Invalid physics solver')
  for(const [k,g] of Object.entries(p.outfit)){
    if(!garments.some(a=>a.id===g.id&&a.slot===k))throw Error('Unknown garment')
    if(g.cloth)for(const [key,n] of Object.entries(g.cloth)){
      const range=limits[key as keyof Mechanics]
      if(!Array.isArray(range)||!Number.isFinite(n)||n<range[1]||n>range[2])throw Error('Invalid fabric response')
    }
    if(g.thickness!==undefined&&(!Number.isFinite(g.thickness)||g.thickness<.1||g.thickness>gaugeMax(isBase(k))))throw Error('Invalid gauge')
    if([g.length,g.fit,g.motion,g.roughness,g.pleat??50,g.neck??50,g.cuff??50].some(n=>!Number.isFinite(n)||n<0||n>amountMax))throw Error('Invalid cut')
    if(isBase(k)){
      const measurements=[g.band,g.length,g.rise,g.fit,g.motion,g.detail,g.strap,g.elastic,g.roughness,g.neck??50,g.cuff??50]
      if(g.slot!==k||!sizes.includes(g.size??'')||!baseFabrics.includes(g.fabric)||!Number.isFinite(g.thickness)||g.thickness!<.3||measurements.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>amountMax))throw Error('Invalid base layer')
    }
  }
  if(p.outfit.baseSuit&&(p.outfit.baseBottom||p.outfit.baseTop))throw Error('Conflicting base layers')
  return p
}
