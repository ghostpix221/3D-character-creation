import * as T from 'three'
// Lower resolution index buffers share immutable attributes with the render mesh.
// Only one geometry per draw is submitted; full resolution is restored for I/O.
const reduced=new WeakMap<T.BufferGeometry,T.BufferGeometry>()
export function setPreviewIndex(g:T.BufferGeometry,indices:number[]){
 if(!indices.length||!g.index||indices.length>.88*g.index.count)return
 const low=new T.BufferGeometry();for(const [key,attr]of Object.entries(g.attributes))low.setAttribute(key,attr)
 low.setIndex(indices);low.morphAttributes=g.morphAttributes;low.morphTargetsRelative=g.morphTargetsRelative;reduced.set(g,low)
 g.addEventListener('dispose',()=>{low.dispose();reduced.delete(g)})
}
export function preview(group:T.Object3D,render:()=>void,lightPlayback=false){
 const originals=new Map<T.Mesh,T.BufferGeometry>(),fine:T.Mesh[]=[]
 // On software renderers keep the animated hair locks but omit the subpixel
 // fibre pass during wide-shot playback. Never change the actual asset.
 if(lightPlayback)group.traverse(m=>{if(m instanceof T.Mesh&&m.visible&&m.name.endsWith(' · strands')){fine.push(m);m.visible=false}})
 // The generic coarse grid skips moving folds and sewn edges. Keep the
 // solver's actual panel topology during character playback, as in the lab.
 group.traverse(m=>{if(m instanceof T.Mesh&&!m.geometry.hasAttribute('fabricLoad')){const alternate=reduced.get(m.geometry);if(alternate){
   originals.set(m,m.geometry);m.geometry=alternate
 }}})
 try{render()}finally{for(const [m,src] of originals)m.geometry=src;for(const m of fine)m.visible=true}
}
