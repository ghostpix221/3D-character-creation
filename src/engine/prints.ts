import * as T from 'three'
import type {Item} from '../model'
import {drafts,type Graphic,type Print} from '../fashion'
import {fabric} from './materials'
import {PI,TAU,cos,sin,rand,type Surface} from './math'
import type {Patch} from './cloth/panels'

type Canvas=CanvasRenderingContext2D
const cream='#fff2d0'
function ellipse(c:Canvas,x:number,y:number,w:number,h:number,a=0){c.beginPath();c.ellipse(x,y,w,h,a,0,TAU);c.fill()}
function path(c:Canvas,xy:number[],stroke=false){
  c.beginPath();c.moveTo(xy[0],xy[1]);for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);if(stroke)c.stroke();else c.fill()
}
function star(c:Canvas,x:number,y:number,r:number,n=5){path(c,Array.from({length:n*2},(_,i)=>{
  const a=i*PI/n,b=r*(i%2?.405:1);return [x+b*sin(a),y-b*cos(a)]
}).flat())}
function flower(c:Canvas,x:number,y:number,r:number,color:string,n:number,twist=0){
  c.save();c.translate(x,y);c.rotate(twist);c.fillStyle=color
  for(let i=0;i<n;i++){c.rotate(TAU/n);ellipse(c,r*.489,0,r*.55,r*(n>6?.224:.36),.28)}
  c.fillStyle='#e8a23d';ellipse(c,0,0,r*.259,r*.259);c.restore()
}
// Paint a periodic strike-off. Draw overflow on its opposite tile too, so the
// small repeat crosses pattern UV boundaries without a rectangular border.
function yardage(c:Canvas,kind:Print,ink:string,ground:string){
  c.fillStyle=c.strokeStyle=ink;const random=rand(4367)
  switch(kind){
    case 'breton':for(let i=0;i<3;i++)c.fillRect(0,i*512/3,512,64);return
    case 'stripe':case 'chalk':{
      const bw=kind==='stripe'?24:3
      for(let x=12;x<512;x+=64)c.fillRect(x,0,bw,512)
      return
    }
    case 'rib':case 'cable':{
      const cable=kind==='cable';c.globalAlpha=.263
      for(let x=-1;x<512;x+=cable?128:32){
        c.fillStyle=ink;c.fillRect(x,0,5,512);c.fillStyle='#ffffff';c.fillRect(x+6,0,7,512)
        if(!cable)continue
        for(let y=-64;y<576;y+=64)for(const side of [-1,1]){
          c.fillStyle=ink;ellipse(c,x+64+side*21,y,18,47,.53*side)
          c.fillStyle='#ffffff';ellipse(c,x+61+side*21,y-5,16,44,.53*side)
        }
      }c.globalAlpha=1;return
    }
    case 'plaid':case 'gingham':case 'checker':{
      if(kind==='checker'){for(let j=0;j<8;j++)for(let i=0;i<8;i++)if((i+j)%2)c.fillRect(i*64,j*64,64,64);return}
      c.save();for(let i=0;i<2;i++){
        for(let x=0;x<512;x+=kind==='plaid'?256:128){
          c.fillStyle=ink;c.globalAlpha=.56;c.fillRect(x,0,kind==='plaid'?104:64,512)
          if(kind==='plaid'){
            c.fillRect(x+114,0,9,512);c.fillRect(x+209,0,7,512);c.globalAlpha=.66;c.fillStyle='#fff2d8';c.fillRect(x+27,0,5,512);c.fillRect(x+187,0,5,512)
            c.fillStyle='#a46a35';c.fillRect(x+168,0,6,512)
          }
        }c.translate(512,0);c.rotate(PI/2)
      }c.restore();return
    }
    case 'argyle':{
      for(let i=0;i<=2;i++)for(let j=0;j<=2;j++){
        const x=i*256,y=j*256;c.fillStyle=(i+j)%2?ink:cream;path(c,[x-128,y,x,y-128,x+128,y,x,y+128])
      }
      c.lineWidth=5;c.strokeStyle='#b55540';c.setLineDash([12,5]);for(let i=-4;i<=4;i++){path(c,[i*256,0,i*256+512,512],true);path(c,[i*256,0,i*256-512,512],true)}return
    }
    case 'houndstooth':{
      for(let i=-1;i<8;i++)for(let j=-1;j<8;j++){
        const x=i*64,y=j*64;c.fillRect(x,y,32,32)
        path(c,[x,y,x+32,y,x+64,y-32,x+64,y-16,x+16,y+32,x,y+32,x+32,y,x+16,y,x,y+16]);path(c,[x+32,y,x+64,y-32,x+64,y,x+32,y+32]);path(c,[x,y+32,x+32,y+32,x,y+64])
      }return
    }
    case 'dot':for(let x=32;x<512;x+=128)for(let y=32;y<512;y+=128){ellipse(c,x,y,14,14);ellipse(c,x+64,y+64,14,14)}return
  }
  const count=kind==='leopard'?62:kind==='camo'?51:kind==='daisy'?18:kind==='rose'?14:kind==='toile'?10:8
  for(let j=0;j<count;j++){
    const columns=Math.ceil(Math.sqrt(count)),step=512/columns
    const x=step*((j%columns)+.169+random()*.68),y=512*(Math.floor(j/columns)+.232+random()*.58)/Math.ceil(count/columns)
    const angle=random()*TAU,scale=.74+random()*.595
    for(let dx=-512;dx<=512;dx+=512)for(let dy=-512;dy<=512;dy+=512){
      if(x+dx < -188||x+dx>700||y+dy < -188||y+dy>700)continue
      c.save();c.translate(x+dx,y+dy);c.rotate(angle);c.scale(scale,scale)
      if(kind==='leopard'||kind==='camo'){
        const camo=kind==='camo';c.fillStyle=camo?[ink,'#6b6949','#403b33','#b3ae8a'][j%4]:'#8b552e';c.globalAlpha=camo?1:.74
        for(let k=0;k<6;k++)ellipse(c,(camo?36:9)*cos(k*6+j),(camo?39:11)*sin(k*4+j),camo?54:17,camo?35:12,k)
        if(!camo){c.fillStyle=ink;c.globalAlpha=1;for(let k=0;k<6;k++)if((j+k)%4)ellipse(c,21*cos(k),17*sin(k),9,13,k);ellipse(c,-22,-21,6,9)}
      }else if(kind==='paisley'){
        c.strokeStyle=ink;c.lineWidth=8;c.beginPath();c.moveTo(-36,-83);c.bezierCurveTo(82,-73,77,66,0,66);c.bezierCurveTo(-64,65,-53,10,-24,-19);c.bezierCurveTo(0,-55,-17,-69,-36,-83);c.stroke();flower(c,5,12,31,ink,8)
        c.fillStyle=cream;for(let k=0;k<10;k++)ellipse(c,-9+36*cos(k*.252-.8),11+39*sin(k*.252-.8),3,3)
      }else{
        const inked=kind==='toile',palm=kind==='hibiscus',r=palm?64:kind==='rose'?36:inked?39:29
        if(kind!=='daisy')for(let k=0;k<(palm?6:3);k++){
          c.fillStyle=inked?ink:palm?'#679589':'#649068';c.globalAlpha=.85
          c.save();c.rotate(k*.467-.61);ellipse(c,0,-r*1.43,r*.242,r*1.35)
          c.strokeStyle=ground;c.lineWidth=1.8;path(c,[0,-r*.44,0,-r*2.7],true)
          if(palm||inked)for(let n=0;n<9;n++)path(c,[-r*.26,-r*(n*.19+1),0,-r*(n*.19+.84),r*.26,-r*(n*.19+1)],true)
          c.restore();c.globalAlpha=1
        }
        flower(c,0,0,r,ink,kind==='daisy'?8:5,j)
        if(kind==='rose'||inked){flower(c,0,0,r*.74,ground,6);flower(c,0,0,r*.56,ink,5);flower(c,r*.72,r*.8,r*.49,ink,6);if(inked){c.fillStyle=ground;ellipse(c,0,0,7,7)}}
      }c.restore()
    }
  }
}
function insignia(c:Canvas,art:Graphic,ink:string,ground:string){
  const text=(txt:string,y:number,h:number,width:number,color=ink,face='Arial')=>{
    c.fillStyle=color;c.font=`900 ${h}px ${face}`;c.fillText(txt,0,y,width)
  }
  c.textAlign='center';c.save();c.translate(384,293);c.lineJoin='round';c.fillStyle=c.strokeStyle=ink
  switch(art){
    case 'speed':
      c.transform(1,0,-.22,1,0,0);c.fillRect(-151,-49,302,75);for(let k=0;k<3;k++)c.fillRect(-184+k*12,-49,8,75)
      text('VELOCITY',9,63,285,ground);c.fillStyle=ink
      for(let j=0;j<3;j++)for(let k=0;k<32;k++)if((k+j)%2)c.fillRect(-182+k*10.45,33+j*10.45,10.7,10.7)
      text('M O T O R S P O R T    •    9 4',93,17,302);break
    case 'league':{
      text('C O U R T',-45,37,231);c.translate(0,62);c.scale(.84,1);c.font='900 212px Arial';c.lineWidth=16;c.strokeText('23',0,76);c.lineWidth=9;c.strokeStyle=ground;c.strokeText('23',0,76);c.fillText('23',0,76);break
    }
    case 'club':
      c.translate(112,-37);path(c,[-37,-34,37,-34,37,5,25,27,0,43,-25,27,-37,5]);c.strokeStyle=ground;c.lineWidth=3;path(c,[-32,-29,32,-29,32,5,21,23,0,37,-21,23,-32,5,-32,-29],true);text('F',17,52,48,ground,'serif');break
    case 'varsity':
      c.font='900 80px serif';c.lineWidth=10;c.strokeText('EASTSIDE',0,8,346);c.lineWidth=6;c.strokeStyle=ground;c.strokeText('EASTSIDE',0,8,346);c.fillText('EASTSIDE',0,8,346)
      text('A T H L E T I C   D E P T.',46,19,234);text('1986',86,30,91,ink,'serif');path(c,[-117,74,-52,74],true);path(c,[117,74,52,74],true);break
    case 'sun':
      c.translate(0,54);for(let j=0;j<19;j++){c.rotate(TAU/19);path(c,[-5,-68,0,-116,6,-68])}
      ellipse(c,0,0,62,62);c.fillStyle=ground;for(let i=0;i<6;i++)c.fillRect(-120,i*17,240,4+i*1.45)
      text('MALIBU',-128,51,279,ink,'serif');text('P A C I F I C   C O A S T',138,16,211);break
    case 'studio':
      text('Forma',0,91,292);c.fillStyle='#d95837';ellipse(c,143,-54,10,10);text('S T U D I O   —   0 1',35,19,192);break
    case 'star':
      c.translate(0,12);star(c,0,0,119);c.fillStyle=ground;star(c,0,0,99);c.fillStyle=ink;star(c,0,0,83);c.beginPath();c.ellipse(0,0,174,31,-.36,0,TAU);c.lineWidth=7;c.stroke();break
    case 'cherry':
      c.strokeStyle='#416249';c.lineWidth=7;c.beginPath();c.moveTo(-34,64);c.quadraticCurveTo(7,29,12,-19);c.lineTo(34,56);c.stroke();c.fillStyle='#416249';ellipse(c,-11,-13,29,12,-.3)
      c.fillStyle=ink;ellipse(c,33,65,29,30);ellipse(c,-34,76,30,32);c.fillStyle=cream;ellipse(c,23,51,5,9,.5);ellipse(c,-46,64,5,9,.5);break
    case 'mountain':
      c.translate(0,4);ellipse(c,82,-49,32,32);path(c,[-149,34,-69,-55,-50,-35,-5,-103,35,-59,57,-27,77,-38,149,34]);c.fillStyle=ground;path(c,[-61,26,-5,-92,4,-49,38,12,-12,-29]);text('S U M M I T',82,39,274);break
    case 'garden':flower(c,0,17,115,ink,7);break
  }c.restore()
}
const bathPrints:Record<string,Print>={'bloom-top':'hibiscus','bloom-bottom':'hibiscus','sail-top':'breton','sail-bottom':'breton','reef-suit':'toile'}
// Bake both inks into an ordinary sRGB map for the skinned mesh and glTF.
// A chest print uses a single planar field across the two mirrored front cuts.
export function screen(mat:T.MeshPhysicalMaterial,g:Item,cloth:Surface,patches:Patch[]){
  const d=drafts[g.id],pattern=d?.print??bathPrints[g.id],art=d?.graphic,panel=d?.trim==='raglan'||d?.trim==='college'
  if(!pattern&&!art&&!panel)return mat
  const canvas=document.createElement('canvas'),size=art?768:512,ink=g.trim??'#ebe9de'
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')!;c.fillStyle=g.color;c.fillRect(0,0,size,size)
  if(pattern)yardage(c,pattern,ink,g.color)
  if(art||panel){
    if(art)insignia(c,art,ink,g.color)
    if(panel){c.fillStyle=ink;c.fillRect(0,0,size*.087,size)}
    const uv=cloth.uv
    for(let j=0;j<uv.length;j+=2)uv[j]=.891+.095*(uv[j]%1)
    let side=-1
    for(const {first,cols,rows,cut} of patches){
      if(cut==='torso'){
        if(side>0){
          const sign=cloth.p[(first+cols)*3]>0?1:-1
          for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
            const k=(first+j*(cols+1)+i)*2
            uv[k]=.5+sign*.382*sin(i/cols*PI*.5);uv[k+1]=.045+.91*j/rows
          }
        }side=-side
      }else if(cut==='sleeve'&&panel){for(let i=first;i<first+(cols+1)*(rows+1);i++)uv[2*i]=.012+.061*(uv[2*i]%1)}
    }
  }
  if(mat.map){
    c.globalCompositeOperation='multiply';const n=art?4:2
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)c.drawImage(mat.map.image as HTMLCanvasElement,i*size/n,j*size/n,size/n,size/n)
  }
  const map=new T.CanvasTexture(canvas);map.name=g.name+' · '+(art||pattern||'panels');map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4
  mat.map=map;mat.color.setScalar(1);mat.addEventListener('dispose',()=>map.dispose());return mat
}
export const apparel=(g:Item,cloth:Surface,patches?:Patch[])=>screen(fabric(g),g,cloth,patches??[])
