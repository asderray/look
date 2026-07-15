import type {Lut3D} from './types';
export function parseCube(text:string,name='Imported LUT'):Lut3D{
 const lines=text.replace(/\r/g,'').split('\n'); let size=0; let title=name; let min:[number,number,number]=[0,0,0],max:[number,number,number]=[1,1,1]; const values:number[]=[];
 for(const raw of lines){const line=raw.trim();if(!line||line.startsWith('#'))continue;const parts=line.split(/\s+/);const key=parts[0].toUpperCase();
  if(key==='TITLE'){title=line.slice(5).trim().replace(/^"|"$/g,'')||name;continue}
  if(key==='LUT_3D_SIZE'){size=Number(parts[1]);continue}
  if(key==='DOMAIN_MIN'){min=[Number(parts[1]),Number(parts[2]),Number(parts[3])];continue}
  if(key==='DOMAIN_MAX'){max=[Number(parts[1]),Number(parts[2]),Number(parts[3])];continue}
  if(parts.length>=3&&parts.slice(0,3).every(v=>Number.isFinite(Number(v)))) values.push(Number(parts[0]),Number(parts[1]),Number(parts[2]));
 }
 if(!Number.isInteger(size)||size<2||size>65)throw new Error('Unsupported LUT size. Use a 3D LUT between 2 and 65.');
 if(values.length!==size*size*size*3)throw new Error(`Invalid LUT data. Expected ${size*size*size} RGB rows.`);
 return {name:title,size,data:new Float32Array(values),domainMin:min,domainMax:max};
}
export function sampleLut(lut:Lut3D,r:number,g:number,b:number):[number,number,number]{
 const n=lut.size-1; const norm=(v:number,i:number)=>Math.max(0,Math.min(1,(v-lut.domainMin[i])/(lut.domainMax[i]-lut.domainMin[i]||1)))*n;
 const x=norm(r,0),y=norm(g,1),z=norm(b,2);const x0=Math.floor(x),y0=Math.floor(y),z0=Math.floor(z),x1=Math.min(n,x0+1),y1=Math.min(n,y0+1),z1=Math.min(n,z0+1);const tx=x-x0,ty=y-y0,tz=z-z0;
 const at=(xi:number,yi:number,zi:number,c:number)=>lut.data[((zi*lut.size*lut.size)+(yi*lut.size)+xi)*3+c];
 const out:[number,number,number]=[0,0,0];for(let c=0;c<3;c++){const c000=at(x0,y0,z0,c),c100=at(x1,y0,z0,c),c010=at(x0,y1,z0,c),c110=at(x1,y1,z0,c),c001=at(x0,y0,z1,c),c101=at(x1,y0,z1,c),c011=at(x0,y1,z1,c),c111=at(x1,y1,z1,c);const c00=c000*(1-tx)+c100*tx,c10=c010*(1-tx)+c110*tx,c01=c001*(1-tx)+c101*tx,c11=c011*(1-tx)+c111*tx;const c0=c00*(1-ty)+c10*ty,c1=c01*(1-ty)+c11*ty;out[c]=c0*(1-tz)+c1*tz}return out;
}
