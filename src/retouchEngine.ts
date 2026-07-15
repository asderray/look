export type RetouchBrushTool='heal'|'smooth';
export interface RetouchBrushOptions{canvas:HTMLCanvasElement;tool:RetouchBrushTool;x:number;y:number;brushSize:number;intensity:number;sourceOffsetX?:number;sourceOffsetY?:number}
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
export function applyRetouchBrush({canvas,tool,x,y,brushSize,intensity,sourceOffsetX=1.45,sourceOffsetY=0}:RetouchBrushOptions):void{
 const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return;
 const px=clamp(Math.round(x*canvas.width),0,canvas.width-1),py=clamp(Math.round(y*canvas.height),0,canvas.height-1);
 const radius=Math.max(2,Math.round(brushSize));const alpha=clamp(intensity,0,1);
 const sx=Math.max(0,px-radius),sy=Math.max(0,py-radius),ex=Math.min(canvas.width,px+radius),ey=Math.min(canvas.height,py+radius),w=ex-sx,h=ey-sy;if(w<2||h<2)return;
 if(tool==='heal'){
  const sampleX=clamp(Math.round(px+radius*sourceOffsetX),radius,canvas.width-radius),sampleY=clamp(Math.round(py+radius*sourceOffsetY),radius,canvas.height-radius);
  const patch=document.createElement('canvas');patch.width=radius*2;patch.height=radius*2;const p=patch.getContext('2d');if(!p)return;
  p.drawImage(canvas,sampleX-radius,sampleY-radius,radius*2,radius*2,0,0,radius*2,radius*2);
  const mask=document.createElement('canvas');mask.width=radius*2;mask.height=radius*2;const m=mask.getContext('2d');if(!m)return;
  m.drawImage(patch,0,0);m.globalCompositeOperation='destination-in';const g=m.createRadialGradient(radius,radius,radius*.12,radius,radius,radius);g.addColorStop(0,`rgba(0,0,0,${alpha})`);g.addColorStop(.72,`rgba(0,0,0,${alpha*.9})`);g.addColorStop(1,'rgba(0,0,0,0)');m.fillStyle=g;m.fillRect(0,0,radius*2,radius*2);
  ctx.drawImage(mask,px-radius,py-radius);return;
 }
 const image=ctx.getImageData(sx,sy,w,h),src=new Uint8ClampedArray(image.data),dst=image.data;
 const threshold=18+42*(1-alpha);const rr=radius*radius;
 for(let yy=1;yy<h-1;yy++)for(let xx=1;xx<w-1;xx++){
  const gx=sx+xx-px,gy=sy+yy-py,d2=gx*gx+gy*gy;if(d2>rr)continue;
  const idx=(yy*w+xx)*4,refR=src[idx],refG=src[idx+1],refB=src[idx+2];let rs=0,gs=0,bs=0,ws=0;
  for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){const ni=((yy+oy)*w+xx+ox)*4,dr=src[ni]-refR,dg=src[ni+1]-refG,db=src[ni+2]-refB,diff=Math.sqrt(dr*dr+dg*dg+db*db);if(diff<=threshold){const weight=1-diff/(threshold+1);rs+=src[ni]*weight;gs+=src[ni+1]*weight;bs+=src[ni+2]*weight;ws+=weight}}
  if(ws>0){const edge=Math.min(1,(radius-Math.sqrt(d2))/Math.max(1,radius*.35)),mix=alpha*edge;dst[idx]=Math.round(refR*(1-mix)+(rs/ws)*mix);dst[idx+1]=Math.round(refG*(1-mix)+(gs/ws)*mix);dst[idx+2]=Math.round(refB*(1-mix)+(bs/ws)*mix)}
 }
 ctx.putImageData(image,sx,sy);
}
