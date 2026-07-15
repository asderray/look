import * as ort from 'onnxruntime-web';
import type {AiModelRecord,AiSettings,StylizeSettings} from './types';

const DB='gfx-look-ai-models';
const DB_VERSION=2;
const STORE='models';
const CHUNKS='modelChunks';
const CHUNK_SIZE=4*1024*1024;
const sessionCache=new Map<string,Promise<ort.InferenceSession>>();
let faceInferenceRunning=false;

function normalizeError(error:unknown,fallback:string){
 if(error instanceof DOMException){
  if(error.name==='QuotaExceededError')return new Error('Not enough browser storage for this ONNX model. Free storage or install a smaller model.');
  if(error.name==='InvalidStateError')return new Error('Local model storage is unavailable. Disable private browsing and reload the app.');
  if(error.name==='UnknownError')return new Error('The browser could not save the model. Check free device storage and try again.');
  return new Error(`${fallback} (${error.name}: ${error.message})`);
 }
 return error instanceof Error?error:new Error(fallback);
}

function openDb():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(!('indexedDB' in window)){reject(new Error('IndexedDB is not supported by this browser.'));return}
  const r=indexedDB.open(DB,DB_VERSION);
  r.onupgradeneeded=()=>{
   const db=r.result;
   if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'});
   if(!db.objectStoreNames.contains(CHUNKS)){
    const chunks=db.createObjectStore(CHUNKS,{keyPath:'key'});
    chunks.createIndex('modelId','modelId',{unique:false});
   }
  };
  r.onsuccess=()=>resolve(r.result);
  r.onerror=()=>reject(normalizeError(r.error,'Could not open local AI model storage.'));
  r.onblocked=()=>reject(new Error('AI model storage upgrade is blocked. Close other GFX Look tabs and reload.'));
 });
}

async function requestPersistentStorage(){
 try{if(navigator.storage?.persist)await navigator.storage.persist()}catch{/* optional */}
}

export async function listAiModels():Promise<AiModelRecord[]>{
 const db=await openDb();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).getAll();
  req.onsuccess=()=>resolve((req.result||[]).map((r:any)=>r.meta).filter(Boolean));
  req.onerror=()=>reject(normalizeError(req.error,'Could not read installed AI models.'));
 });
}

async function ensureCapacity(fileSize:number){
 try{
  const estimate=await navigator.storage?.estimate?.();
  if(estimate?.quota!=null&&estimate.usage!=null){
   const free=estimate.quota-estimate.usage;
   if(free<fileSize*1.25)throw new Error(`Not enough browser storage. Required about ${Math.ceil(fileSize/1024/1024)} MB, available about ${Math.max(0,Math.floor(free/1024/1024))} MB.`);
  }
 }catch(error){if(error instanceof Error&&error.message.startsWith('Not enough'))throw error}
}

export async function installAiModel(file:File):Promise<AiModelRecord>{
 if(!/\.(onnx|ort)$/i.test(file.name))throw new Error('Only .onnx or .ort models are supported.');
 if(file.size<1024)throw new Error('The selected model file is empty or invalid.');
 if(file.size>600*1024*1024)throw new Error('Model is larger than 600 MB.');
 await requestPersistentStorage();
 await ensureCapacity(file.size);
 let buffer:ArrayBuffer;
 try{buffer=await file.arrayBuffer()}catch(error){throw normalizeError(error,'Could not read the selected ONNX model.')}
 const bytes=new Uint8Array(buffer);
 const id=`model-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
 const chunkCount=Math.ceil(bytes.byteLength/CHUNK_SIZE);
 const meta:AiModelRecord={id,name:file.name.replace(/\.(onnx|ort)$/i,''),version:'1.0',size:file.size,createdAt:Date.now(),fileName:file.name,status:'installed'};
 const db=await openDb();
 try{
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction([STORE,CHUNKS],'readwrite');
   tx.objectStore(STORE).put({id,meta,storage:'chunks',chunkCount});
   const chunkStore=tx.objectStore(CHUNKS);
   for(let index=0;index<chunkCount;index++){
    const start=index*CHUNK_SIZE,end=Math.min(bytes.byteLength,start+CHUNK_SIZE);
    const data=bytes.slice(start,end).buffer;
    chunkStore.put({key:`${id}:${index}`,modelId:id,index,data});
   }
   tx.oncomplete=()=>resolve();
   tx.onerror=()=>reject(tx.error||new Error('IndexedDB write failed.'));
   tx.onabort=()=>reject(tx.error||new Error('IndexedDB transaction was aborted.'));
  });
 }catch(error){
  try{await deleteAiModel(id)}catch{/* cleanup best effort */}
  throw normalizeError(error,'ONNX model installation failed.');
 }
 return meta;
}

export async function deleteAiModel(id:string){
 for(const key of [...sessionCache.keys()])if(key===id||key.startsWith(`${id}:`))sessionCache.delete(key);
 const db=await openDb();
 await new Promise<void>((resolve,reject)=>{
  const tx=db.transaction([STORE,CHUNKS],'readwrite');
  tx.objectStore(STORE).delete(id);
  const index=tx.objectStore(CHUNKS).index('modelId');
  const req=index.openCursor(IDBKeyRange.only(id));
  req.onsuccess=()=>{const cursor=req.result;if(cursor){cursor.delete();cursor.continue()}};
  tx.oncomplete=()=>resolve();
  tx.onerror=()=>reject(normalizeError(tx.error,'Could not delete the AI model.'));
 });
}

async function getModelBuffer(id:string):Promise<ArrayBuffer>{
 const db=await openDb();
 const record:any=await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get(id);
  req.onsuccess=()=>req.result?resolve(req.result):reject(new Error('AI model not found.'));
  req.onerror=()=>reject(normalizeError(req.error,'Could not read the AI model.'));
 });
 // Backward compatibility with V2.3.1 records.
 if(record.blob instanceof Blob)return record.blob.arrayBuffer();
 if(record.buffer instanceof ArrayBuffer)return record.buffer;
 if(record.storage!=='chunks'||!Number.isFinite(record.chunkCount))throw new Error('Installed AI model data is incomplete. Reinstall the model.');
 const chunks:any[]=await new Promise((resolve,reject)=>{
  const tx=db.transaction(CHUNKS,'readonly'),index=tx.objectStore(CHUNKS).index('modelId'),req=index.getAll(IDBKeyRange.only(id));
  req.onsuccess=()=>resolve(req.result||[]);
  req.onerror=()=>reject(normalizeError(req.error,'Could not read AI model chunks.'));
 });
 chunks.sort((a,b)=>a.index-b.index);
 if(chunks.length!==record.chunkCount)throw new Error('Installed AI model is incomplete. Delete it and install it again.');
 const total=chunks.reduce((sum,c)=>sum+(c.data?.byteLength||0),0),merged=new Uint8Array(total);
 let offset=0;for(const chunk of chunks){const part=new Uint8Array(chunk.data);merged.set(part,offset);offset+=part.byteLength}
 return merged.buffer;
}

async function getSession(id:string,forceWasm=false):Promise<ort.InferenceSession>{
 const cacheKey=forceWasm?`${id}:wasm`:`${id}:auto`;
 let cached=sessionCache.get(cacheKey);if(cached)return cached;
 cached=(async()=>{
  const buffer=await getModelBuffer(id);
  const providers:string[]=[];
  if(!forceWasm&&'gpu' in navigator)providers.push('webgpu');
  providers.push('wasm');
  try{return await ort.InferenceSession.create(buffer,{executionProviders:providers as any,graphOptimizationLevel:'all'})}
  catch(firstError){
   try{return await ort.InferenceSession.create(buffer,{executionProviders:['wasm'],graphOptimizationLevel:'all'})}
   catch(secondError){throw normalizeError(secondError,`The ONNX model could not be loaded. ${firstError instanceof Error?firstError.message:''}`)}
  }
 })();
 sessionCache.set(cacheKey,cached);
 try{return await cached}catch(error){sessionCache.delete(cacheKey);throw error}
}


function isVideoSource(src:CanvasImageSource){return typeof HTMLVideoElement!=='undefined'&&src instanceof HTMLVideoElement}
function prepareFaceCrop(src:CanvasImageSource){
 const size=sourceSize(src),side=Math.max(1,Math.min(size.w,size.h)),x=Math.max(0,(size.w-side)/2),y=Math.max(0,(size.h-side)*.34);
 const canvas=document.createElement('canvas');canvas.width=side;canvas.height=side;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Face preprocessing canvas is unavailable.');ctx.drawImage(src,x,y,side,side,0,0,side,side);return {canvas,rect:{x,y,w:side,h:side},size};
}
function processFaceRestoration(originalCrop:CanvasImageSource,restored:HTMLCanvasElement,options:FaceRestoreOptions={}){
 const w=restored.width,h=restored.height,base=document.createElement('canvas');base.width=w;base.height=h;const bctx=base.getContext('2d',{willReadFrequently:true});if(!bctx)throw new Error('Face processing canvas is unavailable.');bctx.drawImage(originalCrop,0,0,w,h);const original=bctx.getImageData(0,0,w,h);
 const rctx=restored.getContext('2d',{willReadFrequently:true});if(!rctx)throw new Error('GFPGAN output canvas is unavailable.');const restoredData=rctx.getImageData(0,0,w,h);
 const blur=document.createElement('canvas');blur.width=w;blur.height=h;const blurCtx=blur.getContext('2d',{willReadFrequently:true});if(!blurCtx)throw new Error('Face smoothing canvas is unavailable.');const smoothing=Math.max(0,Math.min(100,options.smoothing??18));blurCtx.filter=`blur(${(smoothing/100)*3.2}px)`;blurCtx.drawImage(restored,0,0);blurCtx.filter='none';const blurred=blurCtx.getImageData(0,0,w,h);
 const restore=Math.max(0,Math.min(1,(options.restoreStrength??70)/100)),detail=Math.max(0,Math.min(1,(options.detail??55)/100)),sharp=Math.max(0,Math.min(1,(options.sharpness??38)/100)),smooth=Math.max(0,Math.min(.72,smoothing/135)),colorKeep=Math.max(0,Math.min(1,(options.colorProtection??72)/100));
 const dst=restoredData.data,orig=original.data,soft=blurred.data;
 for(let i=0;i<dst.length;i+=4){
  let rr=dst[i]*(1-smooth)+soft[i]*smooth,gg=dst[i+1]*(1-smooth)+soft[i+1]*smooth,bb=dst[i+2]*(1-smooth)+soft[i+2]*smooth;
  const highR=dst[i]-soft[i],highG=dst[i+1]-soft[i+1],highB=dst[i+2]-soft[i+2],detailGain=.35+detail*1.15+sharp*.8;
  rr+=highR*detailGain;gg+=highG*detailGain;bb+=highB*detailGain;
  const restoredY=.2126*rr+.7152*gg+.0722*bb,origY=.2126*orig[i]+.7152*orig[i+1]+.0722*orig[i+2];
  const protectedR=restoredY+(orig[i]-origY),protectedG=restoredY+(orig[i+1]-origY),protectedB=restoredY+(orig[i+2]-origY);
  rr=rr*(1-colorKeep)+protectedR*colorKeep;gg=gg*(1-colorKeep)+protectedG*colorKeep;bb=bb*(1-colorKeep)+protectedB*colorKeep;
  dst[i]=clampByte(orig[i]*(1-restore)+rr*restore);dst[i+1]=clampByte(orig[i+1]*(1-restore)+gg*restore);dst[i+2]=clampByte(orig[i+2]*(1-restore)+bb*restore);dst[i+3]=255;
 }
 rctx.putImageData(restoredData,0,0);return restored;
}
function composeFaceOutput(original:CanvasImageSource,originalCrop:CanvasImageSource,restored:HTMLCanvasElement,rect:{x:number;y:number;w:number;h:number},size:{w:number;h:number},options:FaceRestoreOptions={}){
 const processed=processFaceRestoration(originalCrop,restored,options),out=document.createElement('canvas');out.width=size.w;out.height=size.h;const ctx=out.getContext('2d');if(!ctx)throw new Error('Face output canvas is unavailable.');ctx.drawImage(original,0,0,size.w,size.h);
 const blend=Math.max(0,Math.min(1,(options.blend??78)/100)),feather=Math.max(2,Math.round(rect.w*(.015+(1-blend)*.09))),mask=document.createElement('canvas');mask.width=processed.width;mask.height=processed.height;const mctx=mask.getContext('2d');if(!mctx)throw new Error('Face blend mask is unavailable.');const g=mctx.createRadialGradient(mask.width/2,mask.height/2,Math.min(mask.width,mask.height)*.34,mask.width/2,mask.height/2,Math.min(mask.width,mask.height)*.5);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(Math.max(.62,.92-feather/Math.max(1,rect.w)),'rgba(255,255,255,1)');g.addColorStop(1,'rgba(255,255,255,0)');mctx.fillStyle=g;mctx.fillRect(0,0,mask.width,mask.height);
 const patch=document.createElement('canvas');patch.width=processed.width;patch.height=processed.height;const pctx=patch.getContext('2d');if(!pctx)throw new Error('Face patch canvas is unavailable.');pctx.drawImage(processed,0,0);pctx.globalCompositeOperation='destination-in';pctx.drawImage(mask,0,0);pctx.globalCompositeOperation='source-over';ctx.globalAlpha=.45+blend*.55;ctx.drawImage(patch,rect.x,rect.y,rect.w,rect.h);ctx.globalAlpha=1;out.dataset.aiKind='face';return out;
}
function sourceSize(src:CanvasImageSource){const s=src as any;return {w:Number(s.naturalWidth||s.videoWidth||s.width||1),h:Number(s.naturalHeight||s.videoHeight||s.height||1)}}
function fitSize(w:number,h:number,maxSide:number){const scale=Math.min(1,maxSide/Math.max(w,h));return {w:Math.max(32,Math.round(w*scale/32)*32),h:Math.max(32,Math.round(h*scale/32)*32)}}
type TensorLayout='nchw'|'nhwc';
type ModelKind='remove'|'enhance'|'face'|'style';
type InputNormalization='zero-one'|'minus-one-one'|'imagenet';
type ModelProfile={kind:ModelKind;normalization:InputNormalization;channelOrder:'rgb'|'bgr'};
export type RemoveMatteOptions={threshold?:number;feather?:number;edgeProtection?:number;invert?:boolean};
export type FaceRestoreOptions={restoreStrength?:number;detail?:number;sharpness?:number;smoothing?:number;colorProtection?:number;blend?:number};
function modelKindFromName(name:string):ModelKind{const n=name.toLowerCase();return n.includes('u2net')||n.includes('rembg')?'remove':n.includes('realesrgan')||n.includes('esrgan')||n.includes('swinir')?'enhance':n.includes('gfpgan')||n.includes('codeformer')?'face':'style'}
function profileForName(name:string):ModelProfile{const kind=modelKindFromName(name);if(kind==='remove')return {kind,normalization:'imagenet',channelOrder:'rgb'};if(kind==='enhance')return {kind,normalization:'zero-one',channelOrder:'rgb'};return {kind,normalization:'minus-one-one',channelOrder:'rgb'}}
async function getModelMeta(id:string):Promise<AiModelRecord>{const models=await listAiModels(),model=models.find(item=>item.id===id);if(!model)throw new Error('AI model metadata not found. Reinstall the model.');return model}
function tensorDims(meta:any):unknown[]{return meta?.dimensions||meta?.dims||meta?.shape||[]}
function inputMetadataFor(session:ort.InferenceSession,inputName:string){
 const metadata:any=(session as any).inputMetadata;
 if(Array.isArray(metadata)){const index=session.inputNames.indexOf(inputName);return metadata[index]||metadata.find((item:any)=>item?.name===inputName)||null}
 return metadata?.[inputName]||null;
}
function expectedSpatialFromError(error:unknown,layout:TensorLayout){
 const text=error instanceof Error?error.message:String(error),matches=[...text.matchAll(/index:\s*(\d+)\s+Got:\s*\d+\s+Expected:\s*(\d+)/gi)];
 const values=new Map<number,number>();for(const match of matches)values.set(Number(match[1]),Number(match[2]));
 const h=values.get(layout==='nchw'?2:1),w=values.get(layout==='nchw'?3:2);
 return h&&w&&h>0&&w>0?{w,h}:null;
}
function numericDim(value:unknown){return typeof value==='number'&&Number.isFinite(value)&&value>0?value:null}
function detectLayout(meta:any,fallback:TensorLayout='nchw'):TensorLayout{
 const dims=tensorDims(meta);if(dims.length!==4)return fallback;
 const cFirst=numericDim(dims[1]),cLast=numericDim(dims[3]);
 if(cFirst&&[1,3,4].includes(cFirst)&&!(cLast&&[1,3,4].includes(cLast)))return 'nchw';
 if(cLast&&[1,3,4].includes(cLast)&&!(cFirst&&[1,3,4].includes(cFirst)))return 'nhwc';
 const names=(meta?.symbolicDimensions||[]).map((v:unknown)=>String(v).toLowerCase());
 if(/channel|channels|^c$/.test(names[1]||''))return 'nchw';
 if(/channel|channels|^c$/.test(names[3]||''))return 'nhwc';
 return fallback;
}
function spatial(meta:any,layout:TensorLayout){const dims=tensorDims(meta),h=numericDim(layout==='nchw'?dims[2]:dims[1]),w=numericDim(layout==='nchw'?dims[3]:dims[2]);return {w,h}}
function clampByte(value:number){return Math.max(0,Math.min(255,Math.round(value)))}
function outputRange(data:ArrayLike<number>){let min=Infinity,max=-Infinity;const step=Math.max(1,Math.floor(data.length/8192));for(let i=0;i<data.length;i+=step){const v=Number(data[i]);if(Number.isFinite(v)){min=Math.min(min,v);max=Math.max(max,v)}}return {min:Number.isFinite(min)?min:0,max:Number.isFinite(max)?max:1}}
function outputToByte(value:number,min:number,max:number){if(min>=-.05&&max<=1.25)return value*255;if(min>=-1.25&&max<=1.25&&min<-.05)return (value+1)*127.5;if(min>=0&&max<=300)return value;return max>min?(value-min)/(max-min)*255:value}
function normalizeInput(value:number,channel:number,profile:ModelProfile){
 let v=value/255;if(profile.channelOrder==='bgr')channel=2-channel;
 if(profile.normalization==='zero-one')return v;
 if(profile.normalization==='minus-one-one')return v*2-1;
 const mean=[.485,.456,.406],std=[.229,.224,.225];return (v-mean[channel])/std[channel];
}
function createInput(src:CanvasImageSource,w:number,h:number,layout:TensorLayout,profile:ModelProfile){
 const prep=document.createElement('canvas');prep.width=w;prep.height=h;const ctx=prep.getContext('2d',{willReadFrequently:true});if(!ctx)throw new Error('Canvas preprocessing is unavailable.');ctx.drawImage(src,0,0,w,h);const rgba=ctx.getImageData(0,0,w,h).data,tensorData=new Float32Array(w*h*3),sourceChannel=(c:number)=>profile.channelOrder==='bgr'?2-c:c;
 if(layout==='nchw'){const plane=w*h;for(let i=0;i<plane;i++)for(let c=0;c<3;c++)tensorData[c*plane+i]=normalizeInput(rgba[i*4+sourceChannel(c)],c,{...profile,channelOrder:'rgb'})}
 else{for(let i=0,j=0;i<rgba.length;i+=4)for(let c=0;c<3;c++)tensorData[j++]=normalizeInput(rgba[i+sourceChannel(c)],c,{...profile,channelOrder:'rgb'})}
 return new ort.Tensor('float32',tensorData,layout==='nchw'?[1,3,h,w]:[1,h,w,3]);
}
async function runWithLayout(session:ort.InferenceSession,inputName:string,src:CanvasImageSource,w:number,h:number,layout:TensorLayout,profile:ModelProfile){return session.run({[inputName]:createInput(src,w,h,layout,profile)})}
function outputGeometry(out:ort.Tensor,fallbackLayout:TensorLayout){
 const dims=out.dims.map(Number);if(dims.length!==3&&dims.length!==4)throw new Error(`Unsupported AI output shape: [${dims.join(', ')}]. Expected CHW/HWC or NCHW/NHWC image data.`);
 let layout:TensorLayout,channels:number,ow:number,oh:number;
 if(dims.length===4){layout=detectLayout({dimensions:dims},fallbackLayout);channels=Number(layout==='nchw'?dims[1]:dims[3]);ow=Number(layout==='nchw'?dims[3]:dims[2]);oh=Number(layout==='nchw'?dims[2]:dims[1])}
 else{const first=dims[0],last=dims[2];if([1,3,4].includes(first)&&![1,3,4].includes(last)){layout='nchw';channels=first;oh=dims[1];ow=dims[2]}else if([1,3,4].includes(last)&&![1,3,4].includes(first)){layout='nhwc';channels=last;oh=dims[0];ow=dims[1]}else if(fallbackLayout==='nchw'){layout='nchw';channels=first;oh=dims[1];ow=dims[2]}else{layout='nhwc';channels=last;oh=dims[0];ow=dims[1]}}
 if(!ow||!oh||![1,3,4].includes(channels))throw new Error(`Unsupported AI output tensor: [${dims.join(', ')}]. Supported channels: 1, 3 or 4.`);return {dims,layout,channels,ow,oh};
}
function decodeImageOutput(out:ort.Tensor,fallbackLayout:TensorLayout,profile:ModelProfile):HTMLCanvasElement{
 const {layout,channels,ow,oh}=outputGeometry(out,fallbackLayout),values=out.data as ArrayLike<number>,range=outputRange(values),plane=ow*oh,canvas=document.createElement('canvas');canvas.width=ow;canvas.height=oh;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas output is unavailable.');const image=ctx.createImageData(ow,oh),dst=image.data;
 for(let i=0;i<plane;i++){const get=(c:number)=>Number(layout==='nchw'?values[c*plane+i]:values[i*channels+c]),r=profile.channelOrder==='bgr'?get(2):get(0),g=get(1),b=profile.channelOrder==='bgr'?get(0):get(2);dst[i*4]=clampByte(outputToByte(r,range.min,range.max));dst[i*4+1]=clampByte(outputToByte(g,range.min,range.max));dst[i*4+2]=clampByte(outputToByte(b,range.min,range.max));dst[i*4+3]=channels===4?clampByte(outputToByte(get(3),range.min,range.max)):255}
 ctx.putImageData(image,0,0);canvas.dataset.aiKind=profile.kind;return canvas;
}
function smoothstep(edge0:number,edge1:number,x:number){const t=Math.max(0,Math.min(1,(x-edge0)/Math.max(1e-6,edge1-edge0)));return t*t*(3-2*t)}
function blurMask(data:Float32Array,w:number,h:number,radius:number){
 if(radius<=0)return data;const r=Math.max(1,Math.min(18,Math.round(radius))),tmp=new Float32Array(data.length),out=new Float32Array(data.length);
 for(let y=0;y<h;y++){let sum=0;for(let x=-r;x<=r;x++)sum+=data[y*w+Math.max(0,Math.min(w-1,x))];for(let x=0;x<w;x++){tmp[y*w+x]=sum/(r*2+1);sum-=data[y*w+Math.max(0,x-r)];sum+=data[y*w+Math.min(w-1,x+r+1)]}}
 for(let x=0;x<w;x++){let sum=0;for(let y=-r;y<=r;y++)sum+=tmp[Math.max(0,Math.min(h-1,y))*w+x];for(let y=0;y<h;y++){out[y*w+x]=sum/(r*2+1);sum-=tmp[Math.max(0,y-r)*w+x];sum+=tmp[Math.min(h-1,y+r+1)*w+x]}}
 return out;
}
function decontaminateEdges(rgba:Uint8ClampedArray,alpha:Float32Array,w:number,h:number){
 const src=new Uint8ClampedArray(rgba);for(let pass=0;pass<3;pass++){src.set(rgba);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,a=alpha[i];if(a<=.01||a>=.985)continue;let rr=0,gg=0,bb=0,weight=0;for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){if(!ox&&!oy)continue;const ni=(y+oy)*w+x+ox,na=alpha[ni];if(na<=a+.04)continue;const wt=na*na;rr+=src[ni*4]*wt;gg+=src[ni*4+1]*wt;bb+=src[ni*4+2]*wt;weight+=wt}if(weight>0){const mix=Math.min(.9,(1-a)*1.15);rgba[i*4]=Math.round(src[i*4]*(1-mix)+rr/weight*mix);rgba[i*4+1]=Math.round(src[i*4+1]*(1-mix)+gg/weight*mix);rgba[i*4+2]=Math.round(src[i*4+2]*(1-mix)+bb/weight*mix)}}}
}
function decodeMaskOutput(out:ort.Tensor,fallbackLayout:TensorLayout,src:CanvasImageSource,options:RemoveMatteOptions={}):HTMLCanvasElement{
 const {layout,channels,ow,oh}=outputGeometry(out,fallbackLayout);if(channels!==1)throw new Error(`U²-Net mask output must have one channel, received ${channels}.`);const values=out.data as ArrayLike<number>,range=outputRange(values),plane=ow*oh;
 const rawAlpha=new Float32Array(plane);for(let i=0;i<plane;i++){const raw=Number(layout==='nchw'?values[i]:values[i]);rawAlpha[i]=range.max>range.min?(raw-range.min)/(range.max-range.min):raw}
 const threshold=Math.max(0,Math.min(100,options.threshold??50))/100,feather=Math.max(0,Math.min(50,options.feather??12))/100,protect=Math.max(0,Math.min(100,options.edgeProtection??22))/100;
 const alpha=blurMask(rawAlpha,ow,oh,(options.feather??12)/5);
 const low=Math.max(0,threshold-(.035+feather*.32+protect*.10)),high=Math.min(1,threshold+(.025+feather*.22-protect*.035));
 for(let i=0;i<plane;i++){let a=smoothstep(low,Math.max(low+.01,high),alpha[i]);a=Math.pow(a,1.08-protect*.28);if(a<.025)a=0;else if(a>.975)a=1;if(options.invert)a=1-a;alpha[i]=a}
 const mask=document.createElement('canvas');mask.width=ow;mask.height=oh;const mctx=mask.getContext('2d');if(!mctx)throw new Error('Mask canvas is unavailable.');const image=mctx.createImageData(ow,oh);for(let i=0;i<plane;i++){image.data[i*4]=255;image.data[i*4+1]=255;image.data[i*4+2]=255;image.data[i*4+3]=clampByte(alpha[i]*255)}mctx.putImageData(image,0,0);
 const size=sourceSize(src),outCanvas=document.createElement('canvas');outCanvas.width=size.w;outCanvas.height=size.h;const ctx=outCanvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw new Error('Canvas output is unavailable.');ctx.drawImage(src,0,0,size.w,size.h);const original=ctx.getImageData(0,0,size.w,size.h);ctx.clearRect(0,0,size.w,size.h);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(mask,0,0,size.w,size.h);const scaledMask=ctx.getImageData(0,0,size.w,size.h),scaledAlpha=new Float32Array(size.w*size.h);for(let i=0,p=0;i<original.data.length;i+=4,p++){let a=scaledMask.data[i+3]/255;if(a<.02)a=0;else if(a>.98)a=1;scaledAlpha[p]=a;original.data[i+3]=clampByte(a*255)}decontaminateEdges(original.data,scaledAlpha,size.w,size.h);ctx.putImageData(original,0,0);outCanvas.dataset.aiKind='remove';return outCanvas;
}

export async function runAiModelToCanvas(src:CanvasImageSource,modelId:string,maxSide=720,removeOptions:RemoveMatteOptions={},faceOptions:FaceRestoreOptions={}):Promise<HTMLCanvasElement>{
 const model=await getModelMeta(modelId),profile=profileForName(model.fileName||model.name);
 if(profile.kind==='face'&&isVideoSource(src))throw new Error('GFPGAN video preview is disabled for stability. Use Face Restore on a still image.');
 if(profile.kind==='face'&&faceInferenceRunning)throw new Error('GFPGAN is already processing. Wait for the current face restoration to finish.');
 if(profile.kind==='face')faceInferenceRunning=true;
 try{
  const session=await getSession(modelId,profile.kind==='face');if(session.inputNames.length!==1)throw new Error(`This model uses ${session.inputNames.length} inputs. GFX Look supports single-input image models only.`);
  const inputName=session.inputNames[0],inputMeta=inputMetadataFor(session,inputName),preferred=detectLayout(inputMeta,'nchw');
  const facePrep=profile.kind==='face'?prepareFaceCrop(src):null,inputSource=facePrep?.canvas||src,native=sourceSize(inputSource),defaultFit=profile.kind==='face'?{w:512,h:512}:fitSize(native.w,native.h,maxSide),preferredFixed=spatial(inputMeta,preferred),preferredFit=preferredFixed.w&&preferredFixed.h?{w:preferredFixed.w,h:preferredFixed.h}:defaultFit;
  if(profile.kind==='face'&&(preferredFit.w>512||preferredFit.h>512))throw new Error(`GFPGAN model input ${preferredFit.w}×${preferredFit.h} is too large for safe mobile execution. Use a 512×512 GFPGAN ONNX model.`);
  let result:ort.InferenceSession.OnnxValueMapType|undefined,usedLayout=preferred,firstError:unknown;
  try{result=await runWithLayout(session,inputName,inputSource,preferredFit.w,preferredFit.h,preferred,profile)}catch(error){firstError=error;const required=expectedSpatialFromError(error,preferred);if(required&&(required.w!==preferredFit.w||required.h!==preferredFit.h)){if(profile.kind==='face'&&(required.w>512||required.h>512))throw new Error(`GFPGAN requires ${required.w}×${required.h}, which exceeds the safe mobile limit.`);try{result=await runWithLayout(session,inputName,inputSource,required.w,required.h,preferred,profile)}catch(retryError){firstError=retryError}}}
  if(!result){const alternate:TensorLayout=preferred==='nchw'?'nhwc':'nchw',alternateFixed=spatial(inputMeta,alternate),errorSize=expectedSpatialFromError(firstError,alternate),alternateFit=errorSize||(alternateFixed.w&&alternateFixed.h?{w:alternateFixed.w,h:alternateFixed.h}:defaultFit);if(profile.kind==='face'&&(alternateFit.w>512||alternateFit.h>512))throw new Error(`GFPGAN requires ${alternateFit.w}×${alternateFit.h}, which exceeds the safe mobile limit.`);try{result=await runWithLayout(session,inputName,inputSource,alternateFit.w,alternateFit.h,alternate,profile);usedLayout=alternate}catch(secondError){const first=firstError instanceof Error?firstError.message:String(firstError),second=secondError instanceof Error?secondError.message:String(secondError);throw new Error(`AI input shape could not be resolved. Model metadata: [${tensorDims(inputMeta).join(', ')||'unavailable'}]. Tried ${preferred.toUpperCase()} and ${alternate.toUpperCase()}. ${first} | ${second}`)}}
  const compatible=session.outputNames.map(name=>result?.[name]).filter((value):value is ort.Tensor=>Boolean(value&&[3,4].includes(value.dims?.length||0))),out=profile.kind==='remove'?(compatible.find(value=>{try{return outputGeometry(value,usedLayout).channels===1}catch{return false}})||compatible[0]):(compatible.find(value=>{try{return outputGeometry(value,usedLayout).channels>=3}catch{return false}})||compatible[0]);if(!out)throw new Error('The AI model returned no compatible image output.');
  if(profile.kind==='remove')return decodeMaskOutput(out,usedLayout,src,removeOptions);
  const decoded=decodeImageOutput(out,usedLayout,profile);return profile.kind==='face'&&facePrep?composeFaceOutput(src,facePrep.canvas,decoded,facePrep.rect,facePrep.size,faceOptions):decoded;
 }catch(error){
  if(profile.kind==='face'){for(const key of [...sessionCache.keys()])if(key.startsWith(`${modelId}:`))sessionCache.delete(key);const message=error instanceof Error?error.message:String(error);throw new Error(`GFPGAN was stopped safely instead of crashing the app. ${message}`)}
  throw error;
 }finally{if(profile.kind==='face')faceInferenceRunning=false}
}

export function blendAiResult(original:CanvasImageSource,aiCanvas:HTMLCanvasElement,strength:number):HTMLCanvasElement{const size=sourceSize(original),mix=Math.max(0,Math.min(1,strength/100)),out=document.createElement('canvas');out.width=size.w;out.height=size.h;const ctx=out.getContext('2d',{willReadFrequently:true})!;if(aiCanvas.dataset.aiKind==='remove'){ctx.drawImage(aiCanvas,0,0,size.w,size.h);const image=ctx.getImageData(0,0,size.w,size.h);for(let i=3;i<image.data.length;i+=4)image.data[i]=clampByte(255+(image.data[i]-255)*mix);ctx.putImageData(image,0,0);out.dataset.aiKind='remove';return out}ctx.drawImage(original,0,0,size.w,size.h);ctx.globalAlpha=mix;ctx.drawImage(aiCanvas,0,0,size.w,size.h);ctx.globalAlpha=1;return out}

export function aiToStylize(ai:AiSettings,base:StylizeSettings):StylizeSettings{
 if(!ai.enabled||ai.preset==='off'||ai.activeModelId)return base;
 const strength=Math.max(0,Math.min(100,ai.strength));
 const common={...base,intensity:strength,edgeStrength:Math.round(ai.lineDetail*.72),smoothness:Math.round(ai.backgroundSimplify*.72),saturation:ai.colorIntensity,detail:ai.hairDetail,contrast:10};
 switch(ai.preset){
  case 'anime-soft':return {...common,type:'cartoon',colorLevels:10,edgeStrength:Math.round(ai.lineDetail*.48),smoothness:Math.max(50,ai.backgroundSimplify),contrast:4};
  case 'anime-hd':return {...common,type:'cartoon',colorLevels:14,edgeStrength:Math.round(ai.lineDetail*.78),smoothness:Math.round(ai.backgroundSimplify*.45),contrast:12};
  case 'anime-cinematic':return {...common,type:'comic',colorLevels:9,halftone:0,contrast:18,saturation:ai.colorIntensity+8};
  case 'fantasy-anime':return {...common,type:'cartoon',colorLevels:12,edgeStrength:Math.round(ai.lineDetail*.6),saturation:ai.colorIntensity+22,contrast:8};
  case 'manga-color':return {...common,type:'comic',colorLevels:7,halftone:18,contrast:22,saturation:ai.colorIntensity+10};
  case 'manga-mono':return {...common,type:'ink',threshold:54,contrast:28,invert:false};
  case 'shonen':return {...common,type:'comic',colorLevels:6,edgeStrength:Math.min(100,ai.lineDetail+18),halftone:12,contrast:30,saturation:ai.colorIntensity+18};
  case 'shojo':return {...common,type:'cartoon',colorLevels:13,edgeStrength:Math.round(ai.lineDetail*.45),smoothness:72,contrast:2,saturation:ai.colorIntensity+12};
  default:return base;
 }
}
