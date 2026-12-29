export type BoneSpec=[string,string,number[]]
export type Header={n:number;nv:number;nf:number;nu:number;bones:BoneSpec[];targets:Record<string,number>;lids:number[][]}
export type Template={head:Header;pos:Float32Array;reg:Uint8Array;ids:Uint8Array;weights:Float32Array;occ:Float32Array;faces:Uint16Array;tex:Float32Array;index:Uint32Array;links:Uint16Array;deltas:Record<string,Int16Array>}
export function loadTemplate(){return new Promise<Template>((resolve,reject)=>{
 const worker=new Worker(new URL('./topology.worker.ts',import.meta.url),{type:'module'})
 worker.onmessage=e=>{worker.terminate();if(e.data.error)reject(new Error(e.data.error));else resolve(e.data)};worker.onerror=e=>{worker.terminate();reject(new Error(e.message))}
})}
