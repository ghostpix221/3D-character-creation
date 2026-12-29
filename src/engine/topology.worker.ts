import { gunzipSync } from 'fflate'
import type { Header, Template } from './template'
async function decode():Promise<Template>{
 const payload=await (await fetch('/data/form.bin')).arrayBuffer();const raw=gunzipSync(new Uint8Array(payload)), data=raw.buffer
 let at=4+new DataView(data).getUint32(0,true);const head:Header=JSON.parse(new TextDecoder().decode(raw.subarray(4,at)))
 const take=(bytes:number)=>{const offset=at;at+=(bytes+3)&~3;return offset}, u16=(n:number)=>new Uint16Array(data,take(n*2),n),u8=(n:number)=>new Uint8Array(data,take(n),n)
 const {n,nv,nf,nu}=head; const pos=new Float32Array(data,take(nv*12),nv*3),reg=u8(n),bone=u8(n*4),influence=u16(n*4),shade=u8(n),faces=u16(nf*4),uvFaces=u16(nf*4),uv=u16(nu*2)
 const deltas:Record<string,Int16Array>={};for(const [k,m]of Object.entries(head.targets))deltas[k]=new Int16Array(data,take(m*8),m*4)
 // Split UV seams while preserving the source indices for shared surface normals and subdivision.
 const map=new Map<number,number>(),links:number[]=[],tx:number[]=[],ids:number[]=[],weights:number[]=[],occ:number[]=[],idx:number[]=[]
 const vert=(corners:number[],key:number)=>{
   const cached=map.get(key);if(cached!==undefined)return cached
   const id=links.length/4;map.set(key,id);const mix=new Map<number,number>();let u=0,v=0,ao=0
   for(const k of corners){const vi=faces[k];u+=uv[uvFaces[k]*2];v+=uv[uvFaces[k]*2+1];ao+=shade[vi];for(let j=vi*4;j<vi*4+4;j++)if(influence[j])mix.set(bone[j],(mix.get(bone[j])||0)+influence[j])}
   for(let i=0;i<4;i++)links.push(faces[corners[i%corners.length]])
   const list=[...mix].sort((a,b)=>b[1]-a[1]).slice(0,4),sum=list.reduce((s,q)=>s+q[1],0)||1
   for(let j=0;j<4;j++){ids.push(list[j]?.[0]||0);weights.push((list[j]?.[1]||0)/sum)}
   occ.push(ao/255/corners.length);tx.push(u/65535/corners.length,v/65535/corners.length);return id
 }
 for(let i=0;i<nf*4;i+=4){const center=vert([i,i+1,i+2,i+3],-i-1);const corners=[],edges=[]
   for(let j=0;j<4;j++){
    const a=i+j,b=i+(j+1)%4,x=uvFaces[a],y=uvFaces[b];corners.push(vert([a],x));edges.push(vert([a,b],nu+1+Math.min(x,y)*nu+Math.max(x,y)))
   }
   for(let j=0;j<4;j++)idx.push(corners[j],edges[j],center,center,edges[(j+3)%4],corners[j])
 }
 return {head,pos,reg,faces,deltas,links:Uint16Array.from(links),ids:Uint8Array.from(ids),weights:Float32Array.from(weights),occ:Float32Array.from(occ),tex:Float32Array.from(tx),index:Uint32Array.from(idx)}
}
void decode().then(model=>{const buffers=[...new Set(Object.values(model).flatMap(t=>ArrayBuffer.isView(t)?[t.buffer]:[]))];(self as unknown as Worker).postMessage(model,buffers as ArrayBuffer[]) }).catch(err=>postMessage({error:String(err)}))
