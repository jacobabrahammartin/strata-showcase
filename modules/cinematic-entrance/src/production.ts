import {CELL} from './cell.generated.js';
import {HZ,PERIOD,PLAYBACK,TIMING} from './simulation.js';
//#region Deterministic resource allocation
export interface CellConfig {readonly id:string;readonly z:number;readonly phaseFraction:number;}
export const FACTORY_CELLS:readonly CellConfig[]=CELL.factory.cells;
export function cellTick(hostProductionTick:number,config:CellConfig):number{return Math.max(0,hostProductionTick)+config.phaseFraction*PERIOD*HZ;}
export function releasedCount(localTick:number):number{return Math.max(0,Math.floor((localTick/HZ-TIMING.releaseEnd)/PERIOD)+1);}
export function factoryReleasedCount(tick:number):number{return FACTORY_CELLS.reduce((n,c)=>n+releasedCount(cellTick(tick,c)),0);}
export const FACTORY_CADENCE=PERIOD/(PLAYBACK.production*FACTORY_CELLS.length);
export const REFERENCE_CYCLE=CELL.factory.physicalReferenceCycleSeconds;
export const CINEMATIC_COMPRESSION=REFERENCE_CYCLE/(PERIOD/PLAYBACK.production);
//#endregion
