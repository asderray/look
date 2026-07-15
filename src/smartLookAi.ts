import type {LUT3D} from './lookGenerator';

export interface ImageAnalysis{
 averageBrightness:number;
 averageSaturation:number;
 colorTemperature:'warm'|'cool'|'neutral';
 dominantColor:{r:number;g:number;b:number};
 contrastRatio:number;
}
export interface RecommendationResult{
 brightnessAdjustment:number;
 contrastAdjustment:number;
 saturationAdjustment:number;
 recommendedBlendWeights:Record<string,number>;
}
const fallback:ImageAnalysis={averageBrightness:.5,averageSaturation:.5,colorTemperature:'neutral',dominantColor:{r:128,g:128,b:128},contrastRatio:.5};

export async function analyzeImage(imageElement:HTMLImageElement):Promise<ImageAnalysis>{
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx||!imageElement.naturalWidth||!imageElement.naturalHeight)return fallback;
 const maxDimension=150,scale=Math.min(1,maxDimension/Math.max(imageElement.naturalWidth,imageElement.naturalHeight));
 canvas.width=Math.max(1,Math.round(imageElement.naturalWidth*scale));canvas.height=Math.max(1,Math.round(imageElement.naturalHeight*scale));
 try{ctx.drawImage(imageElement,0,0,canvas.width,canvas.height);const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  let totalLuminance=0,totalSaturation=0,totalR=0,totalG=0,totalB=0,minLuma=1,maxLuma=0,visible=0;
  for(let i=0;i<data.length;i+=4){if(data[i+3]===0)continue;visible++;const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255,luma=.299*r+.587*g+.114*b;totalLuminance+=luma;minLuma=Math.min(minLuma,luma);maxLuma=Math.max(maxLuma,luma);const max=Math.max(r,g,b),min=Math.min(r,g,b);totalSaturation+=max===0?0:(max-min)/max;totalR+=data[i];totalG+=data[i+1];totalB+=data[i+2]}
  if(!visible)return fallback;const avgR=totalR/visible,avgG=totalG/visible,avgB=totalB/visible;let colorTemperature:'warm'|'cool'|'neutral'='neutral';if(avgR>avgB*1.15)colorTemperature='warm';else if(avgB>avgR*1.15)colorTemperature='cool';
  return{averageBrightness:totalLuminance/visible,averageSaturation:totalSaturation/visible,colorTemperature,dominantColor:{r:Math.round(avgR),g:Math.round(avgG),b:Math.round(avgB)},contrastRatio:maxLuma-minLuma};
 }catch{return fallback}
}

export function generateSmartRecommendations(analysis:ImageAnalysis,availableLooks:Record<string,LUT3D>):RecommendationResult{
 let brightnessAdjustment=0,contrastAdjustment=0,saturationAdjustment=0;
 if(analysis.averageBrightness<.35)brightnessAdjustment=(.5-analysis.averageBrightness)*.4;else if(analysis.averageBrightness>.7)brightnessAdjustment=(.5-analysis.averageBrightness)*.3;
 if(analysis.contrastRatio<.4)contrastAdjustment=(.6-analysis.contrastRatio)*.5;else if(analysis.contrastRatio>.85)contrastAdjustment=-.1;
 if(analysis.averageSaturation<.25)saturationAdjustment=.2;else if(analysis.averageSaturation>.75)saturationAdjustment=-.15;
 const recommendedBlendWeights:Record<string,number>={},lookNames=Object.keys(availableLooks);lookNames.forEach(name=>recommendedBlendWeights[name]=0);
 const find=(...terms:string[])=>lookNames.find(n=>terms.some(term=>n.toLowerCase().includes(term)));
 if(lookNames.length){
  if(analysis.colorTemperature==='cool'){const a=find('warm','gold','osteon'),b=find('cine','teal','theos');if(a&&b&&a!==b){recommendedBlendWeights[a]=.4;recommendedBlendWeights[b]=.6}else recommendedBlendWeights[lookNames[0]]=1}
  else if(analysis.colorTemperature==='warm'){const a=find('cool','bios','opsis'),b=find('contrast','osteon','theos');if(a&&b&&a!==b){recommendedBlendWeights[a]=.5;recommendedBlendWeights[b]=.5}else recommendedBlendWeights[lookNames[0]]=1}
  else{const a=find('film','classic','bios','monos'),b=find('vibrant','neon','neos','isos');if(a&&b&&a!==b){recommendedBlendWeights[a]=.7;recommendedBlendWeights[b]=.3}else recommendedBlendWeights[lookNames[0]]=1}
 }
 return{brightnessAdjustment,contrastAdjustment,saturationAdjustment,recommendedBlendWeights};
}
