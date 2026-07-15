import type {Adjustments} from './types';

export type GeneratorCategory='creator'|'cinema'|'luxury'|'portrait'|'product'|'logo'|'matte'|'vintage'|'night'|'experimental';
export type GeneratorIntensity='soft'|'balanced'|'strong'|'extreme';
export type GeneratorVariation='full'|'color'|'contrast'|'texture'|'light';
export type GeneratorBiases={warmth:number;contrast:number;film:number;grain:number;matte:number;luxury:number};
export type GeneratedLook={id:string;seed:string;name:string;category:GeneratorCategory;mood:string;createdAt:number;values:Partial<Adjustments>;biases:GeneratorBiases;intensity:GeneratorIntensity};

const intensityScale:Record<GeneratorIntensity,number>={soft:.46,balanced:.72,strong:1,extreme:1.24};
const moods:Record<GeneratorCategory,string[]>={
 creator:['Clean Glow','Viral Crisp','Soft Premium','Creator Dark'],cinema:['Dark Warm','Teal Drama','Noir Fade','Golden Cinema'],luxury:['Black Gold','Platinum Soft','Premium Shadow','Elegant Warm'],portrait:['Natural Skin','Warm Editorial','Cool Fashion','Soft Studio'],product:['Studio Clean','Premium Catalog','Dark Product','Commercial Crisp'],logo:['Steel Depth','Gold Emboss','Chrome Edge','Glass Glow'],matte:['Soft Matte','Dark Matte','Film Matte','Luxury Matte'],vintage:['Warm Print','Faded Film','Retro Color','Dusty Cinema'],night:['Neon Night','Blue Hour','Dark City','Warm Street'],experimental:['Color Split','Dream Chrome','Electric Matte','Analog Future']
};
function hashSeed(seed:string){let h=2166136261;for(let i=0;i<seed.length;i++){h^=seed.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function rng(seed:string){let a=hashSeed(seed)||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const between=(r:()=>number,min:number,max:number)=>min+(max-min)*r();
const n=(v:number)=>Math.round(v);
export function createSeed(){return `GFX-${Math.random().toString(16).slice(2,8).toUpperCase()}`}
export function generateLook(category:GeneratorCategory,intensity:GeneratorIntensity,biases:GeneratorBiases,seed=createSeed(),variation:GeneratorVariation='full',base?:GeneratedLook):GeneratedLook{
 const r=rng(seed),s=intensityScale[intensity]; const mood=moods[category][Math.floor(r()*moods[category].length)];
 const warmth=(between(r,-10,12)+biases.warmth*.28)*s, contrast=(between(r,10,27)+biases.contrast*.35)*s;
 let values:Partial<Adjustments>={exposure:n(between(r,-3,5)*s),contrast:n(contrast),highlights:n(between(r,-36,-10)*s),shadows:n(between(r,-8,24)*s),whites:n(between(r,-6,12)*s),blacks:n(between(r,-26,-7)*s),temperature:n(warmth),tint:n(between(r,-5,7)*s),vibrance:n(between(r,6,24)*s),saturation:n(between(r,-12,10)*s),colorDensity:n(between(r,1,14)*s),colorContrast:n(between(r,5,18)*s),localContrast:n(between(r,4,17)*s),clarity:n(between(r,-3,12)*s),microContrast:n(between(r,4,16)*s),sharpen:n(between(r,4,13)*s),grain:n(Math.max(0,between(r,1,10)+biases.grain*.16+biases.film*.08)*s),grainSize:n(between(r,18,42)),vignette:n(Math.max(0,between(r,2,15)+biases.film*.10)*s),fade:n(Math.max(0,between(r,0,10)+biases.matte*.23)*s),softContrast:n(Math.max(0,biases.matte*.16)*s),glow:n(Math.max(0,between(r,0,7)+biases.luxury*.06)*s),bloom:n(Math.max(0,between(r,0,5)+biases.luxury*.04)*s)};
 const cat:Partial<Record<GeneratorCategory,Partial<Adjustments>>>={
 cinema:{contrast:n(contrast+8),temperature:n(warmth-4),grain:n((values.grain||0)+5),vignette:n((values.vignette||0)+7),dehaze:n(between(r,4,15)*s)},
 luxury:{contrast:n(contrast+4),blacks:n(between(r,-31,-16)*s),highlights:n(between(r,-24,-8)*s),colorDensity:n(between(r,7,20)*s),glow:n(between(r,2,8)*s)},
 portrait:{skinProtection:60,clarity:n(between(r,-8,3)*s),texture:n(between(r,-5,2)*s),temperature:n(Math.abs(warmth)+4),highlights:n(between(r,-35,-18)*s)},
 product:{neutralBalance:15,clarity:n(between(r,8,18)*s),sharpen:n(between(r,10,18)*s),noiseReduction:8,whites:n(between(r,5,16)*s)},
 logo:{contrast:n(between(r,24,40)*s),clarity:n(between(r,14,25)*s),microContrast:n(between(r,16,26)*s),sharpen:n(between(r,13,22)*s),saturation:n(between(r,-35,6)*s)},
 matte:{fade:n(between(r,16,32)*s),blacks:n(between(r,-14,-4)*s),highlights:n(between(r,-42,-24)*s),saturation:n(between(r,-24,-8)*s),softContrast:n(between(r,10,22)*s)},
 vintage:{fade:n(between(r,12,28)*s),grain:n(between(r,9,22)*s),temperature:n(between(r,8,24)*s),saturation:n(between(r,-24,-5)*s),vignette:n(between(r,8,22)*s)},
 night:{exposure:n(between(r,-10,-2)*s),temperature:n(between(r,-22,-8)*s),contrast:n(between(r,24,39)*s),blacks:n(between(r,-34,-19)*s),glow:n(between(r,5,15)*s),dehaze:n(between(r,8,19)*s)},
 experimental:{tint:n(between(r,-22,22)*s),temperature:n(between(r,-20,20)*s),colorContrast:n(between(r,18,35)*s),vibrance:n(between(r,18,38)*s),grain:n(between(r,5,18)*s)}
 };
 values={...values,...cat[category]};
 if(base){const mix=.12; const source=base.values; const keys=Object.keys(values) as (keyof Adjustments)[]; const selected=keys.filter(k=>variation==='full'||(variation==='color'&&['temperature','tint','vibrance','saturation','colorDensity','colorContrast'].includes(k))||(variation==='contrast'&&['contrast','highlights','shadows','whites','blacks','localContrast'].includes(k))||(variation==='texture'&&['grain','grainSize','clarity','texture','microContrast','sharpen'].includes(k))||(variation==='light'&&['exposure','highlights','shadows','glow','bloom','vignette'].includes(k))); values={...source}; for(const k of selected){const a=Number(source[k]??0),b=Number((cat[category] as any)?.[k]??(values as any)[k]??0);(values as any)[k]=n(a*(1-mix)+b*mix)}}
 return{id:`generated-${Date.now()}-${seed}`,seed,name:`${category[0].toUpperCase()+category.slice(1)} · ${mood}`,category,mood,createdAt:Date.now(),values,biases:{...biases},intensity};
}

// --- Smart LUT blending engine -------------------------------------------------
export interface LUT3D {
 size:number;
 title:string;
 domainMin:[number,number,number];
 domainMax:[number,number,number];
 data:Float32Array;
}

const clamp01=(value:number)=>Math.max(0,Math.min(1,Number.isFinite(value)?value:0));

export function parseCubeLUT(cubeText:string):LUT3D{
 const lines=cubeText.replace(/\r/g,'').split('\n');
 let size=0,title='Generated LUT';
 const domainMin:[number,number,number]=[0,0,0];
 const domainMax:[number,number,number]=[1,1,1];
 const points:number[]=[];
 for(const rawLine of lines){
  const line=rawLine.trim();
  if(!line||line.startsWith('#'))continue;
  const parts=line.split(/\s+/),key=parts[0].toUpperCase();
  if(key==='TITLE'){title=line.slice(5).trim().replace(/^"|"$/g,'')||title;continue}
  if(key==='LUT_1D_SIZE')throw new Error('1D LUTs werden nicht unterstützt.');
  if(key==='LUT_3D_SIZE'){size=Number(parts[1]);continue}
  if(key==='DOMAIN_MIN'||key==='DOMAIN_MAX'){
   const target=key==='DOMAIN_MIN'?domainMin:domainMax;
   const values=parts.slice(1,4).map(Number);
   if(values.length!==3||values.some(v=>!Number.isFinite(v)))throw new Error(`${key} ist ungültig.`);
   target[0]=values[0];target[1]=values[1];target[2]=values[2];continue;
  }
  const rgb=parts.slice(0,3).map(Number);
  if(rgb.length===3&&rgb.every(Number.isFinite))points.push(rgb[0],rgb[1],rgb[2]);
 }
 if(!Number.isInteger(size)||size<2||size>65)throw new Error('LUT_3D_SIZE muss zwischen 2 und 65 liegen.');
 const expectedLength=size*size*size*3;
 if(points.length!==expectedLength)throw new Error(`Fehler beim Parsen der LUT: Erwartete ${expectedLength} Werte, aber ${points.length} gefunden.`);
 return{size,title,domainMin,domainMax,data:new Float32Array(points)};
}

export function blendLUTs(lutA:LUT3D,lutB:LUT3D,factor:number):LUT3D{
 if(lutA.size!==lutB.size)throw new Error('LUTs müssen dieselbe Gitterdimension haben.');
 if(lutA.data.length!==lutB.data.length)throw new Error('LUT-Daten sind nicht kompatibel.');
 const t=clamp01(factor),out=new Float32Array(lutA.data.length);
 for(let i=0;i<out.length;i++)out[i]=(1-t)*lutA.data[i]+t*lutB.data[i];
 return{size:lutA.size,title:`Blended_${lutA.title}_${lutB.title}_${Math.round(t*100)}`,domainMin:[...lutA.domainMin],domainMax:[...lutA.domainMax],data:out};
}

export function applyProceduralAdjustments(baseLut:LUT3D,adjustments:{brightness:number;contrast:number;saturation:number}):LUT3D{
 const brightness=Math.max(-1,Math.min(1,adjustments.brightness));
 const contrast=Math.max(-.95,Math.min(2,adjustments.contrast));
 const saturation=Math.max(-1,Math.min(2,adjustments.saturation));
 const adjustedData=new Float32Array(baseLut.data.length),contrastFactor=1+contrast;
 for(let i=0;i<baseLut.data.length;i+=3){
  let r=baseLut.data[i]+brightness,g=baseLut.data[i+1]+brightness,b=baseLut.data[i+2]+brightness;
  r=(r-.5)*contrastFactor+.5;g=(g-.5)*contrastFactor+.5;b=(b-.5)*contrastFactor+.5;
  const luma=.299*r+.587*g+.114*b;
  r=luma+(r-luma)*(1+saturation);g=luma+(g-luma)*(1+saturation);b=luma+(b-luma)*(1+saturation);
  adjustedData[i]=clamp01(r);adjustedData[i+1]=clamp01(g);adjustedData[i+2]=clamp01(b);
 }
 return{...baseLut,title:`${baseLut.title}_adjusted`,data:adjustedData};
}

export function generateCubeFile(lut:LUT3D):string{
 const rows=[`# Created by GFX Look Smart Generator`,`TITLE "${lut.title.replace(/"/g,'')}"`,`LUT_3D_SIZE ${lut.size}`,`DOMAIN_MIN ${lut.domainMin.join(' ')}`,`DOMAIN_MAX ${lut.domainMax.join(' ')}`,''];
 for(let i=0;i<lut.data.length;i+=3)rows.push(`${lut.data[i].toFixed(6)} ${lut.data[i+1].toFixed(6)} ${lut.data[i+2].toFixed(6)}`);
 return `${rows.join('\n')}\n`;
}
