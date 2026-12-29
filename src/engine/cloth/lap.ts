import {clamp,lerp,max,min,TAU,step} from '../math'
import type {Rig} from '../human'
import type {ClothNet} from './panels'

const planes=32,slices=100
const xDir=Float32Array.from({length:planes},(_,j)=>Math.sin(TAU*j/planes))
const zDir=Float32Array.from({length:planes},(_,j)=>Math.cos(TAU*j/planes))

/** A closed skirt has an additional topological constraint: both legs must
 * stay inside its loops. Intersect the posed cage with sections transverse to
 * the lap, recording the support function of the convex hull of both legs.
 * Unlike a closest-point test, this also recovers a knee that moved all the
 * way through the cloth between samples. There is no attraction to the hull. */
export class LapBarrier {
  private hull=new Float32Array(planes*slices)
  private raw=new Float32Array(planes*slices)
  private scale:number;private garment:number[]=[]
  private right=1;private front=0;private c=1;private s=0;private strideGap=0
  private x=0;private y=0;private z=0
  constructor(private r:Rig,private net:ClothNet,private points:number[],private inv:Float32Array){
    // Preserve the normal slice pitch unless longer legs would run off
    // the contact grid. Both passes use the same fitted metres-to-row map.
    this.scale=min(67,(slices-28)/(-r.ground*r.scale+.045))
    for(let i=0;i<net.knots.length;i++)if(net.knots[i].skirt>0)this.garment.push(i)
  }
  raster(body:Float32Array){
    const {r,raw,hull,scale}=this,hip=r.root.matrixWorld.elements
    const len=Math.sqrt(hip[0]**2+hip[2]**2)
    this.x=hip[12];this.y=hip[13];this.z=hip[14]
    this.right=hip[0]/len;this.front=-hip[2]/len
    // The cutting plane leans with the femurs so its axis still traverses
    // both thigh and shin when seated. Suppress tilt for an ordinary stride.
    const l=r.b('lowerleg01_L').matrixWorld.elements,b=r.b('lowerleg01_R').matrixWorld.elements
    const reach=this.front*(l[12]+b[12]-2*this.x)+this.right*(l[14]+b[14]-2*this.z)
    const drop=2*this.y-l[13]-b[13]
    // During a stride the knees move in opposite directions. Their average
    // tilt misses this motion, especially between two coarse simulation rows.
    const split=this.front*(l[12]-b[12])+this.right*(l[14]-b[14])
    this.strideGap=.021*step(.058,.271,Math.abs(split))
    const angle=clamp(.535*Math.atan2(reach,max(.001,drop)),0,.86)*step(.18,.46,reach)
    this.c=Math.cos(angle);this.s=Math.sin(angle)
    raw.fill(-1)
    for(const k of this.points){
      const x=body[k]-this.x,y=body[k+1]-this.y,z=body[k+2]-this.z
      const side=this.right*x-this.front*z,forward=this.front*x+this.right*z
      const u=24+scale*(this.s*forward-this.c*y),v=this.s*y+this.c*forward
      const j=Math.round(u)
      if(j<2||j>=slices-2)continue
      for(let a=0;a<planes;a++){
        const h=xDir[a]*side+zDir[a]*v
        for(let i=j-2;i<=j+2;i++){
          const id=i*planes+a
          raw[id]=max(raw[id],h-.0044*(u-i)**2)
        }
      }
    }
    for(let i=planes;i<raw.length-planes;i++)hull[i]=.5*raw[i]+.25*(raw[i-planes]+raw[i+planes])
  }
  solve(p:Float32Array,gaps:Float32Array,full:boolean){
    const {hull,net,scale}=this
    for(const i of this.garment){
      if(!this.inv[i])continue
      const k=3*i,x=p[k]-this.x,y=p[k+1]-this.y,z=p[k+2]-this.z
      const side=this.right*x-this.front*z,forward=this.front*x+this.right*z
      const u=24+scale*(this.s*forward-this.c*y),v=this.s*y+this.c*forward
      if(u<2||u>=slices-2)continue
      // Reserve room for the pleat relief between coarse particles, where the
      // contact patch curves away sharply over a bent knee.
      const j=Math.floor(u),f=u-j,clearance=gaps[i]+.004+(.013*this.s+this.strideGap)*step(22,38,u)
      let d=-1,winner=0
      for(let a=0;a<planes;a++){
        const b=j*planes+a,n=xDir[a],m=zDir[a]
        const dist=n*side+m*v-lerp(hull[b],hull[b+planes],f)
        if(dist>=clearance){d=dist;break}
        // Stay on the original side of the loop even after a large pose jump.
        if(dist>d&&n*net.rest[k]+m*net.rest[k+2]>-.27){d=dist;winner=a}
      }
      if(d>=clearance)continue
      const delta=min(full?.084:.032,clearance-d)*step(0,.046,net.knots[i].skirt)
      const lateral=xDir[winner]*delta,lift=zDir[winner]*delta
      p[k]+=this.right*lateral+this.front*lift*this.c
      p[k+1]+=lift*this.s
      p[k+2]+=this.right*lift*this.c-this.front*lateral
    }
  }
}
