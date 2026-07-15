import type { Lut3D } from './types';
import { parseCube } from './lut';
import isosRaw from './luts/Isos.cube?raw';
import osteonRaw from './luts/Osteon.cube?raw';
import theosRaw from './luts/Theos.cube?raw';
import monosRaw from './luts/Monos.cube?raw';
import biosRaw from './luts/Bios.cube?raw';
import opsisRaw from './luts/Opsis.cube?raw';
import neosRaw from './luts/Neos.cube?raw';

export type BuiltinLutCategory = 'creator' | 'cinema' | 'luxury' | 'matte';
export type BuiltinLut = {
  id: string;
  name: string;
  category: BuiltinLutCategory;
  accent: string;
  descriptionDe: string;
  descriptionEn: string;
  lut: Lut3D;
};

const make = (id:string,name:string,category:BuiltinLutCategory,accent:string,descriptionDe:string,descriptionEn:string,raw:string):BuiltinLut => ({
  id,name,category,accent,descriptionDe,descriptionEn,lut:parseCube(raw,name)
});

export const BUILTIN_LUTS: BuiltinLut[] = [
  make('isos','Isos','creator','linear-gradient(135deg,#5a89ff,#dfb0ff)','Klarer moderner Creator-Look.','Clean modern creator look.',isosRaw),
  make('neos','Neos','creator','linear-gradient(135deg,#5ee7df,#b490ca)','Frischer Social- und Portrait-Look.','Fresh social and portrait look.',neosRaw),
  make('theos','Theos','cinema','linear-gradient(135deg,#1d4350,#a43931)','Filmische Tiefe mit kontrollierten Farben.','Cinematic depth with controlled color.',theosRaw),
  make('opsis','Opsis','cinema','linear-gradient(135deg,#141e30,#4b6cb7)','Kühler, kontrastreicher Cinema-Look.','Cool high-contrast cinema look.',opsisRaw),
  make('osteon','Osteon','luxury','linear-gradient(135deg,#2f2f2f,#d7c28d)','Edler Luxury-Look für Produkte und Logos.','Premium luxury look for products and logos.',osteonRaw),
  make('monos','Monos','matte','linear-gradient(135deg,#242424,#8e8e8e)','Reduzierter matter Look mit ruhigen Tönen.','Restrained matte look with calm tones.',monosRaw),
  make('bios','Bios','matte','linear-gradient(135deg,#384048,#a7a38e)','Organischer Film-Matte-Look.','Organic film-matte look.',biosRaw),
];
