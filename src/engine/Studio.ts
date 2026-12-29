import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import {characters,defaultProject, motions, zeroCam, type CameraState, type Project} from '../model'
import {loadTemplate,type Template} from './template'
import {V,clamp,cos,sin,PI,max,min,step,lerp} from './math'
import {loadMaps,skinMaterial,texture} from './materials'
import {Rig} from './human'
import {Wardrobe} from './wardrobe'
import {block,drafts,isSkirt} from '../fashion'
import {mannequin} from './mannequin'
import {face} from './details'
import {grow} from './hair'
import {loadKeratin} from './keratin'
import {pose,duration} from './animation'
import {loadMotions,clipFor,library} from './motionLibrary'
import {MotionMatch} from './motionMatch'
import {Dynamics} from './simulation'
import {loadJolt} from './jolt'
import type {Trial} from '../clothMaterial'
import type {Metrics} from './cloth'
import {preview} from './lod'
import {BodyCurves,curveKeys,type CurveInfo} from './curves'
export type SceneInfo={triangles:number;bones:number;curves?:CurveInfo}
export function assetDownload(blob:Blob,name:string){const href=URL.createObjectURL(blob),link=document.createElement('a');link.download=name;link.href=href;link.click();setTimeout(()=>URL.revokeObjectURL(href),30000)}
function disposeGroup(group:T.Object3D){group.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.LineSegments){o.geometry.dispose();o.material.dispose()}});group.removeFromParent()}
let start:Promise<[Template,void,void,void]>|null=null
// These two clips share their endpoints. Keep the settled folds, contact
// history and velocities when reversing from a fully seated or standing form.
const samePosture=(before:string,phase:number,after:string)=>
 (clipFor.get(before)?.id===106&&phase>=.61&&clipFor.get(after)?.id===147)||(clipFor.get(before)?.id===147&&phase>=.72&&clipFor.get(after)?.id===106)
export class Studio {
 readonly matcher=new MotionMatch()
 scene=new T.Scene();cam=new T.PerspectiveCamera(20,1,.018,58);renderer:T.WebGLRenderer
 ambient=new T.HemisphereLight(0xfff7f2,0xf2e1d9,1); key=new T.DirectionalLight(0xfff3e8,2);rim=new T.DirectionalLight(0xffedda,2);fill=new T.DirectionalLight(0xe9f0ff,.65)
 p:Project=defaultProject;camera:CameraState={...zeroCam};phase=.14;play=false;tool='Orbit';skeleton=false;frame=0;destroyed=false;needs=true;movingUntil=0
 helper?:T.SkeletonHelper;grid=new T.Group();floor=new T.Group();contact:T.Mesh[]=[];rig?:Rig;dyn?:Dynamics;template?:Template;last=0;shadow:boolean=true;observer:ResizeObserver;env:T.WebGLRenderTarget;pending=false;error='';ratio=1
 private retiring:T.Object3D[]=[];private software=false
 private joltRequested=false;private colliders=false
 private dragJiggle=false
 private curves?:BodyCurves;private triangles=0;private fitting=false
 private grooming=false;private hairView='';private hairBounds?:T.Box3
 private test:Trial|null=null;private settleFor=0;private stepNext=false;private lastReport=0
 savedView?:{camera:CameraState;phase:number}
 onPlayback=(active:boolean)=>{void active};onFabric=(stats?:Metrics)=>{void stats}
 onPhase=(v:number)=>{void v};onCamera=(cam:CameraState)=>{void cam};onReady=(v:SceneInfo)=>{void v};onError=(s:string)=>{void s};onPause=()=>{return}
 constructor(public canvas:HTMLCanvasElement,project:Project){this.p=project;this.camera={...project.camera};this.phase=project.phase
  const renderer=this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:true});renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.09
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');this.software=!!info&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  this.scene.add(this.ambient,this.key,this.rim,this.fill,this.floor,this.grid);this.key.position.set(-2.5,4.5,3);this.rim.position.set(1.5,2.8,-2.5);this.fill.position.set(2,1.88,3.8);this.key.target.position.y=1;this.scene.add(this.key.target);this.key.castShadow=true;this.key.shadow.mapSize.set(1536,1536);Object.assign(this.key.shadow.camera,{top:1.26,bottom:-1.26,left:-1.26,right:1.26,near:.4,far:9});this.key.shadow.normalBias=.006;this.key.shadow.bias=-.00026;this.key.shadow.radius=3.2
  const studio=new RoomEnvironment(),gen=new T.PMREMGenerator(renderer);this.env=gen.fromScene(studio,.04,.1,100,{size:64});this.scene.environment=this.env.texture;this.scene.environmentIntensity=.37;studio.dispose();gen.dispose()
  this.key.shadow.mapSize.setScalar(this.software?768:1536);this.key.shadow.autoUpdate=false;this.key.shadow.needsUpdate=true
  const plane=new T.Mesh(new T.PlaneGeometry(12,12),new T.ShadowMaterial({color:'#252730',transparent:true,opacity:.185,depthWrite:false}));plane.rotation.x=-PI/2;plane.receiveShadow=true;this.floor.add(plane)
  plane.material.onBeforeCompile=s=>{s.vertexShader='varying vec2 vPlane;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPlane = position.xy;');s.fragmentShader='varying vec2 vPlane;\n'+s.fragmentShader.replace('#include <tonemapping_fragment>','gl_FragColor.a *= 1.-smoothstep(.12,1.14,length(vPlane));\n#include <tonemapping_fragment>')}
  const blob=texture('soft floor',(ctx,s)=>{const g=ctx.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2);g.addColorStop(0,'rgba(6,5,8,1)');g.addColorStop(.47,'rgba(12,10,15,.52)');g.addColorStop(1,'rgba(12,10,15,0)');ctx.fillStyle=g;ctx.fillRect(0,0,s,s)})
  for(let i=0;i<3;i++){const b=new T.Mesh(new T.PlaneGeometry(i?.29:1.56,i?.54:.78),new T.MeshBasicMaterial({map:blob,transparent:true,opacity:i?.47:.23,depthWrite:false}));b.rotation.x=-PI/2;this.contact.push(b);this.floor.add(b)}
  const grid=new T.GridHelper(32,128,0x55585d,0x55585d);grid.position.y=-.003;grid.material.transparent=true;grid.material.opacity=.24;grid.material.depthWrite=false;grid.material.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','diffuseColor.a *= 1.0-smoothstep(5.0,9.0,gl_FragCoord.z/gl_FragCoord.w);\n#include <opaque_fragment>')};this.grid.add(grid)
  this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(canvas);this.resize();this.lighting()
  if(!start)start=Promise.all([loadTemplate(),loadMaps(),loadKeratin(),loadMotions()]);void start.then(([t])=>{if(this.destroyed)return;this.template=t;this.pending=true;this.request()}).catch(e=>this.fail(e))
 }
 fail(e:unknown){console.error(e);this.error=String(e);this.onError(this.error)}
 resize(){const w=max(1,this.canvas.clientWidth),h=max(1,this.canvas.clientHeight);this.ratio=min(2,max(1.35,window.devicePixelRatio));this.renderer.setPixelRatio(this.ratio);this.renderer.setSize(w,h,false);this.cam.aspect=w/h;this.cam.updateProjectionMatrix();this.request()}
 lighting(){const {light,intensity,grid}=this.p;this.grid.visible=grid;const cool=light==='Cool rim',warm=light==='Golden hour',day=light==='Soft daylight';this.key.color.set(warm?0xffc588:cool?0xe2eeff:0xffeedc);this.key.intensity=day?1.45:2.27;this.rim.color.set(cool?0x8bbfff:0xffeadb);this.rim.intensity=cool||warm?3.78:2.19;this.ambient.intensity=day?1.63:light==='Graphite'?.66:1.04;this.fill.intensity=day?.99:.57;this.renderer.toneMappingExposure=intensity*.0103}
 session(p:Project,play:boolean,tool:string,xray:boolean,test:Trial|null=null){
  const replay=play&&!this.play&&!this.test&&!test&&p.motion===this.p.motion&&this.phase===1&&clipFor.get(p.motion)?.loop===false
  this.tool=tool;if(play&&!this.play)this.last=performance.now();this.play=play;this.boneView(xray)
  const previous=this.test,swap=previous?.slot!==test?.slot||!!test&&p.outfit[test.slot]?.id!==this.p.outfit[test.slot]?.id
  if(!previous&&test)this.savedView={camera:this.getCamera(),phase:this.phase}
  this.test=test
  if(swap){this.pending=true;this.stepNext=false;this.settleFor=0}
  this.update(p)
  if(replay)this.seek(0)
  if(test){
   if(swap||previous?.motion!==test.motion){
    const match=!swap&&previous&&this.rig&&!this.pending&&p.matching!==false&&test.motion!=='Still'
    const clip=clipFor.get(test.motion)
    if(match){
     this.matcher.begin(this.rig!,previous.motion,this.phase,false)
     if(!clipFor.has(previous.motion)||!clip)this.focus('Garment')
    }
    else if(swap||!previous||!samePosture(previous.motion,this.phase,test.motion)){
     this.matcher.reset();this.dyn?.reset();this.focus('Garment');this.onFabric()
    }
    this.phase=match&&clip?this.matcher.pick(clip).phase:0;this.onPhase(this.phase)
   }
   if(this.dyn)this.dyn.cloth.display.value=+test.heat
  }else if(previous&&this.savedView){
   this.phase=this.savedView.phase;this.onPhase(this.phase);this.setCamera(this.savedView.camera);this.savedView=undefined
  }
 }
 private sample():Project{
  const {test,p}=this
  if(!test)return p
  return {...p,physics:true,outfit:{[test.slot]:p.outfit[test.slot]},motion:test.motion,mirrored:false,pose:{...p.pose,arms:max(49,p.pose.arms)},hair:{...p.hair,style:'None'}}
 }
 // The character can hold a pose while its outfit keeps moving. The lab has
 // its own explicit play/pause and single-step controls, so never auto-run it.
 private wakeOutfit(seconds=1.25){this.settleFor=!this.test&&this.p.physics?seconds:0}
 resetDrape(){this.stepNext=false;this.scrub(0);this.onFabric()}
 nextDrape(){this.play=false;this.onPause();this.stepNext=true;this.request()}
 showColliders(value:boolean){this.colliders=value;this.request()}
 setDragJiggle(active:boolean){this.dragJiggle=active}
 impulse(){
  const t=this.rig?.tissue
  if(t?.booboink)t.booboink.impulse();else t?.jolt?.impulse()
  this.wakeOutfit(t?.booboink?4:1.25);this.request()
 }
 grip(x:number,y:number){
  const pair=this.rig?.tissue?.booboink
  if(!pair||!this.dragJiggle||this.tool!=='Orbit')return
  const pull=pair.grip(this.cam,this.canvas.getBoundingClientRect(),x,y)
  if(pull)return (dx:number,dy:number)=>{
   if(!this.dragJiggle||this.rig?.tissue?.booboink!==pair)return
   pull(dx,dy);this.wakeOutfit(4);this.request()
  }
 }
 gust(){
  if(!this.test&&!this.p.physics)return
  this.dyn?.cloth.gust()
  if(this.test)this.onPlayback(true);else this.wakeOutfit(1.9)
  this.request()
 }
 selectMotion(motion:string){
  const clip=clipFor.get(motion),same=this.p.motion===motion&&!this.p.mirrored
  const phase=clip?(!same&&this.p.matching!==false?this.matcher.pick(clip).phase:0):motion==='Crouch'?.5:motion==='Jump'?0:.14
  if(same){this.seek(phase);this.request()}
  return {motion,phase,mirrored:false}
 }
 private seek(phase:number,previous=this.p.motion,mirrored=!!this.p.mirrored){
  // Preserve velocities and moving contacts across neighbouring timeline
  // samples. A cut or a large seek would instead teleport the colliders.
  const motion=this.p.motion,change=previous!==motion||mirrored!==!!this.p.mirrored
  if(change&&this.rig&&!this.test&&this.play&&!this.pending&&this.p.matching!==false){
   this.matcher.begin(this.rig,previous,this.phase,mirrored)
  }else{
   this.matcher.reset()
   const jump=change||Math.abs(phase-this.phase)*duration[motion]>.12
   if(this.test||jump&&!samePosture(previous,this.phase,motion))this.dyn?.reset()
  }
  this.phase=phase;this.onPhase(phase);this.wakeOutfit()
 }
 scrub(phase:number){this.onPause();this.play=false;this.seek(phase);this.request()}
 finishCurveGesture(){
  if(this.grooming){this.grooming=false;this.pending=true;this.request()}
  if(this.fitting){this.fitting=false;this.request()}
 }
 update(p:Project){const old=this.p;this.p=p
  if(!this.joltRequested&&p.physics&&p.tissue.enabled&&!p.tissue.booboink&&p.tissue.jolt!==false){
   this.joltRequested=true
   void loadJolt().then(()=>{if(!this.destroyed&&this.rig){this.wakeOutfit();this.request()}})
  }
  const hair=p.hair,prevHair=old.hair
  const regrow=hair!==prevHair&&(hair.style!==prevHair.style||hair.type!==prevHair.type||hair.root!==prevHair.root||hair.mid!==prevHair.mid||hair.tip!==prevHair.tip||
   Object.keys({...prevHair.values,...hair.values}).some(k=>!['gravity','bending','damping'].includes(k)&&hair.values[k]!==prevHair.values[k]))
  const changed=p.shape===old.shape?[]:[...new Set([...Object.keys(p.shape),...Object.keys(old.shape)])].filter(k=>p.shape[k]!==old.shape[k])
  const piecesChanged=p.outfit!==old.outfit
  // Material coefficients and motion amplitude can change on the live solver.
  const cutChanged=piecesChanged&&[...new Set([...Object.keys(p.outfit),...Object.keys(old.outfit)])].some(slot=>{
   const g=p.outfit[slot],prev=old.outfit[slot]
   if(!g||!prev)return true
   return g!==prev&&[...new Set([...Object.keys(g),...Object.keys(prev)])].some(k=>k!=='cloth'&&k!=='motion'&&(k!=='thickness'||slot.startsWith('base'))&&g[k as keyof typeof g]!==prev[k as keyof typeof g])
  })
  const fitted=(k:string)=>k==='bust'||curveKeys.has(k)
  if(changed.some(k=>!fitted(k)&&!['blink','pout','smile','squint','surprise','frown'].includes(k))||regrow||cutChanged||p.baseView!==old.baseView||p.male!==old.male||p.iris!==old.iris||p.skin!==old.skin){
   this.pending=true
   if(!this.test&&document.querySelector('.inspector input[type=range]:active')){
    this.movingUntil=performance.now()+170;this.grooming=true
   }
  }
  else if(changed.some(fitted)){
   this.curves?.set(p.shape,changed.includes('curveProfile')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
   this.fitting=!!document.querySelector('.inspector input[type=range]:active')
  }
  if(!this.test&&(p.phase!==old.phase||p.motion!==old.motion||!!p.mirrored!==!!old.mirrored))this.seek(p.motion===old.motion&&p.phase===old.phase?this.phase:p.phase,old.motion,!!old.mirrored)
  if(p.tissue!==old.tissue)this.wakeOutfit()
  if(p.pose!==old.pose||p.quality!==old.quality||p.physics!==old.physics){
   if(this.test||p.quality!==old.quality||p.physics!==old.physics||Object.keys(p.pose).some(k=>Math.abs(p.pose[k]-old.pose[k])>18))this.dyn?.reset()
   this.wakeOutfit();this.onFabric()
  }
  if(this.rig)this.rig.p=this.sample()
  if(piecesChanged&&!this.pending){this.dyn?.cloth.update();this.wakeOutfit()}
  this.lighting();this.request()
 }
 build(){if(!this.template)return;this.pending=false
  this.matcher.reset()
  if(this.rig){this.rig.tissue?.restore();this.rig.group.removeFromParent();this.retiring.push(this.rig.group);this.rig.skeleton.dispose()}
  if(this.helper)disposeGroup(this.helper)
  const rig=new Rig(this.template,this.sample()),dyn=new Dynamics(rig,!!this.test);this.rig=rig;this.dyn=dyn;const wardrobe=new Wardrobe(rig,dyn,!!this.test)
  dyn.cloth.software=this.software;dyn.cloth.display.value=Number(!!this.test?.heat)
  if(this.test){mannequin(wardrobe);this.onFabric()}
  else{rig.skin(skinMaterial(this.p),wardrobe.mask);face(rig);this.hairBounds=grow(rig,dyn,this.grooming)}
  rig.group.scale.setScalar(rig.scale);this.scene.add(rig.group)
  this.helper=new T.SkeletonHelper(rig.root);this.helper.material=new T.LineBasicMaterial({color:'#ff784c',depthTest:false,transparent:true,opacity:.9});this.helper.renderOrder=99;this.helper.visible=this.skeleton;this.scene.add(this.helper)
  let triangles=0;rig.group.traverse(m=>{if(m instanceof T.Mesh)triangles+=(m.geometry.index?.count||m.geometry.attributes.position.count)/3});this.triangles=Math.round(triangles)
  this.curves=new BodyCurves(rig,dyn,wardrobe.tailor);this.refit(Infinity);this.needs=true
  if(this.hairView&&!this.test)this.focus(this.hairView)
 }
 private refit(time:number){if(this.curves?.dirty&&this.rig){
  this.onReady({triangles:this.triangles,bones:this.rig.bones.length,curves:this.curves.apply(time)})
  if(!this.curves.dirty)this.wakeOutfit()
 }}
 boneView(show:boolean){this.skeleton=show;if(this.helper)this.helper.visible=show;this.request()}
 getCamera(){return {...this.camera}}
 setCamera(c:CameraState){this.hairView='';this.camera={...c};this.onCamera(this.getCamera());this.request()}
 focus(area:string){
  if(area==='Physics'){this.setCamera({...zeroCam,zoom:.91,y:.515});return}
  if(area==='Footwear'&&this.rig){
   const shoes=this.rig.group.getObjectByName('Wardrobe')?.children.find(o=>o.userData.slot==='shoes')
   if(shoes){
    const bounds=new T.Box3().setFromObject(shoes,true),center=bounds.getCenter(new V()),size=bounds.getSize(new V())
    const h=this.p.shape.height*.01,yaw=1.034,span=cos(yaw)*size.x+sin(yaw)*size.z
    const zoom=clamp((h+.064)*1.225*min(.91*this.cam.aspect/span,.618/(size.y+.215*size.z)),1,5.15)
    this.setCamera({x:center.x,y:(center.y+.019)/h,z:center.z,pitch:.216,yaw,zoom});return
   }
  }
  if(area==='Garment'&&this.test){
    const {slot,motion}=this.test,g=this.p.outfit[slot],legs=slot==='bottom'||slot==='baseBottom'
    const id=block(g.id),longSkirt=isSkirt(g.id)&&(drafts[g.id]?.drop??0)>5.1
    const short=legs&&!['denim','trousers','sport','warm-bottom'].includes(id)&&!longSkirt
    const dress=slot==='dress',one=slot==='baseSuit',staticPose=['Still','Idle','Turn'].includes(motion)
    const wide=slot==='outer'||['shirt','knit','hood','blouse','warm-top','henley'].includes(id)||(drafts[g.id]?.sleeve??0)>.5
    const arms=motion==='Arm swing'&&!legs&&!dress
    const y=staticPose?(legs?(short?.509:.329):dress?.498:one?.603:slot==='outer'?.61:.677):arms?.72:.462
    const zoom=staticPose?(legs?(short?2.39:1.5):dress?(longSkirt?1.189:1.404):one?1.85:wide?1.84:2.23):motion==='Jump'?.95:arms?1.61:1.119
    this.setCamera({...zeroCam,zoom:zoom*min(1,this.cam.aspect/(arms?1.04:wide?1.01:.813)),y:motion==='Jump'?.533:y,pitch:.056,yaw:arms?.61:.325});return
  }
  if(area.startsWith('Hair ')){
   const view=area.slice(5),close=view==='Close-up',side=view==='Side',rear=view==='Rear'
   const large=['Bun','Afro','Blowout'].includes(this.p.hair.style),wide=this.p.hair.style==='Afro'
   const r=this.rig,center=new V(),height=this.p.shape.height*.01
   if(r){
    // Frame the posed skull, not the bind-pose centreline. The difference is
    // especially noticeable on a narrow screen or with off-axis idle poses.
    pose(r,this.p.motion,this.phase)
    center.set(0,r.skull.y,r.skull.z).sub(r.rest[r.id.head]).applyMatrix4(r.b('head').matrixWorld)
   }else center.y=.941*height
   const narrow=min(1,this.cam.aspect/(wide?.926:.746)),zoom=close?8.16*min(1,this.cam.aspect/.645):(side||rear?3.89:4.59)*(large?.835:1)*narrow
   const y=center.y/height+(close?.023:rear||side?-.047:large?-.012:-.018)
   const frame={...zeroCam,x:center.x*(close?1:.831),z:center.z-(side?.021:0),y,yaw:side?PI/2:rear?PI:close?.338:0,pitch:close?.371:0,zoom}
   // Follow a growing silhouette, but never override an artist's custom
   // pan, zoom or close-up. The bounding box includes the free strand ends.
   const b=this.hairBounds,a=this.p.hair.values
   if(b&&r&&!close){
    const follow=step(57,104,max(a.length,a.volume,a.curl,a.wave))
    const size=b.getSize(new V()).multiplyScalar(r.scale)
    const span=max(size.y,(side?size.z:size.x)/this.cam.aspect)
    const fit=min(zoom,(height+.064)*.955/(span+.047))
    const bottom=max(0,center.y+(b.min.y-r.skull.y)*r.scale)
    const top=center.y+(b.max.y-r.skull.y)*r.scale
    frame.zoom=lerp(zoom,fit,follow)
    frame.y=lerp(y,(bottom+top)*.5/height-.022/fit,follow)
    if(side)frame.z+=follow*((b.max.z+b.min.z)*.5-r.skull.z)*r.scale
   }
   this.setCamera(frame);this.hairView=area;return
  }
  const framing:Record<string,number[]>={Breasts:[.69,.724,2.04],Buttocks:[2.38,.523,1.94],'Waist & hips':[.13,.574,1.82],Thighs:[.39,.423,1.83]}
  if(framing[area]){const [yaw,y,zoom]=framing[area];this.setCamera({...zeroCam,yaw,y,zoom,pitch:.035});return}
  const head=area==='Head',bust=area==='Bust';this.setCamera({...zeroCam,yaw:head||bust?.012:zeroCam.yaw,pitch:head||bust?.015:zeroCam.pitch,y:head?.92:bust?.803:.51,zoom:head?3.98:bust?2.22:1})
 }
 orient(v:string){if(v==='Perspective')this.setCamera({...this.camera,yaw:zeroCam.yaw,pitch:zeroCam.pitch});else this.setCamera({...this.camera,yaw:({Front:0,Right:PI/2,Left:-PI/2,Rear:PI,Top:0}as Record<string,number>)[v]??0,pitch:v==='Top'?PI/2-.01:0})}
 move(dx:number,dy:number,mode:string){const c=this.getCamera();if(mode==='Pan'){const scale=this.p.shape.height*.012/max(100,this.canvas.clientHeight)/c.zoom;c.x-=scale*dx*cos(c.yaw);c.z+=scale*dx*sin(c.yaw);c.y+=scale*dy/(this.p.shape.height*.01)}else if(mode==='Zoom')c.zoom=clamp(c.zoom*Math.exp(-dy*.007),.46,10);else{c.yaw-=dx*.008;c.pitch=clamp(c.pitch+dy*.007,-1.38,1.52)}this.movingUntil=performance.now()+170;this.setCamera(c)}
 place(){const c=this.camera,r=this.rig!,h=(r.top-r.ground)*r.scale,z=c.zoom
  // Keep a reference frame for stature edits instead of auto-zooming away the difference.
  const margin=clamp((characters[this.p.base].height*.01-h)*.81,-h*.033,h*.13)*clamp(3-2*z)
  const heel=(drafts[r.p.outfit.shoes?.id]?.heel??0)*r.scale*clamp(3-2*z)
  // Keep the whole action in the full-body view. Account for high jumps,
  // lateral reach and the current orbit, without changing the saved camera.
  const [x,top,depth,radius]=this.matcher.reach(r.p.motion),auto=step(1.55,1.05,z)
  const extension=max(0,-r.ground/(r.top-r.ground)-.536)
  const headroom=(max(0,(top-102)*.01)+step(102,112,top)*extension)*auto
  const width=min(radius,x*Math.abs(cos(c.yaw))+depth*Math.abs(sin(c.yaw)))*.0179
  const fit=max(1+headroom,.502/this.cam.aspect,auto*width/this.cam.aspect)
  const target=new V(c.x,(h+heel)*c.y+margin*.3+h*.48*headroom,c.z),dist=(h+heel+margin+.064)*1.225/(2*Math.tan(PI/18)*z)*fit
  this.cam.position.set(sin(c.yaw)*cos(c.pitch),sin(c.pitch),cos(c.yaw)*cos(c.pitch)).multiplyScalar(dist).add(target);this.cam.lookAt(target)
  this.cam.setViewOffset(1000*this.cam.aspect,1000,0,24,1000*this.cam.aspect,1000)
 }
 request(){this.needs=true;if(!this.frame&&!this.destroyed)this.frame=requestAnimationFrame(this.paint)}
 advance(dt:number,run:boolean){
  const r=this.rig!,motion=this.test?.motion??this.p.motion
  if(run&&motion!=='Still'){
    const v=this.phase+dt/duration[motion]
    this.phase=clipFor.get(motion)?.loop===false?min(1,v):v%1;this.onPhase(this.phase)
  }
  const forward=this.matcher.apply(r,motion,this.phase,run?dt:0,!!r.p.mirrored)
  if(this.curves?.dirty||this.fitting)return
  const dyn=this.dyn!
  if(run){
   dyn.tick(dt,forward);this.settleFor=0
   if(!this.test&&this.phase===1){this.play=false;this.onPause();this.wakeOutfit()}
   return
  }
  // Draw the actual drop and follow-through, rather than solving multiple
  // frames offscreen and displaying just the last frozen mesh.
  if(this.settleFor>0){
   const h=clamp(dt,1/120,1/15)
   dyn.stepBody(h)
   const m=dyn.cloth.solver?.metrics
   const quiet=(m?.speed??0)<.014&&(r.tissue?.speed??0)<.003
   this.settleFor=this.settleFor<1&&quiet?0:max(0,this.settleFor-h)
  }
  dyn.drapeTips()
 }
 paint=(time:number)=>{this.frame=0;if(this.destroyed||!this.template)return;try{
  if(this.pending||!this.rig)this.build();this.refit(time);const r=this.rig!
  const moving=this.play&&clipFor.has(r.p.motion),dt=clamp((time-this.last)/1000,0,moving?.105:.064);this.last=time
  // A delayed display frame may span several capture samples. Advance in
  // bounded increments so cloth and body contacts don't skip the interval.
  const elapsed=this.stepNext?1/30:min(moving?.16:.066,dt*this.p.speed),steps=max(1,Math.ceil(elapsed*15))
  for(let i=0;i<steps;i++)this.advance(elapsed/steps,this.play||this.stepNext)
  this.stepNext=false;this.place()
  r.tissue?.jolt?.show(this.scene,this.colliders)
  if(this.test&&(time-this.lastReport>174||!this.play)){this.lastReport=time;const m=this.dyn?.cloth.solver?.metrics;this.onFabric(m&&{...m})}
  const animate=this.play||this.curves?.dirty||time<this.movingUntil||this.settleFor>0&&!this.fitting,anim=animate||this.fitting
  const labPreview=this.software&&anim&&!!this.test,lightPlayback=this.software&&moving&&this.camera.zoom<1.6
  const ratio=this.software&&this.fitting?clamp(390/this.canvas.clientHeight,.46,.95):labPreview?clamp(490/this.canvas.clientHeight,.49,.89):lightPlayback?clamp(425/this.canvas.clientHeight,.44,.83):anim?min(this.ratio,this.software?.83:1.28):this.ratio
  if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio)
  for(let i=0;i<2;i++){const foot=r.b(i?'foot_R':'foot_L').getWorldPosition(new V());this.contact[i+1].position.set(foot.x,.001,foot.z+.064);(this.contact[i+1].material as T.MeshBasicMaterial).opacity=.52*clamp(1-max(0,foot.y-.096)*6)}
  this.contact[0].position.set(.07,.0005,-.046);this.key.castShadow=!labPreview;this.key.shadow.needsUpdate=!anim||!this.software||this.play
  const render=()=>this.renderer.render(this.scene,this.cam)
  // While orbiting a close-up on a software GPU, thin whole hairs rather
  // than simplifying the face. Stopped frames and exports use all fibres.
  const low=anim&&!this.test&&(this.camera.zoom<2.6&&(!this.fitting||this.software)?r.group:
    this.software?r.group.getObjectByName('Groom · '+this.p.hair.style):null)
  if(low)preview(low,render,lightPlayback);else render()
  this.retiring.splice(0).forEach(disposeGroup);this.needs=false;if(animate&&!this.frame)this.frame=requestAnimationFrame(this.paint)
 }catch(e){this.fail(e)}}
 picture(size=280){const tmp=document.createElement('canvas');tmp.width=size;tmp.height=size;const ctx=tmp.getContext('2d')!,s=this.canvas;ctx.fillStyle='#949294';ctx.fillRect(0,0,size,size);const scale=size/max(s.width,s.height);ctx.drawImage(s,(size-s.width*scale)/2,(size-s.height*scale)/2,s.width*scale,s.height*scale);return tmp.toDataURL('image/webp',.85)}
 async export(format:string,clips:string,name:string){const playing=this.play;this.play=false;try{
  this.finishCurveGesture();if(this.pending)this.build();this.refit(Infinity)
  if(format==='png'){const v=this.grid.visible;this.grid.visible=this.floor.visible=false;this.rig?.tissue?.jolt?.show(this.scene,false);this.renderer.render(this.scene,this.cam);const blob=await new Promise<Blob|null>(resolve=>this.canvas.toBlob(resolve));this.grid.visible=v;this.floor.visible=true;if(!blob)throw Error('No image');assetDownload(blob,name+'.png');return 'PNG exported'}
  const all=[...motions,...library.map(c=>c.name)]
  const {serialize}=await import('./write');const {blob,info}=await serialize(this.rig!,format,clips==='All motions'?all:clips==='Current motion'?[this.p.motion]:[],this.phase,this.dyn?.cloth.rest);assetDownload(blob,name+'.'+format);return info
 }finally{this.play=playing;this.request()}}
 dispose(){this.destroyed=true;cancelAnimationFrame(this.frame);this.observer.disconnect();this.rig?.tissue?.restore();if(this.rig)this.rig.skeleton.dispose();this.retiring.splice(0).forEach(disposeGroup);disposeGroup(this.scene);this.key.shadow.dispose();this.env.dispose();this.renderer.dispose()}
}
