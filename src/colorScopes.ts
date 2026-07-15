export type ScopeQuality='performance'|'balanced'|'precision';

const clampSize=(value:number)=>Math.max(1,Math.round(value));

function readScaledPixels(sourceCanvas:HTMLCanvasElement,maxDimension:number):ImageData|null{
  if(!sourceCanvas.width||!sourceCanvas.height)return null;
  const canvas=document.createElement('canvas');
  const scale=Math.min(1,maxDimension/Math.max(sourceCanvas.width,sourceCanvas.height));
  canvas.width=clampSize(sourceCanvas.width*scale);
  canvas.height=clampSize(sourceCanvas.height*scale);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)return null;
  try{
    ctx.drawImage(sourceCanvas,0,0,canvas.width,canvas.height);
    return ctx.getImageData(0,0,canvas.width,canvas.height);
  }catch{return null;}
}

export function drawRGBHistogram(sourceCanvas:HTMLCanvasElement,targetCanvas:HTMLCanvasElement,quality:ScopeQuality='balanced'):void{
  const targetCtx=targetCanvas.getContext('2d');
  if(!targetCtx)return;
  const sampleSize=quality==='performance'?160:quality==='precision'?384:256;
  const imageData=readScaledPixels(sourceCanvas,sampleSize);
  const cssWidth=Math.max(256,Math.round(targetCanvas.clientWidth||320));
  const cssHeight=128;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  targetCanvas.width=Math.round(cssWidth*dpr);targetCanvas.height=Math.round(cssHeight*dpr);
  targetCtx.setTransform(dpr,0,0,dpr,0,0);
  targetCtx.clearRect(0,0,cssWidth,cssHeight);
  const bg=targetCtx.createLinearGradient(0,0,0,cssHeight);
  bg.addColorStop(0,'rgba(18,22,29,.98)');bg.addColorStop(1,'rgba(8,11,16,.98)');
  targetCtx.fillStyle=bg;targetCtx.fillRect(0,0,cssWidth,cssHeight);
  targetCtx.strokeStyle='rgba(255,255,255,.075)';targetCtx.lineWidth=1;
  for(let i=1;i<4;i++){const x=cssWidth*i/4;targetCtx.beginPath();targetCtx.moveTo(x,0);targetCtx.lineTo(x,cssHeight);targetCtx.stroke()}
  for(let i=1;i<4;i++){const y=cssHeight*i/4;targetCtx.beginPath();targetCtx.moveTo(0,y);targetCtx.lineTo(cssWidth,y);targetCtx.stroke()}
  if(!imageData)return;
  const r=new Uint32Array(256),g=new Uint32Array(256),b=new Uint32Array(256);let valid=0;
  for(let i=0;i<imageData.data.length;i+=4){if(imageData.data[i+3]<8)continue;r[imageData.data[i]]++;g[imageData.data[i+1]]++;b[imageData.data[i+2]]++;valid++}
  if(!valid)return;
  let max=1;for(let i=0;i<256;i++)max=Math.max(max,r[i],g[i],b[i]);
  // logarithmic scaling keeps highlights readable when one bin dominates.
  const denom=Math.log1p(max);
  const draw=(hist:Uint32Array,color:string)=>{targetCtx.beginPath();targetCtx.moveTo(0,cssHeight);for(let i=0;i<256;i++){const x=i/255*cssWidth;const y=cssHeight-4-(Math.log1p(hist[i])/denom)*(cssHeight-10);targetCtx.lineTo(x,y)}targetCtx.lineTo(cssWidth,cssHeight);targetCtx.closePath();targetCtx.fillStyle=color;targetCtx.fill()};
  targetCtx.globalCompositeOperation='screen';draw(r,'rgba(255,65,75,.54)');draw(g,'rgba(61,235,130,.48)');draw(b,'rgba(74,132,255,.58)');targetCtx.globalCompositeOperation='source-over';
  targetCtx.fillStyle='rgba(255,255,255,.42)';targetCtx.font='9px system-ui,sans-serif';targetCtx.fillText('0',5,cssHeight-5);targetCtx.fillText('64',cssWidth*.25+3,cssHeight-5);targetCtx.fillText('128',cssWidth*.5+3,cssHeight-5);targetCtx.fillText('192',cssWidth*.75+3,cssHeight-5);targetCtx.fillText('255',cssWidth-22,cssHeight-5);
}

export function drawVectorscope(sourceCanvas:HTMLCanvasElement,targetCanvas:HTMLCanvasElement,quality:ScopeQuality='balanced'):void{
  const ctx=targetCanvas.getContext('2d');if(!ctx)return;
  const sampleSize=quality==='performance'?88:quality==='precision'?180:128;
  const imageData=readScaledPixels(sourceCanvas,sampleSize);
  const cssSize=Math.max(180,Math.min(260,Math.round(targetCanvas.clientWidth||210)));
  const dpr=Math.min(window.devicePixelRatio||1,2);targetCanvas.width=Math.round(cssSize*dpr);targetCanvas.height=Math.round(cssSize*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
  const c=cssSize/2,radius=cssSize/2-14;ctx.clearRect(0,0,cssSize,cssSize);
  const radial=ctx.createRadialGradient(c,c,0,c,c,radius+10);radial.addColorStop(0,'rgba(16,21,28,.98)');radial.addColorStop(1,'rgba(7,10,15,.99)');ctx.fillStyle=radial;ctx.beginPath();ctx.arc(c,c,radius+10,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.11)';ctx.lineWidth=1;[.33,.66,1].forEach(v=>{ctx.beginPath();ctx.arc(c,c,radius*v,0,Math.PI*2);ctx.stroke()});ctx.beginPath();ctx.moveTo(c,8);ctx.lineTo(c,cssSize-8);ctx.moveTo(8,c);ctx.lineTo(cssSize-8,c);ctx.stroke();
  const refs=[['R',0],['Y',60],['G',120],['C',180],['B',240],['M',300]] as const;ctx.font='bold 9px system-ui,sans-serif';refs.forEach(([label,deg])=>{const a=(-deg)*Math.PI/180;ctx.fillStyle='rgba(255,255,255,.55)';ctx.fillText(label,c+Math.cos(a)*(radius+5)-3,c+Math.sin(a)*(radius+5)+3)});
  // Skin-tone reference around 123° from the positive U axis in this YUV orientation.
  const skin=-123*Math.PI/180;ctx.strokeStyle='rgba(255,157,65,.74)';ctx.lineWidth=1.25;ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(c,c);ctx.lineTo(c+Math.cos(skin)*radius,c+Math.sin(skin)*radius);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='rgba(255,169,83,.82)';ctx.font='8px system-ui,sans-serif';ctx.fillText('SKIN',c+Math.cos(skin)*radius*.73-12,c+Math.sin(skin)*radius*.73-3);
  if(!imageData)return;
  ctx.globalCompositeOperation='lighter';const data=imageData.data;const stride=quality==='precision'?4:quality==='performance'?20:8;
  for(let i=0;i<data.length;i+=stride){const alpha=data[i+3];if(alpha<16)continue;const rr=data[i],gg=data[i+1],bb=data[i+2];const u=-.14713*rr-.28886*gg+.436*bb;const v=.615*rr-.51499*gg-.10001*bb;const x=c+(u/128)*radius*.92,y=c-(v/128)*radius*.92;if((x-c)*(x-c)+(y-c)*(y-c)>radius*radius)continue;const sat=Math.min(1,Math.hypot(u,v)/90);ctx.fillStyle=`rgba(${Math.round(rr)},${Math.round(gg)},${Math.round(bb)},${.045+.16*sat})`;ctx.fillRect(x,y,1.35,1.35)}ctx.globalCompositeOperation='source-over';
}
