import type {Item} from './model'
import {amountMax} from './ranges'

export type Mechanics={
  mass:number;stretch:number;bend:number;shear:number;friction:number;damping:number;elasticity:number
}
export const qualities=['Auto','Fast','Balanced','High']
export const softSlots=['top','bottom','outer','dress','baseTop','baseBottom','baseSuit']
export const isCloth=(g?:Item)=>!!g&&softSlots.includes(g.slot)
export type Trial={motion:string;heat:boolean;slot:string}
export type LabControls={test:Trial|null;lab:(v:Trial|null,run?:boolean)=>void}

// Starting points for the virtual textiles, not manufacturer measurements.
// Surface density in g/m², gauge in mm; response controls are normalized.
function weave(mass:number,mm:number,stretch:number,bend:number,shear:number,friction:number,damping:number,elasticity:number){
  return {mass,mm,stretch,bend,shear,friction,damping,elasticity}
}
export const recipes:Record<string,ReturnType<typeof weave>>={
  Cotton:weave(155,.7,78,42,54,51,47,31),
  Denim:weave(402,1.2,94,82,86,68,64,15),
  Silk:weave(74,.3,75,13,28,17,23,22),
  Satin:weave(125,.5,85,29,42,14,35,17),
  Leather:weave(588,1.8,97,94,92,73,72,10),
  Wool:weave(321,2.2,71,66,65,78,78,51),
  Lace:weave(96,.8,57,36,26,64,39,53),
  Chiffon:weave(41,.2,69,6,16,23,17,24),
  Knitwear:weave(282,2.6,29,51,29,68,69,82),
  Tulle:weave(46,.4,58,56,24,47,26,33),
  Jersey:weave(181,.8,43,32,33,49,51,76),
  'Rib knit':weave(248,1.3,31,47,25,61,63,91),
  Microfiber:weave(121,.6,44,24,38,25,36,84),
  Performance:weave(187,.8,62,32,53,37,53,89),
  'Power knit':weave(265,1.1,74,50,66,53,58,96),
  Pinstripe:weave(158,1,82,48,61,47,45,26),
  'Waffle knit':weave(314,2,49,56,49,74,58,72),
  Merino:weave(211,1.7,51,43,42,69,73,68)
}
export const limits:Record<keyof Mechanics,[string,number,number]>={
  mass:['Mass',20,2210],stretch:['Stretch stiffness',0,amountMax],bend:['Bending stiffness',0,amountMax],shear:['Shear resistance',0,amountMax],friction:['Friction',0,amountMax],damping:['Damping',0,amountMax],elasticity:['Elasticity',0,amountMax]
}
export const mechanics=(g:Item)=>{
  const preset=recipes[g.fabric]??recipes.Cotton
  return {...preset,...g.cloth,mm:g.thickness??preset.mm}
}
export function materialChange(g:Item,fabric:string){
  const base=g.slot.startsWith('base')
  return {fabric,cloth:undefined,thickness:base?(fabric===g.fabric?g.thickness:Math.max(.3,recipes[fabric].mm)):undefined}
}
