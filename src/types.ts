export type Adjustments = {
  exposure:number; contrast:number; highlights:number; shadows:number; whites:number; blacks:number;
  brightness:number; gamma:number; dynamicRange:number; localContrast:number;
  temperature:number; tint:number; vibrance:number; saturation:number; colorDensity:number; colorContrast:number; neutralBalance:number; skinProtection:number; monochrome:number;
  texture:number; clarity:number; grain:number; grainSize:number; grainRoughness:number; grainColor:number; shadowGrain:number; midtoneGrain:number; highlightGrain:number; dehaze:number; bloom:number; glow:number; halation:number; vignette:number; fade:number; mist:number; softContrast:number;
  sharpen:number; radius:number; detail:number; masking:number; noiseReduction:number; colorNoiseReduction:number; microContrast:number; edgeProtection:number;
};
export const defaults:Adjustments={exposure:0,contrast:0,highlights:0,shadows:0,whites:0,blacks:0,brightness:0,gamma:0,dynamicRange:0,localContrast:0,temperature:0,tint:0,vibrance:0,saturation:0,colorDensity:0,colorContrast:0,neutralBalance:0,skinProtection:0,monochrome:0,texture:0,clarity:0,grain:0,grainSize:35,grainRoughness:50,grainColor:0,shadowGrain:100,midtoneGrain:70,highlightGrain:35,dehaze:0,bloom:0,glow:0,halation:0,vignette:0,fade:0,mist:0,softContrast:0,sharpen:0,radius:0,detail:0,masking:0,noiseReduction:0,colorNoiseReduction:0,microContrast:0,edgeProtection:0};
export type Lut3D={name:string;size:number;data:Float32Array;domainMin:[number,number,number];domainMax:[number,number,number]};
export type BlendMode='normal'|'screen'|'multiply'|'overlay'|'soft-light'|'hard-light'|'lighten'|'darken'|'color-dodge'|'color-burn'|'difference';
export type OverlaySettings={image:HTMLImageElement|null;name:string;opacity:number;mode:BlendMode;scale:number;x:number;y:number;rotation:number;blur:number;saturation:number;flipX:boolean;flipY:boolean};
export type FrameStyle='none'|'minimal'|'gradient'|'neon'|'glass'|'cinema'|'double';
export type FrameSettings={thickness:number;radius:number;opacity:number;angle:number;glow:number;inset:number;color1:string;color2:string};
export const defaultFrameSettings:FrameSettings={thickness:24,radius:28,opacity:100,angle:135,glow:28,inset:0,color1:'#2f8cff',color2:'#a43cff'};
export type BlurType='none'|'gaussian'|'motion'|'zoom'|'radial'|'tilt'|'bokeh'|'dream';
export type BlurSettings={type:BlurType;amount:number;radius:number;angle:number;centerX:number;centerY:number;falloff:number};
export type LightFxType='none'|'flare'|'lensflare'|'streak'|'glow'|'leak'|'bloom'|'halation'|'rays'|'neon'|'burn';
export type LightFxSettings={type:LightFxType;intensity:number;opacity:number;x:number;y:number;scale:number;rotation:number;spread:number;color:string};
export type MaskType='none'|'radial'|'linear'|'luminance'|'subject'|'face'|'hair'|'background'|'sky'|'object';
export type MaskSettings={type:MaskType;enabled:boolean;invert:boolean;x:number;y:number;size:number;feather:number;angle:number;exposure:number;contrast:number;saturation:number;temperature:number;rangeMin:number;rangeMax:number};

export type RetouchSettings={skinSmooth:number;textureRestore:number;redness:number;eyeBrightness:number;eyeDetail:number;teethWhiten:number;dodge:number;burn:number;blemish:number;medium:number;large:number;threshold:number;uniformity:number;smoothing:number;useMask:boolean;sharpness:number;softness:number;warmth:number;tint:number;brightness:number;contrast:number;skinTone:number;skinTexture:number;skinRecovery:number;shineReduction:number;eyeContrast:number;eyeSharpness:number;catchLight:number;teethBrightness:number;naturalProtection:number;faceSoftness:number;faceContrast:number;microDetail:number};

export type StylizeType='none'|'cartoon'|'comic'|'sketch'|'posterize'|'ink'|'duotone'|'popart'|'oilpaint'|'metallic';
export type StylizeSettings={type:StylizeType;intensity:number;colorLevels:number;edgeStrength:number;edgeThickness:number;smoothness:number;saturation:number;contrast:number;detail:number;threshold:number;halftone:number;shadowColor:string;highlightColor:string;invert:boolean;brushSize:number;texture:number;depth:number;metalness:number;highlightStrength:number;shadowStrength:number;lightAngle:number};


export type AiPreset='off'|'anime-soft'|'anime-hd'|'anime-cinematic'|'fantasy-anime'|'manga-color'|'manga-mono'|'shonen'|'shojo';
export type AiQuality='preview'|'balanced'|'high';
export type AiSettings={enabled:boolean;preset:AiPreset;strength:number;lineDetail:number;colorIntensity:number;facePreservation:number;hairDetail:number;backgroundSimplify:number;temporalSmoothing:number;edgeConsistency:number;colorConsistency:number;quality:AiQuality;activeModelId:string|null};
export type AiModelRecord={id:string;name:string;version:string;size:number;createdAt:number;fileName:string;status:'installed'|'active'};
export const defaultAiSettings:AiSettings={enabled:false,preset:'off',strength:78,lineDetail:58,colorIntensity:18,facePreservation:72,hairDetail:62,backgroundSimplify:44,temporalSmoothing:55,edgeConsistency:70,colorConsistency:75,quality:'balanced',activeModelId:null};
