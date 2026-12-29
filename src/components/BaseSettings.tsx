import {Accordion,Colors,Range,Select,Toggle} from './Controls'
import {baseFabrics,patternBook,sizes} from '../baseLayers'
import {materialChange} from '../clothMaterial'
import {gaugeMax} from '../ranges'
import type {Item} from '../model'
import './baseLayers.css'

const palette=['#222534','#394661','#547789','#68887a','#aca9a0','#d7beac','#efdec8','#faf8f1','#573543','#87354d','#ad5368','#cf8990','#e7b3b9','#9b7b99','#7764a1','#38534d']
export function BaseSettings({g,patch}:{g:Item;patch:(v:Partial<Item>,key?:string)=>void}){
  const d=patternBook[g.id],one=g.slot==='baseSuit'
  const range=(key:keyof Item,label:string)=><Range label={label} value={Number(g[key]??50)} change={v=>patch({[key]:v},key)}/>
  const clasp=d.strap&&d.strap<.3&&d.upper!=='racer'
  return <div className="fabric-editor">
    <Accordion name={g.name}>
      <div><div className="spread"><span>Size</span><span className="size-hint">Relative to body</span></div>
        <div role="group" aria-label="Size" className="grade">{sizes.map(key=><button key={key} aria-pressed={g.size===key} onClick={()=>patch({size:key})}>{key}</button>)}</div>
      </div>
      <Select label="Fabric" items={baseFabrics} value={g.fabric} onChange={fabric=>patch(materialChange(g,fabric))}/>
      <Colors value={g.color} list={palette} label="Color" change={color=>patch({color},'color')}/>
      <div>{range('fit','Fit')}<div className="spread size-hint fit-ends"><span>Fitted</span><span>Relaxed</span></div></div>
      {range('length',d.lower==='brief'||d.lower==='hipster'?'Coverage':d.lower?'Leg length':'Length')}
    </Accordion>
    <Accordion name="Construction">
      <Range label="Fabric thickness" value={g.thickness??1} min={.3} max={gaugeMax(true)} step={.1} unit="mm" change={thickness=>patch({thickness},'thickness')}/>
      {d.upper&&range('neck','Neckline depth')}
      {d.strap&&range('strap','Strap width')}
      {clasp&&g.detail>10&&range('cuff','Strap adjuster')}
      {d.lower&&!one&&range('rise','Waist rise')}
      {!one&&range('band',d.lower?'Waistband width':'Band width')}
      {(d.upper&&!d.strap||d.lower&&!['brief','hipster'].includes(d.lower)&&!clasp)&&range('cuff',d.lower?'Leg opening':'Cuff width')}
      {range('elastic','Elastic tension')}
      {d.collection!=='Seamless'&&<Toggle name="Extra trim" value={g.detail>10} onToggle={()=>patch({detail:g.detail>10?0:100})}/>}
      <Colors label="Binding" list={palette} value={g.trim??g.color} change={trim=>patch({trim},'trim')}/>
      <Colors label="Stitching" list={palette} value={g.thread??g.color} change={thread=>patch({thread},'thread')}/>
      {range('roughness','Roughness')}
      {range('motion','Fabric motion')}
    </Accordion>
  </div>
}
