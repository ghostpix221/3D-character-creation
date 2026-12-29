import * as T from 'three'
import {C,cos,sin,clamp,rand,TAU,abs,bell,step} from './math'
import type { Item, Project } from '../model'
import {soften} from '../ranges'
const textures=new Map<string,T.Texture>()
export function texture(name:string,painter:(c:CanvasRenderingContext2D,s:number)=>void,size=256,color=true){
 const key=name+size;let tex=textures.get(key);if(tex)return tex
 const im=document.createElement('canvas');im.width=im.height=size;const ctx=im.getContext('2d')!;painter(ctx,size);tex=new T.CanvasTexture(im);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;if(color)tex.colorSpace=T.SRGBColorSpace;tex.name=name;textures.set(key,tex);return tex
}
export const skinMaps:T.Texture[]=[]
export async function loadMaps(){const loader=new T.TextureLoader();await Promise.all([0,1,2,3].map(async i=>{const m=await loader.loadAsync(`/data/tone${i}.webp`);m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;skinMaps[i]=m}))}
export function pixels(ctx:CanvasRenderingContext2D,n:number,paint:(x:number,y:number)=>number[]){const o=ctx.createImageData(n,n);for(let i=0;i<n*n;i++){const c=paint(i%n,Math.floor(i/n));for(let j=0;j<4;j++)o.data[i*4+j]=c[j]??255}ctx.putImageData(o,0,0)}
function normal(kind:string,amp:number){return texture('normal '+kind,(ctx,n)=>{const random=rand(28);pixels(ctx,n,(x,y)=>{const knit=kind==='Wool'||kind==='Cotton',f=kind==='Denim'?sin(TAU*(x+y)*.125):knit?sin(TAU*x/8+sin(TAU*y/8)):0;return [127+amp*(random()-.5+f*.6),127+amp*(random()-.5+cos(TAU*y/4)*.25),249]})},256,false)}
export function skinMaterial(p:Project){
 const dark=parseInt(p.skin.slice(1,3),16)<154,base=new C(dark?'#733c28':'#f7c8ac'),tint=new C(p.skin).multiplyScalar(.79);tint.r/=base.r;tint.g/=base.g;tint.b/=base.b
 const m=new T.MeshStandardMaterial({map:skinMaps[Number(p.male)+(dark?2:0)],color:tint,roughness:soften(.7-p.shape.glow*.0031,.29,.04),vertexColors:true,normalMap:normal('skin',55),normalScale:new T.Vector2(.1,.1).multiplyScalar(p.shape.pores*.023)})
 m.normalMap!.repeat.set(28,28);m.name='Skin • diffuse wrap';m.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`outgoingLight += diffuseColor.rgb * vec3(0.09,0.036,0.024) * (1.0 - max(0.0,dot(normal,normalize(vViewPosition))));\n#include <opaque_fragment>`)};return m
}
export const solid=(c:string|number,rough=.65,metal=0)=>new T.MeshStandardMaterial({color:c,roughness:rough,metalness:metal,vertexColors:true,side:T.DoubleSide})
export function textile(kind:string){return texture(kind+' weave',(ctx,n)=>{
 const random=rand(123),grain=kind==='Denim'?36:kind==='Leather'?11:kind==='Wool'?28:kind==='Silk'||kind==='Satin'?7:20
 const threads=Array.from({length:n},()=>random()-.5)
 pixels(ctx,n,(x,y)=>{const u=x/n*TAU,v=y/n*TAU;let l=234+grain*(random()-.5+threads[y]*.34+threads[x]*.24);let a=255
 switch(kind){case 'Denim':l+=13*sin(32*(u+v))+7*sin(v*64)+3*sin(4*u+sin(3*v));break;case 'Knitwear':l+=17*cos(u*22)+13*cos(v*38-2*sin(22*u));break;case 'Wool':l+=13*cos(u*24+1.9*cos(26*v));break;case 'Cotton':l+=7*sin(v*64)+7*cos(u*24);break;case 'Lace':{const lace=cos(6*u+2*sin(v*5))*cos(v*8)+.5*cos(12*v+2*cos(4*u));l-=55*(lace+.4);a=lace>.4?130:255;break}case 'Tulle':l-=30*abs(cos((u-v)*24)+cos((u+v)*24));a=l>211?140:255;break;case 'Chiffon':l-=13*sin(12*u+2*sin(4*v));break;default:l+=4*cos(u*64)}return [l,l,l,a]})
 })}
// Reach the full physical roughness interval on every textile, including
// already-matte wool. Preserve the preset value at 50 without a flat tail.
export function surfaceFinish(base:number,dial:number){
 const up=dial>=50,span=up?1-base:base-.045,t=up?(dial-50)/250:(50-dial)/50
 const rate=up?1.5:.3
 return base+(up?1:-1)*span*t/(t+(1-t)*span/rate)
}
export function fabric(g:Item,c=g.color){
 const f=g.fabric,rough=({Cotton:.82,Wool:.94,Denim:.77,Leather:.42,Satin:.25,Silk:.32,Lace:.65,Tulle:.69,Chiffon:.56,Jersey:.67,Knitwear:.89,Metal:.25}as Record<string,number>)[f]??.62
 const sheen=['Silk','Satin','Chiffon'].includes(f),mat=new T.MeshPhysicalMaterial({color:c,roughness:surfaceFinish(rough,g.roughness),side:T.DoubleSide,vertexColors:true,metalness:f==='Metal'?.75:0,sheen:sheen?.57:f==='Wool'?.36:.09,sheenRoughness:surfaceFinish(sheen?.31:.75,g.roughness),sheenColor:new C(c).lerp(new C('#fff8ed'),.13),map:f==='Metal'?null:textile(f),normalMap:f==='Metal'?null:normal(f,80),normalScale:new T.Vector2(.32,.32)})
 mat.name=f+' · '+g.name;return mat
}
export function irisTexture(p:Project){const r=p.shape.iris,q=p.shape.pupil;return texture('iris'+p.iris+r+':'+q,(ctx,s)=>{
 const random=rand(81),color=new C(p.iris).convertLinearToSRGB(),pupil=soften(.28+q*.0031,.633,.966);pixels(ctx,s,(x,y)=>{const u=(x/s-.5)*2,v=(y/s-.5)*2,rho=Math.hypot(u,v),a=Math.atan2(v,u),d=rho/(.36+r*.0025)
  const vein=.85+.21*cos(a*78+cos(a*52)+9*d)+.15*sin(121*a+15*d)+.09*sin(168*a+3*d)+random()*.13,shade=clamp(1+v*.55,.36,1.09),limb=step(.99,.78,d)*step(pupil-.03,pupil+.08,d),light=(.5+bell((d-.63)*3.7)*.67)*vein*limb
  const white=step(.97,1.04,d),edge=clamp(1-rho*.32)*shade;return [color.r,color.g,color.b].map((n,i)=>((11+n*260*light)*(1-white)+[238,228,223][i]*white*edge)*shade)
 })},512)}
