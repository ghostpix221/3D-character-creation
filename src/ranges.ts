// Keep preset and saved dial values in their original units. One-sided
// amounts extend to 300; controls with a true left/right axis stay centred.
export const amountMax=300
export const bidirectional=new Set(['turn','tilt','look','lean','parting','hairline','eyeOuter','browAngle','eyebrows','corners','earAngle'])
// Keep the neutral pose at 50. Closing the eyelids is a fraction of the
// available aperture, not an offset that can go beyond contact.
export function bounds(key:string){
  if(bidirectional.has(key))return {min:-100,max:200,step:.5}
  if(key==='blink')return {min:0,max:100,step:.5}
  if(key==='weight')return {min:32,max:260,step:.1}
  if(key==='fat')return {min:3,max:75,step:.1}
  return {min:0,max:amountMax,step:1}
}
export const stature={min:115,max:310,limitMin:120,limitMax:345}
export const gaugeMax=(base:boolean)=>base?8.4:11.8
export const curveDefault=375
export const curveMax=600

// Signed morph travel in units of the old half-range. Continue with the
// same slope at 100, reaching three times the positive excursion at 300.
export function travel(value=50){
  const x=(value-50)/50
  return x<=1?x:1+4*(x-1)/(x+3)
}
export const axis=(name:string,v:number)=>bidirectional.has(name)?(v-50)/50:travel(v)
export const cutDelta=(value=50)=>50*travel(value)

// For quantities with a non-zero baseline (e.g. minimum strand length),
// continue the actual physical quantity, not just its slider coefficient.
export function triple(value:number,base:number,slope:number){
  const over=Math.max(0,(value-100)/(amountMax-100))
  return base+slope*value+2*base*over*over
}
// C1 continuation at a clearance boundary. Unlike a clamp, the last
// part of travel still changes the result. The stop is an asymptote.
export function soften(x:number,knee:number,stop:number){
  const d=x-knee,span=stop-knee
  return d*span<=0?x:knee+d/(1+d/span)
}
