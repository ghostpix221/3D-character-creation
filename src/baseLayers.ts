import type {Item, Project, Style} from './model'

export type UpperCut='cup'|'balcony'|'wrap'|'scoop'|'racer'|'square'|'v'|'crew'|'henley'|'thermal'|'raglan'
export type LowerCut='brief'|'hipster'|'short'|'boxer'|'trunk'|'cycle'|'thermal'
type Pattern={
  upper?:UpperCut; lower?:LowerCut; strap?:number; drop?:number; rise?:number; leg?:number
  band?:number; relaxed?:boolean; fly?:boolean; binding?:string; thread?:string
}
export type BaseDesign=Style & Pattern & {family:string;collection:string;line:'Women'|'Men'}
const cotton='Cotton essentials',athletic='Athletic basics',smooth='Seamless',lace='Lace detail',satin='Satin',warm='Thermal'
const swim='Swimwear',intimate='Lingerie',lounge='Sleepwear'
export const collections=[cotton,athletic,smooth,lace,satin,warm,swim,intimate,lounge]
export const sizes=['5XS','4XS','3XS','2XS','XS','S','M','L','XL','2XL','3XL','4XL','5XL','6XL','7XL','8XL','9XL','10XL','11XL']
// The draft is graded from the current character's own measured medium. Rise is
// relative to the natural waist, leg length is a fraction of the femur length.
function design(line:BaseDesign['line'],id:string,name:string,family:string,collection:string,fabric:string,color:string,pattern:Pattern):BaseDesign{
  const slot=pattern.upper?(pattern.lower?'baseSuit':'baseTop'):'baseBottom'
  return {id,name,line,slot,group:'Underwear',family,collection,fabric,color,...pattern}
}
const w='Women',m='Men',ivory='#eee7d9',ink='#252b38',lake='#507989',plum='#825f83',spruce='#275752',rose='#a65365',sand='#cb9a80',berry='#763648',gold='#d3b18b'
export const baseDesigns=[
  design(w,'daily-bra','Everyday bra','Bras',cotton,'Cotton',lake,{upper:'cup',strap:.132,drop:.765,band:.158,binding:'#365c70',thread:'#99b1bc'}),
  design(w,'daily-brief','Classic briefs','Briefs',cotton,'Cotton',lake,{lower:'brief',rise:.69,band:.134,binding:'#365c70',thread:'#99b1bc'}),
  design(w,'sport-bra','Racerback bra','Bras',athletic,'Performance',spruce,{upper:'racer',strap:.36,drop:1.04,band:.285,binding:'#142e31',thread:'#bed8ac'}),
  design(w,'sport-short','Studio shorts','Compression shorts',athletic,'Performance',spruce,{lower:'cycle',leg:.702,rise:1.07,band:.39,binding:'#142e31',thread:'#bed8ac'}),
  design(w,'soft-bralette','Rib bralette','Bralettes',cotton,'Rib knit',ivory,{upper:'scoop',strap:.231,drop:.928,band:.226,binding:'#d8cdbc'}),
  design(w,'rib-short','Rib boyshorts','Boyshorts',cotton,'Rib knit',ivory,{lower:'short',leg:.426,rise:.63,band:.213,binding:'#d8cdbc'}),
  design(w,'bond-bra','Seamless bra','Bras',smooth,'Microfiber',plum,{upper:'balcony',strap:.18,drop:.875,band:.13,binding:'#735475'}),
  design(w,'bond-brief','Seamless briefs','Briefs',smooth,'Microfiber',plum,{lower:'hipster',rise:.51,band:.11,binding:'#735475'}),
  design(w,'lace-bra','Lace bra','Bras',lace,'Lace',berry,{upper:'cup',strap:.115,drop:.824,band:.18,binding:'#a35d72',thread:'#deb1aa'}),
  design(w,'lace-brief','Lace briefs','Briefs',lace,'Microfiber',berry,{lower:'brief',rise:.83,band:.185,binding:'#a35d72',thread:'#deb1aa'}),
  design(w,'satin-cami','Satin camisole','Camisoles',satin,'Satin',rose,{upper:'v',strap:.096,drop:2.67,band:.093,binding:'#c78083',thread:'#efbcb3',relaxed:true}),
  design(w,'satin-short','Satin shorts','Boyshorts',satin,'Satin',rose,{lower:'boxer',leg:.53,rise:.61,band:.188,relaxed:true,binding:'#c78083',thread:'#efbcb3'}),
  design(w,'rib-body','Rib bodysuit','Bodysuits',cotton,'Rib knit','#986350',{upper:'scoop',strap:.34,lower:'brief',band:.119,binding:'#623e39'}),
  design(w,'satin-body','Satin bodysuit','Bodysuits',satin,'Satin','#2e405e',{upper:'cup',strap:.137,lower:'hipster',band:.122,binding:'#14253e',thread:'#bda175'}),
  design(w,'sculpt-body','Sculpt bodysuit','Shapewear',smooth,'Power knit','#493739',{upper:'square',strap:.323,lower:'cycle',leg:.591,band:.192,binding:'#34282a',thread:'#97756d'}),
  design(w,'sculpt-short','Shaping shorts','Shapewear',smooth,'Power knit','#92624c',{lower:'cycle',rise:1.46,leg:.75,band:.365,binding:'#7c5345',thread:'#c59577'}),
  design(w,'sculpt-brief','Contour briefs','Shapewear',smooth,'Power knit',sand,{lower:'brief',rise:1.33,band:.398,binding:'#af7f67'}),
  design(w,'cross-bra','Wrap bralette','Bralettes',lace,'Jersey','#244956',{upper:'wrap',strap:.249,drop:1.139,band:.27,binding:'#497480',thread:'#84a0a7'}),
  design(w,'floral-short','Lace boyshorts','Boyshorts',lace,'Lace','#244956',{lower:'short',leg:.408,rise:.611,band:.126,binding:'#497480',thread:'#84a0a7'}),
  design(w,'everyday-cami','Cotton cami','Camisoles',cotton,'Cotton','#c5c2a5',{upper:'square',strap:.17,drop:2.495,band:.095,binding:'#918e72'}),
  design(w,'lily-cami','Lace camisole','Camisoles',lace,'Silk','#705878',{upper:'v',strap:.136,drop:2.32,band:.179,binding:'#96759e',thread:'#c3aaca',relaxed:true}),
  design(w,'seam-cami','Seamless cami','Camisoles',smooth,'Microfiber','#6b738c',{upper:'scoop',strap:.28,drop:2.79,band:.086,binding:'#454f6a'}),
  design(w,'satin-bra','Satin bra','Bras',satin,'Satin','#245658',{upper:'balcony',strap:.099,drop:.735,band:.136,binding:'#133e44',thread:gold}),
  design(w,'satin-brief','Satin briefs','Briefs',satin,'Satin','#245658',{lower:'hipster',rise:.73,band:.118,binding:'#133e44',thread:gold}),
  design(w,'daily-body','Smooth body','Bodysuits',smooth,'Microfiber','#684562',{upper:'square',strap:.187,lower:'short',leg:.399,band:.09,binding:'#53304b'}),
  design(m,'cotton-vest','Rib undershirt','Undershirts',cotton,'Rib knit',ivory,{upper:'scoop',strap:.413,drop:2.79,band:.123,binding:'#ccc6bc'}),
  design(m,'cotton-brief','Cotton briefs','Briefs',cotton,'Cotton',ivory,{lower:'brief',rise:.686,band:.245,fly:true,binding:ink,thread:'#c1ccd6'}),
  design(m,'boxer-check','Woven boxers','Boxers',cotton,'Pinstripe','#7692b4',{lower:'boxer',rise:.768,leg:.627,band:.244,relaxed:true,fly:true,binding:'#445977',thread:'#ece8e0'}),
  design(m,'boxer-core','Boxer briefs','Boxer briefs',cotton,'Jersey','#343642',{lower:'trunk',rise:.71,leg:.528,band:.296,fly:true,binding:'#171822',thread:'#b3b5b9'}),
  design(m,'crew-base','Crew undershirt','Undershirts',cotton,'Cotton','#e6e6e1',{upper:'crew',drop:2.83,band:.157,binding:'#bfc1c2'}),
  design(m,'v-base','V-neck tee','Undershirts',cotton,'Jersey','#969b9f',{upper:'v',drop:2.98,band:.121,binding:'#626673'}),
  design(m,'training-top','Compression tee','Undershirts',athletic,'Performance','#2b3858',{upper:'raglan',drop:2.68,band:.161,binding:'#1a243d',thread:'#77cbc6'}),
  design(m,'training-short','Compression shorts','Compression shorts',athletic,'Performance','#2b3858',{lower:'cycle',rise:.854,leg:.814,band:.322,binding:'#1a243d',thread:'#77cbc6'}),
  design(m,'warm-top','Thermal crew','Thermals',warm,'Waffle knit','#875644',{upper:'thermal',drop:2.65,band:.242,binding:'#5f342a',thread:'#bf9480'}),
  design(m,'warm-bottom','Thermal pants','Thermals',warm,'Waffle knit','#875644',{lower:'thermal',rise:.847,band:.321,binding:'#5f342a',thread:'#bf9480',fly:true}),
  design(m,'henley','Thermal Henley','Thermals',warm,'Merino','#567067',{upper:'henley',drop:2.95,band:.284,binding:'#364d43',thread:'#92a798'}),
  design(m,'bond-vest','Seamless tank','Undershirts',smooth,'Microfiber','#525c78',{upper:'square',strap:.472,drop:2.57,band:.085,binding:'#404865'}),
  design(m,'bond-trunk','Seamless trunks','Boxer briefs',smooth,'Microfiber','#525c78',{lower:'trunk',rise:.56,leg:.438,band:.255,binding:'#404865'}),
  design(m,'silk-boxer','Satin boxers','Boxers',satin,'Satin','#4e334b',{lower:'boxer',rise:.706,leg:.569,band:.255,relaxed:true,binding:'#342031',thread:gold}),
  design(m,'dash-brief','Sport briefs','Briefs',athletic,'Performance','#6a3a3d',{lower:'hipster',rise:.624,band:.304,binding:'#302327',thread:'#e19b79'}),
  design(w,'reef-suit','Reef swimsuit','One-pieces',swim,'Microfiber','#176f78',{upper:'square',lower:'brief',strap:.217,drop:2.44,binding:'#f9ddae',thread:'#efba7c'}),
  design(w,'plunge-suit','Riviera suit','One-pieces',swim,'Microfiber','#20262f',{upper:'wrap',lower:'brief',strap:.156,drop:2.52,binding:ivory,thread:gold}),
  design(w,'lap-suit','Lap swimsuit','One-pieces',swim,'Power knit','#2956a4',{upper:'racer',lower:'hipster',strap:.361,drop:2.32,binding:'#71dce5',thread:ivory}),
  design(w,'wave-suit','Surf suit','One-pieces',swim,'Performance','#ec6449',{upper:'scoop',lower:'cycle',leg:.606,strap:.401,drop:2.54,binding:'#682d42',thread:'#f9cea1'}),
  design(w,'sail-top','Sail bikini','Bikini tops',swim,'Microfiber','#1f3854',{upper:'balcony',strap:.146,drop:.744,band:.137,binding:ivory}),
  design(w,'sail-bottom','Sail briefs','Bikini bottoms',swim,'Microfiber','#1f3854',{lower:'brief',rise:.858,band:.258,binding:ivory}),
  design(w,'bloom-top','Bloom bikini','Bikini tops',swim,'Microfiber','#c94167',{upper:'cup',strap:.11,drop:.755,band:.118,binding:'#ffd5a0'}),
  design(w,'bloom-bottom','Bloom briefs','Bikini bottoms',swim,'Microfiber','#c94167',{lower:'hipster',rise:.604,band:.134,binding:'#ffd5a0'}),
  design(w,'race-top','Tide tankini','Bikini tops',swim,'Performance','#373360',{upper:'racer',strap:.298,drop:1.69,band:.354,binding:'#c6f065'}),
  design(w,'race-bottom','Tide shorts','Bikini bottoms',swim,'Performance','#373360',{lower:'short',rise:.788,leg:.514,band:.226,binding:'#c6f065'}),
  design(w,'coral-top','Coral top','Bikini tops',swim,'Microfiber','#eb614d',{upper:'wrap',strap:.119,drop:.822,band:.161,binding:'#821f37',thread:'#ffbca2'}),
  design(w,'coral-bottom','Coral briefs','Bikini bottoms',swim,'Microfiber','#eb614d',{lower:'brief',rise:.578,band:.11,binding:'#821f37',thread:'#ffbca2'}),
  design(m,'jammer','Swim jammer','Swim trunks',swim,'Power knit','#212737',{lower:'cycle',leg:.919,rise:.617,band:.173,binding:'#48a3c9',thread:'#8ae1fa'}),
  design(m,'swim-trunk','Swim trunks','Swim trunks',swim,'Performance','#214e91',{lower:'trunk',leg:.509,rise:.563,band:.185,binding:'#91d9e6',thread:ivory}),
  design(m,'swim-brief','Swim briefs','Swim trunks',swim,'Microfiber','#943340',{lower:'brief',rise:.506,band:.129,binding:'#411e37',thread:'#ffae85'}),
  design(w,'onyx-cup','Onyx balconette','Bras',intimate,'Lace','#24212e',{upper:'balcony',strap:.106,drop:.863,band:.171,binding:'#473746',thread:'#ba9777'}),
  design(w,'onyx-brief','Onyx briefs','Briefs',intimate,'Lace','#24212e',{lower:'brief',rise:.834,band:.144,binding:'#473746',thread:'#ba9777'}),
  design(w,'pearl-bust','Pearl bustier','Bras',intimate,'Satin',ivory,{upper:'cup',strap:.136,drop:1.428,band:.219,binding:'#ceb29b',thread:'#b18470'}),
  design(w,'pearl-short','Pearl shorts','Boyshorts',intimate,'Satin',ivory,{lower:'short',rise:.82,leg:.46,band:.144,binding:'#ceb29b',thread:'#b18470'}),
  design(w,'mulberry-top','Silk longline','Bras',intimate,'Silk','#83243d',{upper:'cup',strap:.168,drop:1.094,band:.241,binding:'#381b2a',thread:'#c48172'}),
  design(w,'mulberry-brief','Silk briefs','Briefs',intimate,'Silk','#83243d',{lower:'hipster',rise:.674,band:.203,binding:'#381b2a',thread:'#c48172'}),
  design(w,'iris-wrap','Iris bralette','Bras',intimate,'Lace','#9381bc',{upper:'wrap',strap:.19,drop:.933,band:.136,binding:'#e4c6de',thread:'#735077'}),
  design(w,'iris-bottom','Iris briefs','Briefs',intimate,'Lace','#9381bc',{lower:'brief',rise:.712,band:.099,binding:'#e4c6de',thread:'#735077'}),
  design(w,'peony-body','Peony body','Bodysuits',intimate,'Lace','#c97287',{upper:'cup',lower:'brief',drop:2.5,strap:.114,binding:'#8f3d55',thread:'#efbac0'}),
  design(w,'lace-body','Noir bodysuit','Bodysuits',intimate,'Lace','#2d2530',{upper:'wrap',lower:'hipster',drop:2.41,strap:.185,binding:'#756173',thread:'#b49a83'}),
  design(w,'camisole','Champagne cami','Camisoles',lounge,'Silk','#ddb98f',{upper:'v',strap:.103,drop:2.623,relaxed:true,band:.171,binding:'#fff8e5',thread:ivory}),
  design(m,'silk-vest','Silk vest','Undershirts',lounge,'Silk','#3e5250',{upper:'square',strap:.464,drop:2.652,relaxed:true,band:.138,binding:'#b2a581'}),
  design(m,'silk-trunks','Silk shorts','Boxers',lounge,'Silk','#3e5250',{lower:'boxer',leg:.71,rise:.734,band:.279,fly:true,relaxed:true,binding:'#b2a581'})
]
export const patternBook:Record<string,BaseDesign>=Object.fromEntries(baseDesigns.map(d=>[d.id,d]))
export const pairings=[
 ['Sail bikini set','sail-top','sail-bottom'],['Bloom bikini set','bloom-top','bloom-bottom'],['Tide swim set','race-top','race-bottom'],['Coral bikini','coral-top','coral-bottom'],
 ['Onyx set','onyx-cup','onyx-brief'],['Pearl set','pearl-bust','pearl-short'],['Mulberry set','mulberry-top','mulberry-brief'],['Orchid set','iris-wrap','iris-bottom'],['Silk lounge','silk-vest','silk-trunks'],
 ['Everyday set','daily-bra','daily-brief'],['Studio set','sport-bra','sport-short'],['Seamless set','bond-bra','bond-brief'],['Cotton rib set','soft-bralette','rib-short'],['Lace set','lace-bra','lace-brief'],['Satin lounge set','satin-cami','satin-short'],['Wrap set','cross-bra','floral-short'],['Satin set','satin-bra','satin-brief'],
 ['Cotton set','cotton-vest','cotton-brief'],['Core set','crew-base','boxer-core'],['Training set','training-top','training-short'],['Thermal set','warm-top','warm-bottom'],['Seamless duo','bond-vest','bond-trunk']
].map(([name,a,b])=>({id:'set-'+a,name,parts:[patternBook[a],patternBook[b]]}))
export const cuts=[...new Set(baseDesigns.map(v=>v.family))]
export const textiles:Record<string,{mm:number;stretch:number;stiffness:number;rough:number}>= {
  Cotton:{mm:.9,stretch:.36,stiffness:.56,rough:.83},'Rib knit':{mm:1.3,stretch:.76,stiffness:.52,rough:.79},Jersey:{mm:.8,stretch:.7,stiffness:.44,rough:.64},
  Microfiber:{mm:.6,stretch:.87,stiffness:.48,rough:.52},Performance:{mm:.8,stretch:.92,stiffness:.7,rough:.47},'Power knit':{mm:1.1,stretch:.96,stiffness:.88,rough:.62},
  Lace:{mm:1.1,stretch:.48,stiffness:.43,rough:.68},Satin:{mm:.6,stretch:.15,stiffness:.31,rough:.24},Silk:{mm:.5,stretch:.21,stiffness:.22,rough:.33},
  Pinstripe:{mm:1,stretch:.18,stiffness:.6,rough:.81},'Waffle knit':{mm:2,stretch:.47,stiffness:.76,rough:.89},Merino:{mm:1.7,stretch:.59,stiffness:.61,rough:.93}
}
export const baseFabrics=Object.keys(textiles)
export function baseDefaults(d:BaseDesign){
  return {size:'M',thickness:textiles[d.fabric].mm,band:50,elastic:50,strap:50,rise:50,trim:d.binding,thread:d.thread??d.binding}
}
export const isBase=(k:string)=>['baseTop','baseBottom','baseSuit'].includes(k)
export const hasBase=(p:Project)=>Object.keys(p.outfit).some(isBase)
export function worn(p:Project){
  const g={...p.outfit}
  // Occluded slots stay in the project, not in the render/export mesh. A one-piece
  // may also be worn under a pair of trousers or under a shirt, like a real layer.
  if(p.baseView&&hasBase(p)){
    delete g.outer;delete g.dress
    if(g.baseTop||g.baseSuit)delete g.top
    if(g.baseBottom||g.baseSuit)delete g.bottom
  }else{
    if(g.top||g.outer||g.dress)delete g.baseTop
    if(g.bottom||g.dress)delete g.baseBottom
    if(g.dress||((g.top||g.outer)&&g.bottom))delete g.baseSuit
  }
  return g
}
export function equipBase(outfit:Project['outfit'],pieces:BaseDesign[],create:(id:string)=>Item){
  const next={...outfit}
  for(const d of pieces){
    if(d.slot==='baseSuit'){delete next.baseTop;delete next.baseBottom}else delete next.baseSuit
    if(next[d.slot]?.id!==d.id)next[d.slot]=create(d.id)
  }
  return next
}
