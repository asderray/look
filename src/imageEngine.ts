import {Adjustments,BlurSettings,FrameSettings,FrameStyle,LightFxSettings,Lut3D,MaskSettings,OverlaySettings,RetouchSettings,StylizeSettings,defaultFrameSettings} from './types';
import type {LUT3D} from './lookGenerator';
import {sampleLut} from './lut';
import {applyDepthOfField} from './blurEngine';
import {applyCreativeLightFX} from './lightFxEngine';
const clamp=(v:number)=>Math.max(0,Math.min(255,v));
const clamp01=(v:number)=>Math.max(0,Math.min(1,v));
function maskWeight(x:number,y:number,w:number,h:number,m:MaskSettings,lum:number,r=lum,g=lum,b=lum){if(!m.enabled||m.type==='none')return 0;let q=0;if(m.type==='subject'||m.type==='object'){const dx=(x/w-.5)/.38,dy=(y/h-.52)/.46;q=clamp01(1-Math.hypot(dx,dy));}else if(m.type==='face'){const dx=(x/w-.5)/.24,dy=(y/h-.34)/.22;const skin=r>g*1.01&&g>b*.82&&r>b*1.04;q=clamp01(1-Math.hypot(dx,dy))*(skin?1:.2);}else if(m.type==='hair'){const dx=(x/w-.5)/.3,dy=(y/h-.24)/.22;const dark=lum<145?1:.2;q=clamp01(1-Math.hypot(dx,dy))*dark;}else if(m.type==='background'){const dx=(x/w-.5)/.4,dy=(y/h-.52)/.48;q=1-clamp01(1-Math.hypot(dx,dy));}else if(m.type==='sky'){const blue=b>r*1.03&&b>g*.96; q=(y/h<.58?(1-y/h/.58):0)*(blue?1:.35);}else if(m.type==='radial'){const dx=(x/w-m.x/100),dy=(y/h-m.y/100),r=Math.hypot(dx,dy);q=1-clamp01((r-m.size/250)/Math.max(.01,m.feather/100));}else if(m.type==='linear'){const a=m.angle*Math.PI/180;const d=(x/w-m.x/100)*Math.cos(a)+(y/h-m.y/100)*Math.sin(a);q=clamp01(.5-d/(Math.max(.02,m.feather/100)));}else if(m.type==='luminance'){const l=lum/255;q=l>=m.rangeMin/100&&l<=m.rangeMax/100?1:0;}return m.invert?1-q:q;}
export function renderImage(src:CanvasImageSource,canvas:HTMLCanvasElement,a:Adjustments,max=1800,lut?:Lut3D|null,lutAmount=100,overlay?:OverlaySettings,frame:FrameStyle='none',blur?:BlurSettings,fx?:LightFxSettings,mask?:MaskSettings,retouch?:RetouchSettings,stylize?:StylizeSettings,frameSettings:FrameSettings=defaultFrameSettings){
 const sw=(src as any).naturalWidth||(src as any).videoWidth||(src as any).width,sh=(src as any).naturalHeight||(src as any).videoHeight||(src as any).height,scale=Math.min(1,max/Math.max(sw,sh));canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(src,0,0,canvas.width,canvas.height);
 const im=ctx.getImageData(0,0,canvas.width,canvas.height),d=im.data,basePixels=new Uint8ClampedArray(im.data),exp=Math.pow(2,a.exposure/50),gamma=Math.max(.25,1-a.gamma/150),contrast=(259*(a.contrast+255))/(255*(259-a.contrast)),sat=1+a.saturation/100,vib=1+a.vibrance/130,temp=a.temperature*.45,tint=a.tint*.35,fade=a.fade*.55,lutMix=lut?clamp01(lutAmount/100):0;
 for(let i=0;i<d.length;i+=4){const p=i/4,x=p%canvas.width,y=Math.floor(p/canvas.width);let r=d[i],g=d[i+1],b=d[i+2];r=(r*exp+a.brightness*.7);g=(g*exp+a.brightness*.7);b=(b*exp+a.brightness*.7);r=255*Math.pow(clamp01(r/255),gamma);g=255*Math.pow(clamp01(g/255),gamma);b=255*Math.pow(clamp01(b/255),gamma);r=contrast*(r-128)+128;g=contrast*(g-128)+128;b=contrast*(b-128)+128;let lum=.2126*r+.7152*g+.0722*b;const localSat=sat*(1+(1-Math.abs(lum-128)/128)*(vib-1));r=lum+(r-lum)*localSat;g=lum+(g-lum)*localSat;b=lum+(b-lum)*localSat;r+=temp+tint*.35;g-=tint*.2;b-=temp-tint*.35;lum=.2126*r+.7152*g+.0722*b;const shadow=Math.max(0,1-lum/128),hi=Math.max(0,(lum-128)/127);const shv=a.shadows*.55*shadow+a.blacks*.35*shadow,hh=a.highlights*.45*hi+a.whites*.35*hi;r+=shv+hh;g+=shv+hh;b+=shv+hh;const cboost=(a.clarity*.12+a.dehaze*.18+a.localContrast*.14+a.microContrast*.1);r+=(r-lum)*cboost/100;g+=(g-lum)*cboost/100;b+=(b-lum)*cboost/100;const density=1+a.colorDensity/180;r=128+(r-128)*density;g=128+(g-128)*density;b=128+(b-128)*density;if(a.monochrome>0){const m=lum,amt=a.monochrome/100;r=r*(1-amt)+m*amt;g=g*(1-amt)+m*amt;b=b*(1-amt)+m*amt;}r=r*(1-fade/100)+fade;g=g*(1-fade/100)+fade;b=b*(1-fade/100)+fade;if(mask){const mw=maskWeight(x,y,canvas.width,canvas.height,mask,lum,r,g,b);if(mw){const me=Math.pow(2,(mask.exposure*mw)/50),mc=1+(mask.contrast*mw)/100,ms=1+(mask.saturation*mw)/100;r*=me;g*=me;b*=me;r=(r-128)*mc+128;g=(g-128)*mc+128;b=(b-128)*mc+128;const ml=.2126*r+.7152*g+.0722*b;r=ml+(r-ml)*ms+mask.temperature*.35*mw;g=ml+(g-ml)*ms;b=ml+(b-ml)*ms-mask.temperature*.35*mw;}}
 if(lut&&lutMix){const q=sampleLut(lut,clamp(r)/255,clamp(g)/255,clamp(b)/255);r=r*(1-lutMix)+q[0]*255*lutMix;g=g*(1-lutMix)+q[1]*255*lutMix;b=b*(1-lutMix)+q[2]*255*lutMix;}
 if(a.noiseReduction>0&&x>0&&x<canvas.width-1&&y>0&&y<canvas.height-1){const q=Math.min(.82,a.noiseReduction/125);let rr=0,gg=0,bb=0,nc=0;for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++){const j=((y+yy)*canvas.width+x+xx)*4;rr+=basePixels[j];gg+=basePixels[j+1];bb+=basePixels[j+2];nc++}r=r*(1-q)+(rr/nc)*q;g=g*(1-q)+(gg/nc)*q;b=b*(1-q)+(bb/nc)*q;}
 if(a.colorNoiseReduction>0){const q=Math.min(.78,a.colorNoiseReduction/128),l=.2126*r+.7152*g+.0722*b;r=r*(1-q)+l*q;g=g*(1-q)+l*q;b=b*(1-q)+l*q;}
 if(a.grain>0){const size=Math.max(1,Math.round(1+(a.grainSize||35)/18)),gx=Math.floor(x/size),gy=Math.floor(y/size);const hash=(Math.imul(gx,374761393)^Math.imul(gy,668265263)^0x9e3779b9)>>>0;const seed=((hash^(hash>>>13))*1274126177>>>0)/4294967295;const rough=.35+(a.grainRoughness||50)/100*.95;const tonal=lum<85?(a.shadowGrain||100)/100:lum>175?(a.highlightGrain||35)/100:(a.midtoneGrain||70)/100;const n=(seed-.5)*a.grain*1.15*rough*tonal;const color=(a.grainColor||0)/100;r+=n*(1+color*.35);g+=n*(1-color*.12);b+=n*(1+color*.22);}d[i]=clamp(r);d[i+1]=clamp(g);d[i+2]=clamp(b)}ctx.putImageData(im,0,0);
 if(a.vignette>0){const gr=ctx.createRadialGradient(canvas.width/2,canvas.height/2,Math.min(canvas.width,canvas.height)*.2,canvas.width/2,canvas.height/2,Math.max(canvas.width,canvas.height)*.68);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,`rgba(0,0,0,${Math.min(.85,a.vignette/100)})`);ctx.fillStyle=gr;ctx.fillRect(0,0,canvas.width,canvas.height)}
 if(retouch){applyRetouch(ctx,canvas,retouch);}
 if(stylize&&stylize.type!=='none'&&stylize.intensity>0)applyStylize(ctx,canvas,stylize);
 if(blur&&blur.type!=='none'&&blur.amount>0){if(blur.type==='bokeh'||blur.type==='tilt')applyDepthOfField({canvas,focusY:blur.centerY/100,focusRange:Math.max(.04,blur.falloff/100),maxRadius:Math.max(2,blur.radius),strength:blur.amount/100});else applyBlur(ctx,canvas,blur);}
 if(a.glow>0||a.bloom>0||a.halation>0)applyGlobalLightEffects(ctx,canvas,a.glow,a.bloom,a.halation);
 if(fx&&fx.type!=='none'&&fx.intensity>0){if(fx.type==='lensflare'||fx.type==='streak'||fx.type==='glow')applyCreativeLightFX({canvas,type:fx.type,sourceX:fx.x/100,sourceY:fx.y/100,color:fx.color,intensity:(fx.intensity/100)*(fx.opacity/100),scale:fx.scale/100,rotation:fx.rotation});else drawLightFx(ctx,canvas.width,canvas.height,fx);}
 if(overlay?.image){const iw=overlay.image.naturalWidth,ih=overlay.image.naturalHeight,s=Math.min(canvas.width/iw,canvas.height/ih)*(overlay.scale/100);ctx.save();ctx.globalAlpha=overlay.opacity/100;ctx.globalCompositeOperation=(overlay.mode==='normal'?'source-over':overlay.mode) as GlobalCompositeOperation;ctx.filter=`blur(${overlay.blur}px) saturate(${overlay.saturation}%)`;ctx.translate(canvas.width*(overlay.x/100),canvas.height*(overlay.y/100));ctx.rotate(overlay.rotation*Math.PI/180);ctx.scale(overlay.flipX?-1:1,overlay.flipY?-1:1);ctx.drawImage(overlay.image,-iw*s/2,-ih*s/2,iw*s,ih*s);ctx.restore()}drawFrame(ctx,canvas.width,canvas.height,frame,frameSettings);
}



function applyStylize(ctx:CanvasRenderingContext2D,canvas:HTMLCanvasElement,s:StylizeSettings){
 const w=canvas.width,h=canvas.height,src=ctx.getImageData(0,0,w,h),base=new Uint8ClampedArray(src.data),out=src.data;
 const levels=Math.max(2,Math.min(24,Math.round(s.colorLevels))),step=255/(levels-1),mix=clamp01(s.intensity/100);
 const sat=1+s.saturation/100,con=1+s.contrast/100;
 const gray=(i:number)=>.2126*base[i]+.7152*base[i+1]+.0722*base[i+2];
 const edgeAt=(x:number,y:number)=>{x=Math.max(1,Math.min(w-2,x));y=Math.max(1,Math.min(h-2,y));const i=(y*w+x)*4;
  const tl=gray(i-w*4-4),tc=gray(i-w*4),tr=gray(i-w*4+4),ml=gray(i-4),mr=gray(i+4),bl=gray(i+w*4-4),bc=gray(i+w*4),br=gray(i+w*4+4);
  const gx=-tl+tr-2*ml+2*mr-bl+br,gy=-tl-2*tc-tr+bl+2*bc+br;return Math.min(255,Math.hypot(gx,gy));};
 const c1=hexRgb(s.shadowColor),c2=hexRgb(s.highlightColor);
 const brush=Math.max(1,Math.round(s.brushSize||5));
 const sampleOil=(x:number,y:number)=>{const hist=new Uint16Array(16),rs=new Float32Array(16),gs=new Float32Array(16),bs=new Float32Array(16);const r=Math.max(1,Math.round(brush/2));for(let yy=-r;yy<=r;yy+=Math.max(1,Math.floor(r/2)))for(let xx=-r;xx<=r;xx+=Math.max(1,Math.floor(r/2))){const sx=Math.max(0,Math.min(w-1,x+xx)),sy=Math.max(0,Math.min(h-1,y+yy)),j=(sy*w+sx)*4,l=Math.min(15,Math.floor(gray(j)/16));hist[l]++;rs[l]+=base[j];gs[l]+=base[j+1];bs[l]+=base[j+2];}let best=0;for(let k=1;k<16;k++)if(hist[k]>hist[best])best=k;const n=Math.max(1,hist[best]);return[rs[best]/n,gs[best]/n,bs[best]/n] as [number,number,number]};
 const light=(s.lightAngle||315)*Math.PI/180,lx=Math.cos(light),ly=Math.sin(light);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;let r=base[i],g=base[i+1],b=base[i+2],lum=.2126*r+.7152*g+.0722*b,edge=edgeAt(x,y);
  if(s.smoothness>0&&x>0&&x<w-1&&y>0&&y<h-1){const q=s.smoothness/100*.58;let rr=0,gg=0,bb=0,n=0;for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++){const j=((y+yy)*w+x+xx)*4;rr+=base[j];gg+=base[j+1];bb+=base[j+2];n++;}r=r*(1-q)+(rr/n)*q;g=g*(1-q)+(gg/n)*q;b=b*(1-q)+(bb/n)*q;lum=.2126*r+.7152*g+.0722*b;}
  if(s.type==='oilpaint'){
   const o=sampleOil(x,y),detail=clamp01((s.detail||55)/100),texture=clamp01((s.texture||35)/100);r=o[0]*(1-detail*.35)+r*detail*.35;g=o[1]*(1-detail*.35)+g*detail*.35;b=o[2]*(1-detail*.35)+b*detail*.35;lum=.2126*r+.7152*g+.0722*b;const n=((Math.sin(x*.55)+Math.cos(y*.47)+Math.sin((x+y)*.21))/3)*18*texture;r+=n;g+=n*.82;b+=n*.62;r=lum+(r-lum)*sat;g=lum+(g-lum)*sat;b=lum+(b-lum)*sat;r=(r-128)*con+128;g=(g-128)*con+128;b=(b-128)*con+128;
  }else if(s.type==='metallic'){
   // Material Engine V3.0.6: luminance-derived normals, coloured metal ramp,
   // directional specular bands and an adaptive subject mask. This avoids the
   // old grey/yellow tint look and produces a more dimensional logo/product finish.
   const left=gray((y*w+Math.max(0,x-1))*4),right=gray((y*w+Math.min(w-1,x+1))*4),up=gray((Math.max(0,y-1)*w+x)*4),down=gray((Math.min(h-1,y+1)*w+x)*4);
   const depth=clamp01((s.depth||55)/100),metal=clamp01((s.metalness||75)/100),rough=clamp01((s.smoothness||35)/100);
   const nx=(left-right)/Math.max(80,220-depth*100),ny=(up-down)/Math.max(80,220-depth*100),nz=.58+rough*.34;
   const nlen=Math.max(.001,Math.hypot(nx,ny,nz)),nnx=nx/nlen,nny=ny/nlen,nnz=nz/nlen;
   const nd=Math.max(-1,Math.min(1,nnx*lx+nny*ly+nnz*.58));
   const viewSpec=Math.pow(Math.max(0,nd),Math.max(3,18-rough*13));
   const rim=Math.pow(clamp01(edge/180),.72)*(s.highlightStrength||68)/100;
   const bevelLight=Math.max(0,nd)*depth,bevelShadow=Math.max(0,-nd)*depth;
   const shadowCol=c1,highlightCol=c2;
   // Tone ramp: shadow colour -> neutral mid metal -> highlight colour.
   const tone=clamp01((lum/255)*.68+.16+bevelLight*.22-bevelShadow*.28);
   const mid=[(shadowCol[0]+highlightCol[0])*.42,(shadowCol[1]+highlightCol[1])*.42,(shadowCol[2]+highlightCol[2])*.42];
   const ramp=(channel:number)=>tone<.5?shadowCol[channel]*(1-tone*2)+mid[channel]*(tone*2):mid[channel]*(2-tone*2)+highlightCol[channel]*(tone*2-1);
   let mr=ramp(0),mg=ramp(1),mb=ramp(2);
   const spec=(viewSpec*(s.highlightStrength||68)*2.05+rim*84)*(0.45+metal*.75);
   const shade=bevelShadow*(s.shadowStrength||62)*1.18;
   // Directional reflection band gives chrome/gold a polished studio-light sweep.
   const axis=(x/w-.5)*Math.cos(light)+(y/h-.5)*Math.sin(light);
   const band=Math.exp(-Math.pow((axis-.08)/(0.10+rough*.20),2))*(s.highlightStrength||68)*.72;
   const brushed=((Math.sin((x*Math.cos(light)+y*Math.sin(light))*(.10+(s.texture||0)*.006))+1)*.5-.5)*(s.texture||0)*.34*(1-rough*.65);
   mr+=spec+band+brushed-shade;mg+=spec+band+brushed*.82-shade;mb+=spec+band+brushed*.64-shade;
   // Adaptive subject mask: favour graphic edges, mid/high luminance and saturated product areas,
   // while preserving flat dark backgrounds.
   const chroma=Math.max(r,g,b)-Math.min(r,g,b);
   const subject=clamp01(edge/55)*.48+clamp01((lum-18)/115)*.34+clamp01(chroma/75)*.18;
   const materialMix=clamp01((.22+subject*.92)*metal);
   r=r*(1-materialMix)+mr*materialMix;g=g*(1-materialMix)+mg*materialMix;b=b*(1-materialMix)+mb*materialMix;
   const cc=1+(s.contrast||0)/100;r=(r-128)*cc+128;g=(g-128)*cc+128;b=(b-128)*cc+128;
  }else if(s.type==='sketch'){const v=Math.max(0,255-edge*1.7);r=g=b=s.invert?255-v:v;}
  else if(s.type==='ink'){const v=edge>s.threshold*1.8?0:255;r=g=b=s.invert?255-v:v;}
  else if(s.type==='duotone'){const t=clamp01(lum/255);r=c1[0]*(1-t)+c2[0]*t;g=c1[1]*(1-t)+c2[1]*t;b=c1[2]*(1-t)+c2[2]*t;}
  else {r=Math.round(r/step)*step;g=Math.round(g/step)*step;b=Math.round(b/step)*step;lum=.2126*r+.7152*g+.0722*b;r=lum+(r-lum)*sat;g=lum+(g-lum)*sat;b=lum+(b-lum)*sat;r=(r-128)*con+128;g=(g-128)*con+128;b=(b-128)*con+128;
   if(s.type==='comic'||s.type==='popart'){if(edge>s.edgeStrength*1.4){r*=.15;g*=.15;b*=.15;} if(s.halftone>0&&((x+y)%Math.max(2,Math.round(14-s.halftone/10)))===0&&lum<150){r*=.72;g*=.72;b*=.72;} if(s.type==='popart'){const band=Math.floor(lum/64);const pal=[[248,52,91],[30,217,180],[255,214,64],[89,94,255]][band];r=(r+pal[0])*.5;g=(g+pal[1])*.5;b=(b+pal[2])*.5;}}
   else if(s.type==='cartoon'){if(edge>s.edgeStrength*1.55){const k=Math.min(.9,s.edgeStrength/100);r*=1-k;g*=1-k;b*=1-k;}}
  }
  out[i]=base[i]*(1-mix)+clamp(r)*mix;out[i+1]=base[i+1]*(1-mix)+clamp(g)*mix;out[i+2]=base[i+2]*(1-mix)+clamp(b)*mix;
 }
 ctx.putImageData(src,0,0);
}
function hexRgb(hex:string):[number,number,number]{const h=hex.replace('#','');const n=parseInt(h.length===3?h.split('').map(x=>x+x).join(''):h,16);return[(n>>16)&255,(n>>8)&255,n&255]}

function applyRetouch(ctx:CanvasRenderingContext2D,canvas:HTMLCanvasElement,r:RetouchSettings){
 const w=canvas.width,h=canvas.height,source=copyCanvas(canvas);
 const makeBlur=(strength:number)=>{const c=document.createElement('canvas'),factor=Math.max(.08,1-strength/112);c.width=Math.max(1,Math.round(w*factor));c.height=Math.max(1,Math.round(h*factor));const x=c.getContext('2d')!;x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(source,0,0,c.width,c.height);const o=document.createElement('canvas');o.width=w;o.height=h;const ox=o.getContext('2d')!;ox.imageSmoothingEnabled=true;ox.imageSmoothingQuality='high';ox.drawImage(c,0,0,w,h);return ox.getImageData(0,0,w,h).data};
 const original=ctx.getImageData(0,0,w,h),d=original.data,medium=r.smoothing>0?makeBlur(Math.max(1,r.medium)):null,large=r.smoothing>0?makeBlur(Math.max(1,r.large)):null;
 for(let i=0;i<d.length;i+=4){let rr=d[i],g=d[i+1],b=d[i+2];const baseLum=.2126*rr+.7152*g+.0722*b;const skin=rr>g*1.015&&g>b*.88&&rr>b*1.06&&rr>52&&g>30;const mask=r.useMask?(skin?1:.12):1;const skinTone=(r.skinTone||0)/100,shine=(r.shineReduction||0)/100,recovery=(r.skinRecovery||0)/100,texture=(r.skinTexture||0)/100;
  if(medium&&large&&r.smoothing>0){const ml=.2126*medium[i]+.7152*medium[i+1]+.0722*medium[i+2],diff=Math.abs(baseLum-ml),gate=clamp01(1-diff/Math.max(4,8+r.threshold*1.45)),mix=clamp01(r.smoothing/85)*mask*gate,uniform=clamp01(r.uniformity/100);const tr=medium[i]*(1-uniform)+large[i]*uniform,tg=medium[i+1]*(1-uniform)+large[i+1]*uniform,tb=medium[i+2]*(1-uniform)+large[i+2]*uniform;rr=rr*(1-mix)+tr*mix;g=g*(1-mix)+tg*mix;b=b*(1-mix)+tb*mix;}
  let lum=.2126*rr+.7152*g+.0722*b;
  if(r.softness>0&&medium){const q=r.softness/100*.68*mask;rr=rr*(1-q)+medium[i]*q;g=g*(1-q)+medium[i+1]*q;b=b*(1-q)+medium[i+2]*q;lum=.2126*rr+.7152*g+.0722*b;}
  if(r.sharpness>0&&medium){const q=r.sharpness/100*1.05;rr+=(rr-medium[i])*q;g+=(g-medium[i+1])*q;b+=(b-medium[i+2])*q;}
  if(skin){const red=r.redness/100;rr-=Math.max(0,rr-g)*red*1.05;g+=Math.max(0,rr-g)*red*.15;const restore=r.textureRestore/100;rr+=(rr-lum)*restore*.42;g+=(g-lum)*restore*.42;b+=(b-lum)*restore*.42;}
  if(r.eyeBrightness>0&&lum<115&&b>g*.72){const q=r.eyeBrightness/100;rr+=30*q;g+=36*q;b+=48*q;}if(r.teethWhiten>0&&rr>150&&g>135&&b<g){const q=r.teethWhiten/100,av=(rr+g+b)/3;rr=rr*(1-q*.35)+av*q*.35+20*q;g=g*(1-q*.35)+av*q*.35+20*q;b=b*(1-q*.55)+av*q*.55+34*q;}if(r.dodge>0){const q=r.dodge/100*Math.max(0,1-Math.abs(lum-150)/150);rr+=18*q;g+=18*q;b+=18*q;}if(r.burn>0){const q=r.burn/100*Math.max(0,1-Math.abs(lum-90)/150);rr-=16*q;g-=16*q;b-=16*q;}if(r.blemish>0&&skin){const avg=(rr+g+b)/3,q=r.blemish/100*.18;rr=rr*(1-q)+avg*q;g=g*(1-q)+avg*q;b=b*(1-q)+avg*q;}
  rr+=r.warmth*.4+r.tint*.2;g-=r.tint*.1;b-=r.warmth*.24-r.tint*.12;rr+=r.brightness*.7;g+=r.brightness*.7;b+=r.brightness*.7;const cc=1+r.contrast/100;rr=(rr-128)*cc+128;g=(g-128)*cc+128;b=(b-128)*cc+128;rr+=skinTone*10*mask;g+=skinTone*4*mask;b-=skinTone*6*mask;const hi=Math.max(0,(baseLum-180)/75)*shine*28*mask;rr-=hi;g-=hi;b-=hi;const rec=(rr-baseLum)*recovery*.18*mask,tex=(rr-baseLum)*texture*.22*mask;rr+=rec+tex;g+=(g-baseLum)*(recovery+texture)*.12*mask;b+=(b-baseLum)*(recovery+texture)*.12*mask;const eyeBoost=((r.eyeContrast||0)+(r.eyeSharpness||0)+(r.catchLight||0))*0.09;const eyeZone=(i/4%canvas.width>canvas.width*.28&&i/4%canvas.width<canvas.width*.72&&Math.floor((i/4)/canvas.width)>canvas.height*.18&&Math.floor((i/4)/canvas.width)<canvas.height*.42)?1:0;rr+=eyeBoost*eyeZone;g+=eyeBoost*eyeZone;b+=eyeBoost*eyeZone;const faceC=1+(r.faceContrast||0)/135,faceSoft=(r.faceSoftness||0)/100;rr=(rr-128)*faceC+128;g=(g-128)*faceC+128;b=(b-128)*faceC+128;rr=rr*(1-faceSoft*.18)+baseLum*faceSoft*.18;g=g*(1-faceSoft*.18)+baseLum*faceSoft*.18;b=b*(1-faceSoft*.18)+baseLum*faceSoft*.18;d[i]=clamp(rr);d[i+1]=clamp(g);d[i+2]=clamp(b);
 }
 ctx.putImageData(original,0,0);
}
function copyCanvas(source:HTMLCanvasElement){
 const c=document.createElement('canvas');c.width=source.width;c.height=source.height;c.getContext('2d')!.drawImage(source,0,0);return c;
}
function applyBlur(ctx:CanvasRenderingContext2D,canvas:HTMLCanvasElement,blur:BlurSettings){
 const w=canvas.width,h=canvas.height,source=copyCanvas(canvas),effect=document.createElement('canvas');effect.width=w;effect.height=h;const e=effect.getContext('2d')!;
 const radius=Math.max(1,blur.radius),amount=clamp01(blur.amount/100),cx=w*blur.centerX/100,cy=h*blur.centerY/100;
 e.clearRect(0,0,w,h);
 if(blur.type==='gaussian'){
  // Robust Gaussian-style blur that does not depend on CanvasRenderingContext2D.filter.
  // Some mobile browsers/WebViews silently ignore ctx.filter = 'blur(...)'.
  // Progressive downsample + upscale creates a strong, smooth blur everywhere.
  const passes=Math.max(2,Math.min(6,Math.ceil(radius/10)+1));
  let current:HTMLCanvasElement=source;
  const buffers:HTMLCanvasElement[]=[];
  for(let pass=0;pass<passes;pass++){
   const factor=Math.max(.08,1-(radius/(radius+18))*(pass+1)/passes);
   const small=document.createElement('canvas');
   small.width=Math.max(1,Math.round(w*factor));
   small.height=Math.max(1,Math.round(h*factor));
   const sc=small.getContext('2d')!;
   sc.imageSmoothingEnabled=true;
   sc.imageSmoothingQuality='high';
   sc.drawImage(current,0,0,current.width,current.height,0,0,small.width,small.height);
   buffers.push(small);
   current=small;
  }
  e.imageSmoothingEnabled=true;
  e.imageSmoothingQuality='high';
  e.drawImage(current,0,0,current.width,current.height,0,0,w,h);
 }else if(blur.type==='motion'){
  const a=blur.angle*Math.PI/180,samples=Math.max(7,Math.min(31,Math.round(radius*1.2)));e.globalAlpha=1/samples;
  for(let i=0;i<samples;i++){const t=i/(samples-1)-.5,dist=t*radius*2.2;e.drawImage(source,Math.cos(a)*dist,Math.sin(a)*dist)}e.globalAlpha=1;
 }else if(blur.type==='zoom'){
  const samples=Math.max(8,Math.min(28,Math.round(radius)));e.globalAlpha=1/samples;
  for(let i=0;i<samples;i++){const t=i/(samples-1),scale=1+t*radius/220;e.save();e.translate(cx,cy);e.scale(scale,scale);e.translate(-cx,-cy);e.drawImage(source,0,0);e.restore()}e.globalAlpha=1;
 }else if(blur.type==='radial'){
  const samples=Math.max(10,Math.min(36,Math.round(radius*1.2))),span=(radius/180)*Math.PI;e.globalAlpha=1/samples;
  for(let i=0;i<samples;i++){const t=i/(samples-1)-.5;e.save();e.translate(cx,cy);e.rotate(t*span);e.translate(-cx,-cy);e.drawImage(source,0,0);e.restore()}e.globalAlpha=1;
 }else if(blur.type==='tilt'){
  e.filter=`blur(${radius}px)`;e.drawImage(source,0,0);e.filter='none';
  const focus=Math.max(12,h*(1-blur.falloff/100)*.42),feather=Math.max(18,h*(blur.falloff/100)*.35),y=cy;
  e.globalCompositeOperation='destination-out';
  const g=e.createLinearGradient(0,y-focus-feather,0,y+focus+feather);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.24,'rgba(0,0,0,1)');g.addColorStop(.5,'rgba(0,0,0,1)');g.addColorStop(.76,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');e.fillStyle=g;e.fillRect(0,y-focus-feather,w,(focus+feather)*2);e.globalCompositeOperation='source-over';
 }else if(blur.type==='dream'){
  e.filter=`blur(${Math.max(3,radius*1.35)}px) saturate(115%) brightness(108%)`;e.drawImage(source,0,0);e.filter='none';e.globalCompositeOperation='screen';e.globalAlpha=.35;e.drawImage(source,0,0);e.globalAlpha=1;e.globalCompositeOperation='source-over';
 }
 ctx.save();ctx.globalAlpha=amount;ctx.drawImage(effect,0,0);ctx.restore();
}

function makeCanvas(w:number,h:number){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function brightPass(source:HTMLCanvasElement,threshold:number,tint?:[number,number,number]){const c=makeCanvas(source.width,source.height),x=c.getContext('2d',{willReadFrequently:true})!;x.drawImage(source,0,0);const im=x.getImageData(0,0,c.width,c.height),d=im.data;for(let i=0;i<d.length;i+=4){const l=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2],q=clamp01((l-threshold)/Math.max(1,255-threshold));if(tint){d[i]=tint[0]*q;d[i+1]=tint[1]*q;d[i+2]=tint[2]*q}else{d[i]*=q;d[i+1]*=q;d[i+2]*=q}d[i+3]=Math.round(255*q)}x.putImageData(im,0,0);return c}
function applyGlobalLightEffects(ctx:CanvasRenderingContext2D,canvas:HTMLCanvasElement,glow:number,bloom:number,halation:number){const src=makeCanvas(canvas.width,canvas.height);src.getContext('2d')!.drawImage(canvas,0,0);if(glow>0){ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=Math.min(.5,glow/180);ctx.filter=`blur(${Math.max(2,glow/7)}px)`;ctx.drawImage(src,0,0);ctx.restore()}if(bloom>0){const pass=brightPass(src,150);ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=Math.min(.9,bloom/105);ctx.filter=`blur(${Math.max(4,bloom/3.8)}px)`;ctx.drawImage(pass,0,0);ctx.restore()}if(halation>0){const pass=brightPass(src,165,[255,46,12]);ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=Math.min(.82,halation/110);ctx.filter=`blur(${Math.max(3,halation/4.2)}px)`;ctx.drawImage(pass,Math.max(1,halation/45),0);ctx.restore()}}
function drawLightFx(ctx:CanvasRenderingContext2D,w:number,h:number,fx:LightFxSettings){const opacity=clamp01(fx.opacity/100)*clamp01(fx.intensity/100),x=w*fx.x/100,y=h*fx.y/100,r=Math.max(w,h)*Math.max(.08,fx.scale/180);if(fx.type==='bloom'){const src=makeCanvas(w,h);src.getContext('2d')!.drawImage(ctx.canvas,0,0);const pass=brightPass(src,135);ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=Math.min(1,opacity*1.35);ctx.filter=`blur(${Math.max(5,r*.11)}px)`;ctx.drawImage(pass,0,0);ctx.restore();return}if(fx.type==='halation'){const src=makeCanvas(w,h);src.getContext('2d')!.drawImage(ctx.canvas,0,0);const pass=brightPass(src,155,[255,42,10]);ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=Math.min(1,opacity*1.18);ctx.filter=`blur(${Math.max(4,r*.085)}px)`;ctx.drawImage(pass,Math.max(1,r*.01),0);ctx.restore();return}if(fx.type==='neon'){const src=makeCanvas(w,h);src.getContext('2d')!.drawImage(ctx.canvas,0,0);const pass=brightPass(src,115,hexRgb(fx.color));ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=Math.min(1,opacity*1.35);ctx.filter=`blur(${Math.max(6,r*.12)}px)`;ctx.drawImage(pass,0,0);ctx.filter=`blur(${Math.max(2,r*.035)}px)`;ctx.globalAlpha=Math.min(1,opacity*.9);ctx.drawImage(pass,0,0);ctx.restore();return}ctx.save();ctx.globalAlpha=opacity;ctx.globalCompositeOperation='screen';if(fx.type==='flare'||fx.type==='leak'||fx.type==='burn'){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,fx.color);g.addColorStop(.35,fx.type==='leak'?fx.color:'rgba(255,220,160,.55)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}else if(fx.type==='rays'){ctx.translate(x,y);ctx.rotate(fx.rotation*Math.PI/180);for(let i=0;i<12;i++){ctx.rotate(Math.PI/6);const g=ctx.createLinearGradient(0,0,r,0);g.addColorStop(0,fx.color);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,-r*.03);ctx.lineTo(r,r*.09);ctx.lineTo(r,-r*.09);ctx.closePath();ctx.fill();}}ctx.restore()}
function roundedRectPath(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){const rr=Math.max(0,Math.min(r,Math.min(w,h)/2));ctx.beginPath();ctx.roundRect(x,y,w,h,rr)}
function drawFrame(ctx:CanvasRenderingContext2D,w:number,h:number,frame:FrameStyle,settings:FrameSettings){
 if(frame==='none')return;
 const scale=Math.min(w,h)/1000;
 const thickness=Math.max(2,settings.thickness*scale);
 const inset=Math.max(thickness/2,settings.inset*scale+thickness/2);
 const radius=Math.max(0,settings.radius*scale);
 const alpha=Math.max(0,Math.min(1,settings.opacity/100));
 const angle=settings.angle*Math.PI/180;
 const cx=w/2,cy=h/2,len=Math.abs(w*Math.cos(angle))+Math.abs(h*Math.sin(angle));
 const x0=cx-Math.cos(angle)*len/2,y0=cy-Math.sin(angle)*len/2,x1=cx+Math.cos(angle)*len/2,y1=cy+Math.sin(angle)*len/2;
 const gradient=ctx.createLinearGradient(x0,y0,x1,y1);gradient.addColorStop(0,settings.color1);gradient.addColorStop(1,settings.color2);
 ctx.save();ctx.globalAlpha=alpha;ctx.lineJoin='round';ctx.lineCap='round';
 if(frame==='minimal'){
  ctx.strokeStyle=settings.color1;ctx.lineWidth=thickness;roundedRectPath(ctx,inset,inset,w-inset*2,h-inset*2,radius);ctx.stroke();
 }else if(frame==='gradient'||frame==='neon'||frame==='glass'){
  if(frame==='neon'&&settings.glow>0){ctx.save();ctx.globalAlpha=alpha*.9;ctx.strokeStyle=gradient;ctx.lineWidth=thickness;ctx.shadowColor=settings.color2;ctx.shadowBlur=settings.glow*scale*2.4;roundedRectPath(ctx,inset,inset,w-inset*2,h-inset*2,radius);ctx.stroke();ctx.restore()}
  if(frame==='glass'){ctx.save();ctx.globalAlpha=alpha*.22;ctx.strokeStyle='rgba(255,255,255,.95)';ctx.lineWidth=thickness*1.8;ctx.shadowColor=settings.color1;ctx.shadowBlur=settings.glow*scale;roundedRectPath(ctx,inset,inset,w-inset*2,h-inset*2,radius);ctx.stroke();ctx.restore()}
  ctx.strokeStyle=gradient;ctx.lineWidth=thickness;roundedRectPath(ctx,inset,inset,w-inset*2,h-inset*2,radius);ctx.stroke();
 }else if(frame==='double'){
  ctx.strokeStyle=gradient;ctx.lineWidth=thickness;roundedRectPath(ctx,inset,inset,w-inset*2,h-inset*2,radius);ctx.stroke();
  const gap=thickness*1.25;ctx.globalAlpha=alpha*.65;ctx.lineWidth=Math.max(1,thickness*.28);roundedRectPath(ctx,inset+gap,inset+gap,w-(inset+gap)*2,h-(inset+gap)*2,Math.max(0,radius-gap*.35));ctx.stroke();
 }else if(frame==='cinema'){
  const bar=Math.max(thickness*1.7,h*.045);ctx.fillStyle=gradient;ctx.fillRect(0,0,w,bar);ctx.fillRect(0,h-bar,w,bar);
 }
 ctx.restore();
}
export function histogram(canvas:HTMLCanvasElement){const c=canvas.getContext('2d')!,d=c.getImageData(0,0,canvas.width,canvas.height).data,b=[new Uint32Array(256),new Uint32Array(256),new Uint32Array(256)];for(let i=0;i<d.length;i+=16){b[0][d[i]]++;b[1][d[i+1]]++;b[2][d[i+2]]++;}return b}


// --- Smart Look trilinear renderer -------------------------------------------
export interface SmartLutRenderOptions {
 outputCanvas: HTMLCanvasElement;
 sourceImage: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; width?: number; height?: number };
 lut: LUT3D;
 /** Preview scale. Full-quality export should use 1. */
 scale?: number;
 /** Optional cooperative yield interval for large images. */
 yieldEveryRows?: number;
}

function smartSourceSize(source:SmartLutRenderOptions['sourceImage']):[number,number]{
 const width=Number(source.naturalWidth||source.videoWidth||source.width||0);
 const height=Number(source.naturalHeight||source.videoHeight||source.height||0);
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw new Error('Ungültige Bildabmessungen.');
 return[Math.round(width),Math.round(height)];
}

/** Trilinear sampling with DOMAIN_MIN / DOMAIN_MAX support. */
export function sampleSmart3DLUT(lut:LUT3D,r:number,g:number,b:number):[number,number,number]{
 if(!Number.isInteger(lut.size)||lut.size<2||lut.data.length!==lut.size*lut.size*lut.size*3)throw new Error('Ungültige 3D-LUT.');
 const n=lut.size-1;
 const coord=(value:number,channel:number)=>{
  const min=lut.domainMin[channel],max=lut.domainMax[channel],range=max-min||1;
  return Math.max(0,Math.min(1,(value-min)/range))*n;
 };
 const x=coord(r,0),y=coord(g,1),z=coord(b,2);
 const x0=Math.floor(x),y0=Math.floor(y),z0=Math.floor(z);
 const x1=Math.min(n,x0+1),y1=Math.min(n,y0+1),z1=Math.min(n,z0+1);
 const tx=x-x0,ty=y-y0,tz=z-z0,size=lut.size,data=lut.data;
 const at=(cx:number,cy:number,cz:number,channel:number)=>data[(cz*size*size+cy*size+cx)*3+channel];
 const out:[number,number,number]=[0,0,0];
 for(let channel=0;channel<3;channel++){
  const c000=at(x0,y0,z0,channel),c100=at(x1,y0,z0,channel),c010=at(x0,y1,z0,channel),c110=at(x1,y1,z0,channel);
  const c001=at(x0,y0,z1,channel),c101=at(x1,y0,z1,channel),c011=at(x0,y1,z1,channel),c111=at(x1,y1,z1,channel);
  const c00=c000*(1-tx)+c100*tx,c10=c010*(1-tx)+c110*tx,c01=c001*(1-tx)+c101*tx,c11=c011*(1-tx)+c111*tx;
  out[channel]=(c00*(1-ty)+c10*ty)*(1-tz)+(c01*(1-ty)+c11*ty)*tz;
 }
 return out;
}

/** Synchronous preview renderer. */
export function renderImageWithSmartLUT(options:SmartLutRenderOptions):void{
 const {outputCanvas,sourceImage,lut,scale=1}=options;
 const [sourceWidth,sourceHeight]=smartSourceSize(sourceImage);
 const safeScale=Math.max(.05,Math.min(1,Number.isFinite(scale)?scale:1));
 const targetWidth=Math.max(1,Math.round(sourceWidth*safeScale)),targetHeight=Math.max(1,Math.round(sourceHeight*safeScale));
 const ctx=outputCanvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)throw new Error('Canvas 2D-Context konnte nicht erstellt werden.');
 outputCanvas.width=targetWidth;outputCanvas.height=targetHeight;
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(sourceImage,0,0,targetWidth,targetHeight);
 const imageData=ctx.getImageData(0,0,targetWidth,targetHeight),pixels=imageData.data;
 for(let i=0;i<pixels.length;i+=4){
  if(pixels[i+3]===0)continue;
  const [nr,ng,nb]=sampleSmart3DLUT(lut,pixels[i]/255,pixels[i+1]/255,pixels[i+2]/255);
  pixels[i]=Math.max(0,Math.min(255,Math.round(nr*255)));
  pixels[i+1]=Math.max(0,Math.min(255,Math.round(ng*255)));
  pixels[i+2]=Math.max(0,Math.min(255,Math.round(nb*255)));
 }
 ctx.putImageData(imageData,0,0);
}

/** Cooperative full-resolution renderer that yields between row blocks. */
export async function renderImageWithSmartLUTAsync(options:SmartLutRenderOptions):Promise<void>{
 const {outputCanvas,sourceImage,lut,scale=1,yieldEveryRows=96}=options;
 const [sourceWidth,sourceHeight]=smartSourceSize(sourceImage);
 const safeScale=Math.max(.05,Math.min(1,Number.isFinite(scale)?scale:1));
 const width=Math.max(1,Math.round(sourceWidth*safeScale)),height=Math.max(1,Math.round(sourceHeight*safeScale));
 const ctx=outputCanvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)throw new Error('Canvas 2D-Context konnte nicht erstellt werden.');
 outputCanvas.width=width;outputCanvas.height=height;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(sourceImage,0,0,width,height);
 const imageData=ctx.getImageData(0,0,width,height),pixels=imageData.data,block=Math.max(16,Math.round(yieldEveryRows));
 for(let y=0;y<height;y++){
  let i=y*width*4;
  const end=i+width*4;
  for(;i<end;i+=4){
   if(pixels[i+3]===0)continue;
   const [nr,ng,nb]=sampleSmart3DLUT(lut,pixels[i]/255,pixels[i+1]/255,pixels[i+2]/255);
   pixels[i]=Math.max(0,Math.min(255,Math.round(nr*255)));pixels[i+1]=Math.max(0,Math.min(255,Math.round(ng*255)));pixels[i+2]=Math.max(0,Math.min(255,Math.round(nb*255)));
  }
  if(y>0&&y%block===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
 }
 ctx.putImageData(imageData,0,0);
}

export function exportProcessedImage(canvas:HTMLCanvasElement,format:'image/png'|'image/jpeg'|'image/webp'='image/png',quality=1):Promise<Blob>{
 const safeQuality=Math.max(0,Math.min(1,quality));
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Fehler beim Exportieren des Bildes.')),format,safeQuality));
}
