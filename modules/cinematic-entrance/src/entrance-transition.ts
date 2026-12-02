import {clamp,ease,HZ} from './simulation.js';
//#region Deterministic choreography — one host clock, no animation callbacks
export const ENTRANCE_SECONDS=2.4;
export type TransitionDirection=-1|0|1;
export interface EntranceTracks {progress:number;retire:number;camera:number;transport:number;portal:number;cards:number;reveal:number;border:number;}
export const createEntranceTracks=():EntranceTracks=>({progress:0,retire:0,camera:0,transport:0,portal:0,cards:0,reveal:0,border:0});
const track=(p:number,a:number,b:number):number=>ease((p-a)/(b-a));
export function evaluateEntrance(p:number,out:EntranceTracks):EntranceTracks{
 out.progress=clamp(p);out.retire=track(p,0,.25);out.camera=track(p,.04,.75);
 out.transport=track(p,.12,.94);out.portal=track(p,.38,.88);out.cards=track(p,.55,.96);
 out.reveal=track(p,.65,1);out.border=track(p,.73,1);return out;
}
export class EntranceChoreography {
 progress=0;direction:TransitionDirection=0;private origin=0;private anchor=0;private duration=ENTRANCE_SECONDS*HZ;
 readonly tracks=createEntranceTracks();
 begin(tick:number,reduced=false):void{this.duration=reduced?1:ENTRANCE_SECONDS*HZ;this.progress=0;this.drive(tick,1);}
 drive(tick:number,direction:TransitionDirection):void{this.anchor=tick;this.origin=this.progress;this.direction=direction;}
 scrub(tick:number,p:number):void{this.progress=clamp(p);this.drive(tick,0);evaluateEntrance(this.progress,this.tracks);}
 sample(tick:number):EntranceTracks{this.progress=clamp(this.origin+Math.max(0,tick-this.anchor)/this.duration*this.direction);return evaluateEntrance(this.progress,this.tracks);}
 get arrived():boolean{return this.direction===1&&this.progress===1;}
 get restored():boolean{return this.direction===-1&&this.progress===0;}
}
//#endregion
