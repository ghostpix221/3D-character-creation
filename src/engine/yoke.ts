import type {Rig} from './human'
import {abs,step,sideName,type Vec} from './math'

// A rigid spine attachment slips under the shoulder when the arm rotates.
// Sample the local distribution of the skin's influences and transfer it to
// both sides of the strap, its piping and the moving length adjuster.
export function strapWeights(r:Rig){
  const {t,id,h,shoulder,positions}=r
  const rows:{point:Vec;arm:number;neck:number;clavicle:number}[][]=Array.from({length:22},()=>[])
  const row=(y:number)=>Math.floor(9+6*(y-h))
  for(let i=0;i<t.links.length;i+=4){
    const point=positions[t.links[i]]
    if(point.y<h-1.33||point.y>h+1.45||point.x<.122||point.x>shoulder.x+.37||t.links[i]!==t.links[i+1])continue
    let arm=0,neck=0,clavicle=0
    for(let k=i;k<i+4;k++){
      const b=t.ids[k],w=t.weights[k]
      if(b===id.upperarm01_L||b===id.upperarm02_L)arm+=w
      if(b===id.neck01||b===id.neck02)neck+=w
      if(b===id.shoulder01_L||b===id.clavicle_L)clavicle+=w
    }
    rows[row(point.y)].push({point,arm,neck,clavicle})
  }
  return (q:Vec)=>{
    const x=abs(q.x),fade=step(h-1.08,h-.51,q.y)*step(.04,.39,x)
    if(!fade)return r.legBind(q)
    let arm=0,neck=0,clavicle=0,sum=0
    const y=row(q.y),side=sideName(q.x)
    for(let j=y-2;j<=y+2;j++)for(const sample of rows[j]??[]){
      const p=sample.point,d=(p.x-x)**2+(p.z-q.z)**2+(p.y-q.y)**2
      if(d>.4)continue
      const weight=1/(d+.018)**3
      arm+=sample.arm*weight;clavicle+=sample.clavicle*weight;neck+=sample.neck*weight;sum+=weight
    }
    const factor=fade/(sum+.0001)
    return [id.spine01,Math.max(0,1-(arm+neck+clavicle)*factor),id['clavicle'+side],clavicle*factor,
      id['upperarm01'+side],arm*factor,id.neck01,neck*factor]
  }
}
