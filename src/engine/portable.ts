import * as THREE from 'three'
import {clamp,V} from './math'
import type {Rig} from './human'
import {normals} from './curves'

// Export a detached, metre-space scene. glTF applies joint globals rather than
// the parent transform of a skinned node. Do not re-parent the live render rig.
export function portable(r:Rig,clips:THREE.AnimationClip[],cloth?:WeakMap<THREE.BufferGeometry,Float32Array>){
 const scene=new THREE.Scene()
 const src=r.bones, order=[r.id.root,...src.map((_,i)=>i).filter(i=>i!==r.id.root)]
 const bones=order.map(i=>{const b=new THREE.Bone(); b.name=src[i].name; b.position.copy(src[i].position).multiplyScalar(r.scale);b.quaternion.copy(src[i].quaternion);return b})
 const index=new Uint16Array(src.length)
 order.forEach((id,j)=>index[id]=j)
 bones.forEach((b,i)=>{const parent=r.t.head.bones[order[i]][1];(parent?bones[index[r.id[parent]]]:scene).add(b)})
 const inverse=order.map(i=>new THREE.Matrix4().makeTranslation(r.rest[i].clone().multiplyScalar(-r.scale)))
 const skel=new THREE.Skeleton(bones,inverse)
 for(const clip of clips)for(const track of clip.tracks)if(track.name===r.root.name+'.position')for(let j=0;j<track.values.length;j++)track.values[j]*=r.scale
 const dir=new V(),norm=new V()
 r.group.traverse(mesh=>{
   if(!(mesh instanceof THREE.SkinnedMesh)||!mesh.visible)return
   const g=mesh.geometry.clone(),mat=mesh.material.clone(),attr=g.attributes
   g.deleteAttribute('fabricLoad')
   // Do not freeze a bent, simulated pose into every frame of a skeleton
   // clip. A pose-only export keeps the live drape and all attached trim.
   const fitted=clips.length?(mesh===r.body?r.tissue?.rest:cloth?.get(mesh.geometry)):undefined
   if(fitted){attr.position.array.set(fitted);if(mesh===r.body)normals(g,r.t.index);else g.computeVertexNormals()}
   for(const p of [attr.position,...g.morphAttributes.position||[]])for(let i=0;i<p.array.length;i++)p.array[i]*=r.scale
   const ids=attr.skinIndex.array,weights=attr.skinWeight.array
   for(let j=0;j<ids.length;j+=4){
     const table=new Map<number,number>()
     for(let k=j;k<j+4;k++)if(weights[k]>.000001){const b=index[ids[k]];table.set(b,(table.get(b)||0)+weights[k])}
     const list=[...table].sort((a,b)=>b[1]-a[1]);const sum=list.reduce((v,e)=>v+e[1],0)
     for(let k=0;k<4;k++){ids[j+k]=list[k]?.[0]||0;weights[j+k]=list[k]?list[k][1]/sum:!sum&&!k?1:0}
   }
   const color=attr.color?.array
   if(color)for(let k=0;k<color.length;k++)color[k]=clamp(color[k])
   if(mat.color)mat.color.setRGB(clamp(mat.color.r),clamp(mat.color.g),clamp(mat.color.b))
   for(let i=0;i<attr.normal.count;i++){
     dir.fromBufferAttribute(attr.normal,i);if(!(dir.lengthSq()>1e-10))dir.set(0,1,0);dir.normalize();attr.normal.setXYZ(i,dir.x,dir.y,dir.z)
   }
   if(mat.normalMap||mat.anisotropy){
    g.computeTangents();const tangent=attr.tangent
    for(let i=0;i<tangent.count;i++){
     norm.fromBufferAttribute(attr.normal,i);dir.fromBufferAttribute(tangent,i);dir.addScaledVector(norm,-norm.dot(dir))
     if(!(dir.lengthSq()>.00001))dir.set(0,Math.abs(norm.y)>.85?0:1,Math.abs(norm.y)>.85?1:0).cross(norm)
     dir.normalize();tangent.setXYZW(i,dir.x,dir.y,dir.z,tangent.getW(i)<0?-1:1)
    }
   }else if(!mat.map)g.deleteAttribute('uv')
   const m=new THREE.SkinnedMesh(g,mat);m.name=mesh.name;m.bind(skel,new THREE.Matrix4());m.userData={...mesh.parent?.userData,...mesh.userData}
   if(mesh.morphTargetInfluences)m.morphTargetInfluences=mesh.morphTargetInfluences.slice()
   scene.add(m)
 })
 scene.updateMatrixWorld(true);return scene
}
