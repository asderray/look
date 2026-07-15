export interface DepthBlurOptions{canvas:HTMLCanvasElement;focusY:number;focusRange:number;maxRadius:number;strength:number}
function clone(source:HTMLCanvasElement){const c=document.createElement('canvas');c.width=source.width;c.height=source.height;c.getContext('2d')!.drawImage(source,0,0);return c}
function blurred(source:HTMLCanvasElement,radius:number){const w=source.width,h=source.height,small=document.createElement('canvas');const factor=Math.max(.06,1/(1+radius*.18));small.width=Math.max(1,Math.round(w*factor));small.height=Math.max(1,Math.round(h*factor));const s=small.getContext('2d')!;s.imageSmoothingEnabled=true;s.imageSmoothingQuality='high';s.drawImage(source,0,0,small.width,small.height);const out=document.createElement('canvas');out.width=w;out.height=h;const o=out.getContext('2d')!;o.imageSmoothingEnabled=true;o.imageSmoothingQuality='high';o.drawImage(small,0,0,w,h);return out}
export function applyDepthOfField({canvas,focusY,focusRange,maxRadius,strength}:DepthBlurOptions):void{
 const ctx=canvas.getContext('2d');if(!ctx)return;const w=canvas.width,h=canvas.height;if(!w||!h)return;
 const source=clone(canvas),far=blurred(source,Math.max(2,maxRadius)),mid=blurred(source,Math.max(1,maxRadius*.45));
 const center=Math.max(0,Math.min(1,focusY))*h,half=Math.max(.02,Math.min(1,focusRange))*h*.5,feather=Math.max(12,h*.16);
 ctx.save();ctx.globalAlpha=Math.max(0,Math.min(1,strength));ctx.drawImage(far,0,0);ctx.globalCompositeOperation='source-over';
 const mask=document.createElement('canvas');mask.width=w;mask.height=h;const m=mask.getContext('2d')!;const g=m.createLinearGradient(0,center-half-feather,0,center+half+feather);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.24,'rgba(0,0,0,.55)');g.addColorStop(.42,'rgba(0,0,0,1)');g.addColorStop(.58,'rgba(0,0,0,1)');g.addColorStop(.76,'rgba(0,0,0,.55)');g.addColorStop(1,'rgba(0,0,0,0)');m.fillStyle=g;m.fillRect(0,0,w,h);m.globalCompositeOperation='source-in';m.drawImage(source,0,0);
 ctx.drawImage(mask,0,0);ctx.globalAlpha=Math.max(0,Math.min(.55,strength*.5));ctx.drawImage(mid,0,0);ctx.globalAlpha=1;ctx.drawImage(mask,0,0);ctx.restore();
}
