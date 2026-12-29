import type {Rig} from './human'
import type {Dynamics} from './simulation'
import {Groom} from './groom'
import {puff,shortCut} from './cuts'
import {bangs,gathered,Parting} from './flow'
import {plaits} from './plaits'
import {step} from './math'

// Radius, turns per decimetre, retained length, bulk, density, roughness, stiffness.
export const curlProfiles=[
 [.003,.35,1,.76,.86,.43,.37],[.014,.49,1,.88,.92,.45,.39],[.029,.55,.98,1,.97,.46,.43],
 [.054,.65,.965,1.08,1,.48,.45],[.092,.77,.935,1.17,1.02,.5,.48],[.124,.94,.889,1.26,1.05,.52,.51],
 [.167,1.15,.814,1.32,1.12,.56,.54],[.124,1.67,.73,1.44,1.17,.6,.6],[.09,2.36,.655,1.52,1.23,.63,.64],
 [.063,3.1,.575,1.63,1.28,.65,.71],[.057,3.65,.493,1.74,1.35,.69,.78],[.042,4.85,.402,1.85,1.45,.72,.83]
]

export function grow(r:Rig,simulation:Dynamics,preview=false){
  const {style}=r.p.hair
  if(style==='None')return
  const g=new Groom(r,simulation,curlProfiles,preview)
  if(['Crop','Fade','Taper','Undercut','Blowout','Buzz'].includes(style))shortCut(g)
  else if(['Afro','Short afro','Coils'].includes(style))puff(g)
  else if(['Ponytail','Bun','Half-up'].includes(style))gathered(g)
  else if(['Braids','Twists','Locs','Cornrows'].includes(style))plaits(g)
  else{
    g.cover(d=>.012+.008*step(.212,.886,d.y)*g.volume)
    new Parting(g).drape()
    bangs(g);g.hairline()
    return g.finish()
  }
  if(style!=='Buzz'&&(style!=='Crop'||g.type>7)&&g.a.bangs>12)bangs(g)
  return g.finish()
}
