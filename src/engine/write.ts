import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { AnimationMixer, Box3, Mesh, Scene, SkinnedMesh,type BufferGeometry } from 'three'
import {animateClip,pose} from './animation'
import {clipFor} from './motionLibrary'
import type {Rig} from './human'
import {portable} from './portable'
export async function serialize(r:Rig,format:string,clips:string[],phase:number,cloth?:WeakMap<BufferGeometry,Float32Array>){
 const animations=clips.map(m=>animateClip(r,m,true));pose(r,r.p.motion,phase);r.group.updateMatrixWorld(true)
 const scene=portable(r,animations,cloth)
 if(clips.some(m=>clipFor.has(m))){
  const license=await fetch('/data/motions-license.txt')
  if(!license.ok)throw Error('Could not include motion license')
  scene.userData.motionLicense=await license.text()
 }
 const out=await new GLTFExporter().parseAsync(scene,{binary:format==='glb',animations,trs:true,onlyVisible:true,maxTextureSize:2048})
 scene.traverse(m=>{if(m instanceof Mesh){m.geometry.dispose();m.material.dispose()}});scene.clear()
 const data=out instanceof ArrayBuffer?out:JSON.stringify(out);const loader=new GLTFLoader(),read=await loader.parseAsync(data,'');const clean=new Scene();clean.add(read.scene);clean.updateMatrixWorld(true)
 let parts=0,bones=0,morphs=0;const mixer=new AnimationMixer(read.scene);for(const a of read.animations){const action=mixer.clipAction(a).play();mixer.setTime(a.duration*.32);clean.updateMatrixWorld(true);action.stop()}
 read.scene.traverse(m=>{if(m instanceof SkinnedMesh){parts++;bones=Math.max(bones,m.skeleton.bones.length);morphs+=m.morphTargetInfluences?.length||0
   const {skinWeight,skinIndex,position}=m.geometry.attributes
   if(!skinWeight||!skinIndex||!position||!m.skeleton.bones[0]?.isBone)throw Error('Missing rig data')
   for(let i=0;i<position.count;i++){
    const total=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i)
    if(!Number.isFinite(position.getX(i)+position.getY(i)+position.getZ(i)+total)||Math.abs(1-total)>.001)throw Error('Invalid vertex or skin influence')
   }
  }})
 clean.updateMatrixWorld(true);const bounds=new Box3().setFromObject(clean)
 // Include tall bodies, lifted shoes and raised hair in the metre-space check.
 const stature=(r.top-r.ground)*r.scale
 if(bones!==r.bones.length||!parts||!morphs||read.animations.length!==clips.length||!Number.isFinite(bounds.max.y)||bounds.max.y>Math.max(4,stature*2.1)||bounds.max.y<.4)throw Error('File did not pass the import check')
 read.scene.traverse(m=>{if(m instanceof Mesh){m.geometry.dispose();m.material.dispose();if(m instanceof SkinnedMesh)m.skeleton.dispose()}});clean.clear()
 const blob=new Blob([data],{type:typeof data==='string'?'model/gltf+json':'model/gltf-binary'});return {blob,info:`Verified ${format.toUpperCase()} · ${bones} bones, ${morphs} morphs, ${clips.length} motions`}
}
