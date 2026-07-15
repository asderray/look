import type {Dispatch,SetStateAction} from 'react';
import type {BlurSettings,LightFxSettings} from './types';
import type {RetouchBrushTool} from './retouchEngine';

type Session='retouch'|'blur'|'lightfx';

type Props={
  lang:'de'|'en';
  activeSession:Session;
  onSessionChange:(session:Session)=>void;
  retouchTool:RetouchBrushTool;
  setRetouchTool:(tool:RetouchBrushTool)=>void;
  brushSize:number;
  setBrushSize:(value:number)=>void;
  retouchIntensity:number;
  setRetouchIntensity:(value:number)=>void;
  onResetRetouch:()=>void;
  blur:BlurSettings;
  setBlur:Dispatch<SetStateAction<BlurSettings>>;
  fx:LightFxSettings;
  setFx:Dispatch<SetStateAction<LightFxSettings>>;
};

function Slider({label,value,min,max,step=1,unit='',onChange}:{label:string;value:number;min:number;max:number;step?:number;unit?:string;onChange:(value:number)=>void}){
  return <label className="creativeSlider"><span><b>{label}</b><output>{Math.round(value*100)/100}{unit}</output></span><input type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(Number(e.target.value))}/></label>;
}

export function RetouchLightStudio(props:Props){
  const {lang,activeSession,onSessionChange,retouchTool,setRetouchTool,brushSize,setBrushSize,retouchIntensity,setRetouchIntensity,onResetRetouch,blur,setBlur,fx,setFx}=props;
  const de=lang==='de';
  return <section className="creativeStudioPro">
    <header className="creativeStudioHeader"><div><small>CREATIVE STUDIO PRO</small><h3>{activeSession==='retouch'?(de?'Retusche':'Retouch'):activeSession==='blur'?'Depth of Field':'Light FX'}</h3></div><span className="creativeLiveBadge">LIVE</span></header>
    <nav className="creativeSessionTabs" aria-label="Creative studio sessions">
      <button className={activeSession==='retouch'?'active':''} onClick={()=>onSessionChange('retouch')}><i/>Retouch</button>
      <button className={activeSession==='blur'?'active':''} onClick={()=>onSessionChange('blur')}><i/>Bokeh</button>
      <button className={activeSession==='lightfx'?'active':''} onClick={()=>onSessionChange('lightfx')}><i/>Light FX</button>
    </nav>

    {activeSession==='retouch'&&<div className="creativeControlStack">
      <div className="creativeToolGrid"><button className={retouchTool==='heal'?'active':''} onClick={()=>setRetouchTool('heal')}><b>{de?'Makel entfernen':'Spot Heal'}</b><small>{de?'Textur intelligent klonen':'Clone nearby texture'}</small></button><button className={retouchTool==='smooth'?'active':''} onClick={()=>setRetouchTool('smooth')}><b>{de?'Haut glätten':'Skin Smooth'}</b><small>{de?'Kanten und Details schützen':'Protect edges and detail'}</small></button></div>
      <p className="creativeInteractionHint">{de?'Tippen oder ziehen Sie direkt über das Bild.':'Tap or drag directly over the image.'}</p>
      <Slider label={de?'Pinselgröße':'Brush size'} value={brushSize} min={4} max={100} unit=" px" onChange={setBrushSize}/>
      <Slider label={de?'Effektstärke':'Effect strength'} value={retouchIntensity} min={5} max={100} unit="%" onChange={setRetouchIntensity}/>
      <button className="creativeReset" onClick={onResetRetouch}>{de?'Pinsel-Retusche zurücksetzen':'Reset brush retouch'}</button>
    </div>}

    {activeSession==='blur'&&<div className="creativeControlStack">
      <div className="creativeTypeGrid">{(['none','bokeh','tilt','gaussian'] as const).map(type=><button key={type} className={blur.type===type?'active':''} onClick={()=>setBlur(v=>({...v,type,amount:type==='none'?0:Math.max(v.amount,35)}))}>{type==='none'?(de?'Aus':'Off'):type==='tilt'?'Tilt DOF':type[0].toUpperCase()+type.slice(1)}</button>)}</div>
      {blur.type!=='none'&&<><p className="creativeInteractionHint">{de?'Fokuspunkt direkt im Bild verschieben.':'Move the focus point directly on the image.'}</p><Slider label={de?'Stärke':'Amount'} value={blur.amount} min={0} max={100} unit="%" onChange={value=>setBlur(v=>({...v,amount:value}))}/><Slider label={de?'Bokeh-Radius':'Bokeh radius'} value={blur.radius} min={1} max={60} unit=" px" onChange={value=>setBlur(v=>({...v,radius:value}))}/><Slider label={de?'Fokus X':'Focus X'} value={blur.centerX} min={0} max={100} unit="%" onChange={value=>setBlur(v=>({...v,centerX:value}))}/><Slider label={de?'Fokus Y':'Focus Y'} value={blur.centerY} min={0} max={100} unit="%" onChange={value=>setBlur(v=>({...v,centerY:value}))}/><Slider label={de?'Fokusbereich':'Focus range'} value={blur.falloff} min={5} max={95} unit="%" onChange={value=>setBlur(v=>({...v,falloff:value}))}/></>}
    </div>}

    {activeSession==='lightfx'&&<div className="creativeControlStack">
      <div className="creativeTypeGrid">{(['none','lensflare','streak','glow'] as const).map(type=><button key={type} className={fx.type===type?'active':''} onClick={()=>setFx(v=>({...v,type,intensity:type==='none'?0:Math.max(v.intensity,55),opacity:type==='none'?v.opacity:100}))}>{type==='none'?(de?'Aus':'Off'):type==='lensflare'?'Lens Flare':type==='streak'?'Anamorphic':type[0].toUpperCase()+type.slice(1)}</button>)}</div>
      {fx.type!=='none'&&<><p className="creativeInteractionHint">{de?'Lichtquelle direkt im Bild verschieben.':'Move the light source directly on the image.'}</p><label className="creativeColor"><span>{de?'Lichtfarbe':'Light color'}</span><input type="color" value={fx.color} onChange={e=>setFx(v=>({...v,color:e.target.value}))}/></label><Slider label={de?'Intensität':'Intensity'} value={fx.intensity} min={0} max={100} unit="%" onChange={value=>setFx(v=>({...v,intensity:value}))}/><Slider label={de?'Position X':'Position X'} value={fx.x} min={0} max={100} unit="%" onChange={value=>setFx(v=>({...v,x:value}))}/><Slider label={de?'Position Y':'Position Y'} value={fx.y} min={0} max={100} unit="%" onChange={value=>setFx(v=>({...v,y:value}))}/><Slider label={de?'Größe':'Scale'} value={fx.scale} min={10} max={180} unit="%" onChange={value=>setFx(v=>({...v,scale:value}))}/><Slider label={de?'Drehung':'Rotation'} value={fx.rotation} min={-180} max={180} unit="°" onChange={value=>setFx(v=>({...v,rotation:value}))}/></>}
    </div>}
  </section>;
}
