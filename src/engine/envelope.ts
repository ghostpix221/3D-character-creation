import {V,PI,TAU,clamp,lerp,min,max,type Vec} from './math'

/** Broad-phase draft-space collision field. Rasterize sampled panels by azimuth
 * and elevation. This records their actual ease, fitting, darts and flares.
 * The rectangular lattice has a periodic seam; holes use the torso proxy. */
export class Envelope {
 readonly az=80; readonly levels=86; readonly inc=.085
 private radii=new Float32Array(this.az*this.levels)
 private norm=new V()
 constructor(private y0:number){}
 private angle(x:number,z:number){return ((Math.atan2(x,z)+PI)*this.az/TAU+this.az)%this.az}
 sample(v:Vec){const y=Math.round((v.y-this.y0)/this.inc);if(y<1||y>=this.levels-1)return
  const x=Math.round(this.angle(v.x,v.z)),r=Math.hypot(v.x,v.z)
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const index=(y+j)*this.az+(x+i+this.az)%this.az
   this.radii[index]=max(this.radii[index],r-.023*(i*i+j*j))
  }
 }
 intersect(v:Vec,margin:number){
  const y=(v.y-this.y0)/this.inc
  if(y<0||y>=this.levels-1)return v
  const a=this.angle(v.x,v.z),x=Math.floor(a),k=Math.floor(y),i=k*this.az+x,j=k*this.az+(x+1)%this.az
  const r0=lerp(this.radii[i],this.radii[j],a-x),r1=lerp(this.radii[i+this.az],this.radii[j+this.az],a-x)
  const lim=lerp(r0,r1,y-k)+margin,d=Math.sqrt(v.x*v.x+v.z*v.z)
  if(d>.14&&d<lim){const n=this.norm.set(v.x/d,0,v.z/d);v.addScaledVector(n,min(.19,clamp(lim-d)))}
  return v
 }
}
