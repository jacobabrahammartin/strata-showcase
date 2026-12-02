import { solveWrist, type WristPose } from "./kinematics.js";
import { CELL } from "./cell.generated.js";
//#region Contracts and engineering dimensions
export type Vec3 = readonly [number,number,number];
export type Stage = 'clamp'|'inject'|'cure'|'open'|'eject'|'approach'|'grip'|'transfer'|'release'|'return'|'transport';
export type Ownership = 'forming'|'mold'|'robot'|'conveyor'|'inspection'|'exit';
export type Lifecycle = 'ready'|'playing'|'paused'|'suspended'|'transitioning'|'entered'|'faulted'|'disposed';
export type Command = {type:'play'|'pause'|'reset'|'enter'|'complete'|'cancel'|'return'|'suspend'|'resume'|'dispose'}|{type:'seek';tick:number};
export const HZ=60, PERIOD=CELL.cycleSeconds, CYCLE_TICKS=HZ*PERIOD;
// Begin the public cinematic during the extraction approach.
export const INTRO_TICK=(CELL.conveyor.preRollCycles*PERIOD+CELL.timing.introPhase)*HZ;
export const CAMERA_PERIOD=CELL.timing.cameraPeriod;
export const CAMERA_INTRO_TICK=23*HZ;
export const TIMING=CELL.timing.phaseSeconds;
export const PRESS=CELL.timing.pressSeconds;
export type PressStage='ready'|'clearance'|'clamp'|'inject'|'cure'|'open'|'eject';
// Independent time domains, all evaluated from the same host clock.
export const PLAYBACK=Object.freeze({production:CELL.timing.productionRate,camera:CELL.timing.cameraRate,utility:CELL.timing.utilityRate,press:CELL.timing.pressRate,robotTravel:CELL.timing.robotTravelRate});
export const BASE:Vec3=CELL.robot.base;
export const SHOULDER=CELL.robot.shoulderHeight, UPPER=CELL.robot.upperLength, FORE=CELL.robot.foreLength;
export const MOLD:Vec3=CELL.mold.center;
export const BELT:Vec3=CELL.conveyor.start;
export const EXIT=CELL.conveyor.end[0], ROLLER_RADIUS=CELL.conveyor.rollerRadius;
export const GRIP_OFFSET=CELL.robot.gripOffset;
// Convert physical conveyor speed to authored production seconds.
export const BELT_SPEED=CELL.conveyor.speedMps/PLAYBACK.production;
export const PRODUCT_CAPACITY=CELL.conveyor.poolCapacity;
export const OUTFEED_END=CELL.conveyor.outfeed.endX;
export const OUTFEED_SPEED=CELL.conveyor.outfeed.speedMps;
export const TRANSFER_SECONDS=CELL.conveyor.outfeed.transferSeconds;
// Primary release occurs before the acceleration ramp; arrival is in the next uninterrupted belt interval.
export const PRIMARY_ARRIVAL=TIMING.releaseEnd+.5+(EXIT-BELT[0])/BELT_SPEED;
export interface Snapshot extends WristPose {tick:number;cycle:number;time:number;stage:Stage;pressStage:PressStage;pressProductId:number;owner:Ownership;platen:number;ejector:number;injection:number;toolX:number;toolY:number;toolZ:number;toolAngle:number;jaw:number;panelX:number;panelY:number;panelZ:number;panelAngle:number;roller:number;productId:number;yaw:number;shoulder:number;elbow:number;reachError:number;}
//#endregion
//#region Pure numerical kernels
export const clamp=(x:number,a=0,b=1):number=>Math.min(b,Math.max(a,x));
export const ease=(x:number):number=>{const u=clamp(x);return u*u*u*(10+u*(-15+6*u));};
export const mix=(a:number,b:number,t:number):number=>a+(b-a)*t;
export const phase=(t:number,a:number,b:number):number=>ease((t-a)/(b-a));
const stageBounds:readonly [number,Stage][]=[[TIMING.approachEnd,'approach'],[TIMING.gripEnd,'grip'],[TIMING.transferEnd,'transfer'],[TIMING.releaseEnd,'release'],[TIMING.returnEnd,'return'],[PERIOD,'transport']];
const pressBounds:readonly [number,PressStage][]=[[TIMING.gripEnd,'ready'],[PRESS.clampStart,'clearance'],[PRESS.clampEnd,'clamp'],[PRESS.injectionEnd,'inject'],[PRESS.cureEnd,'cure'],[PRESS.openEnd,'open'],[PRESS.ejectEnd,'eject'],[PERIOD,'ready']];
const pressStageAt=(t:number):PressStage=>pressBounds.find(s=>t<s[0])?.[1]??'ready';
const stageAt=(t:number):Stage=>stageBounds.find(s=>t<s[0])?.[1]??'transport';
interface Track {readonly t:number;readonly x:number;readonly y:number;readonly z:number;readonly a:number}
// Wrist coordinates are authored in metres, not arbitrary mesh offsets.
const keys:readonly Track[]=[
 {t:0,x:.7,y:2.72,z:.15,a:0},{t:2.5,x:-1.35,y:2.75,z:.7,a:-Math.PI/2},
 {t:4,x:-2.32,y:1.65,z:0,a:-Math.PI/2},{t:6,x:-2.32,y:1.65,z:0,a:-Math.PI/2},
 {t:8,x:-1.65,y:2.35,z:.6,a:-Math.PI/2},{t:10,x:.1,y:2.65,z:1.6,a:-.65},
 {t:13,x:BELT[0],y:BELT[1]+GRIP_OFFSET,z:BELT[2],a:0},
 {t:14,x:BELT[0],y:BELT[1]+GRIP_OFFSET,z:BELT[2],a:0},{t:16,x:1.45,y:2.35,z:1.4,a:0},
 {t:21,x:.7,y:2.72,z:.15,a:0},{t:22,x:.7,y:2.72,z:.15,a:0}];
export const createSnapshot=():Snapshot=>({tick:0,cycle:0,time:0,stage:'approach',pressStage:'ready',pressProductId:0,owner:'mold',platen:CELL.mold.stroke,ejector:.16,injection:0,toolX:0,toolY:0,toolZ:0,toolAngle:0,jaw:1,panelX:0,panelY:0,panelZ:0,panelAngle:0,roller:0,productId:0,yaw:0,shoulder:0,elbow:0,reachError:0,wristX:0,wristY:0,wristZ:0,wristCondition:1});
export function evaluate(tick:number,out:Snapshot):Snapshot {
 const absolute=Math.max(0,tick)/HZ; const t=absolute%PERIOD;
 out.tick=tick;out.cycle=Math.floor(absolute/PERIOD);out.productId=out.cycle;out.time=t;out.stage=stageAt(t);out.pressStage=pressStageAt(t);out.pressProductId=out.cycle+Number(t>=PRESS.clampStart);
 // The next shot starts only after the authored robot clearance marker.
 out.platen=CELL.mold.stroke*(1-phase(t,PRESS.clampStart,PRESS.clampStart+(PRESS.clampEnd-PRESS.clampStart)/PLAYBACK.press)+phase(t,PRESS.cureEnd,PRESS.cureEnd+(PRESS.openEnd-PRESS.cureEnd)/PLAYBACK.press));
 out.ejector=.16*(1-phase(t,TIMING.gripEnd,PRESS.retractEnd)+phase(t,PRESS.openEnd,PRESS.ejectEnd));
 out.injection=phase(t,PRESS.clampEnd,PRESS.injectionEnd)-phase(t,PRESS.injectionEnd,PRESS.cureEnd);
 const i=Math.max(1,keys.findIndex(k=>t<k.t));const a=keys[i-1]!,b=keys[i]!;const rate=a.t>=TIMING.gripEnd&&a.t<TIMING.returnEnd?PLAYBACK.robotTravel:1;const s=phase(t,b.t-(b.t-a.t)/rate,b.t);
 out.toolX=mix(a.x,b.x,s);out.toolY=mix(a.y,b.y,s);out.toolZ=mix(a.z,b.z,s);out.toolAngle=mix(a.a,b.a,s);
 out.jaw=1-phase(t,TIMING.approachEnd,TIMING.gripEnd)+phase(t,TIMING.transferEnd,TIMING.releaseEnd);
 out.owner=t<TIMING.gripEnd?'mold':t<TIMING.releaseEnd?'robot':'conveyor';
 const angle=out.toolAngle; const heldX=out.toolX+Math.sin(angle)*GRIP_OFFSET;const heldY=out.toolY-Math.cos(angle)*GRIP_OFFSET;
 const travel=Math.min(EXIT-BELT[0],beltDistance(absolute)-beltDistance(out.cycle*PERIOD+TIMING.releaseEnd));
 switch(out.owner){
 case 'mold':out.panelX=MOLD[0]+out.ejector;out.panelY=MOLD[1];out.panelZ=MOLD[2];out.panelAngle=-Math.PI/2;break;
 case 'robot':out.panelX=heldX;out.panelY=heldY;out.panelZ=out.toolZ;out.panelAngle=angle;break;
 case 'conveyor':out.panelX=BELT[0]+travel;out.panelY=BELT[1];out.panelZ=BELT[2];out.panelAngle=0;break;
 }
 out.roller=beltDistance(absolute)/ROLLER_RADIUS;
 const x=out.toolX-BASE[0],z=out.toolZ-BASE[2],y=out.toolY-SHOULDER;const radial=Math.hypot(x,z);const distance=Math.hypot(radial,y);
 const cos=clamp((distance*distance-UPPER*UPPER-FORE*FORE)/(2*UPPER*FORE),-1,1);
 out.elbow=-Math.acos(cos);out.shoulder=Math.atan2(y,radial)-Math.atan2(FORE*Math.sin(out.elbow),UPPER+FORE*Math.cos(out.elbow));out.yaw=-Math.atan2(z,x);
 out.reachError=Math.abs(distance-Math.hypot(UPPER+FORE*Math.cos(out.elbow),FORE*Math.sin(out.elbow)));
 solveWrist(out.yaw,out.shoulder,out.elbow,out.toolAngle,out);
 return out;
}
//#endregion
//#region Continuous conveyor and bounded generational product pool
// One shared belt displacement. Smooth stop for placement, then restart.
// Integral of smoothstep velocity on the one-second acceleration ramps.
const rampIntegral=(u:number):number=>{const x=clamp(u);return x*x*x*x*(2.5+x*(-3+x));};
export function beltDistance(absolute:number):number {
 const cycle=Math.floor(absolute/PERIOD),t=absolute-cycle*PERIOD;
 const brake=CELL.timing.brakeStart,release=TIMING.releaseEnd;
 const moving=Math.min(t,brake)+clamp(t-brake)-rampIntegral(t-brake)+rampIntegral(t-release)+Math.max(0,t-release-1);
 return BELT_SPEED*(cycle*(PERIOD-2)+moving);
}
export interface ProductPose {slot:number;generation:number;id:number;owner:Ownership;x:number;y:number;z:number;angle:number;}
export const createProductPose=(slot:number):ProductPose=>({slot,generation:-1,id:-1,owner:'exit',x:EXIT,y:BELT[1],z:BELT[2],angle:0});
export function evaluateProduct(s:Snapshot,out:ProductPose):ProductPose {
 const newest=s.pressProductId;
 const id=newest-(((newest-out.slot)%PRODUCT_CAPACITY+PRODUCT_CAPACITY)%PRODUCT_CAPACITY);
 out.id=id;out.generation=Math.floor(id/PRODUCT_CAPACITY);
 const relation=id===s.cycle?'current':id>s.cycle?'next':'earlier';
 switch(relation){
 case 'current':out.owner=s.owner;out.x=s.panelX;out.y=s.panelY;out.z=s.panelZ;out.angle=s.panelAngle;break;
 case 'next':out.owner=s.time<PRESS.openEnd?'forming':'mold';out.x=MOLD[0]+s.ejector;out.y=MOLD[1];out.z=MOLD[2];out.angle=-Math.PI/2;break;
 case 'earlier':{
  const absolute=s.tick/HZ,travel=beltDistance(absolute)-beltDistance(id*PERIOD+TIMING.releaseEnd);
  const age=(absolute-id*PERIOD-PRIMARY_ARRIVAL)/PLAYBACK.production;
  // Match entry velocity, then transition to independent inspection-belt speed.
  const u=clamp(age/TRANSFER_SECONDS);
  const distance=CELL.conveyor.speedMps*TRANSFER_SECONDS*u+(OUTFEED_SPEED-CELL.conveyor.speedMps)*TRANSFER_SECONDS*rampIntegral(u)+OUTFEED_SPEED*Math.max(0,age-TRANSFER_SECONDS);
  const lane=age>=0?'inspection':'conveyor';
  out.owner=id<0||distance>=OUTFEED_END-EXIT?'exit':lane;
  out.x=lane==='inspection'?EXIT+clamp(distance,0,OUTFEED_END-EXIT):BELT[0]+clamp(travel,0,EXIT-BELT[0]);
  out.y=BELT[1];out.z=BELT[2];out.angle=0;break;
 }
 }
 return out;
}
//#endregion
//#region Authoritative clock and lifecycle
export class SimulationClock {
 tick=0; private accumulator=0; private last=-1;
 reset(tick=0):void{this.tick=Math.max(0,Math.floor(tick));this.accumulator=0;this.last=-1;}
 sample(ms:number):number{const delta=this.last<0?0:Math.max(0,(ms-this.last)/1000);this.last=ms;this.accumulator+=delta*HZ;const whole=Math.floor(this.accumulator+1e-9);this.accumulator-=whole;this.tick+=whole;return this.tick+Math.max(0,this.accumulator);}
 rebase():void{this.last=-1;}
}
const transitions:Partial<Record<Lifecycle,Partial<Record<Command['type'],Lifecycle>>>>={ready:{play:'playing',dispose:'disposed'},playing:{pause:'paused',suspend:'suspended',enter:'transitioning',dispose:'disposed'},paused:{play:'playing',suspend:'suspended',enter:'transitioning',dispose:'disposed'},suspended:{resume:'playing',dispose:'disposed'},transitioning:{complete:'entered',cancel:'playing',reset:'playing',dispose:'disposed'},entered:{return:'transitioning',reset:'playing',dispose:'disposed'},faulted:{dispose:'disposed'}};
export class EntranceMachine {
 state:Lifecycle='ready';readonly clock=new SimulationClock();
 dispatch(c:Command):Lifecycle{switch(c.type){case 'seek':this.clock.reset(c.tick);break;case 'reset':this.clock.reset();break;default:break;}const next=transitions[this.state]?.[c.type]??this.state;this.state=next;this.clock.rebase();return next;}
}
//#endregion

//#region Independent temporal domains
/** Pure anchored projections of a single host clock. No secondary clocks or callbacks. */
export class PlaybackDomains {
 productionTick=INTRO_TICK; cameraTick=CAMERA_INTRO_TICK; utilityTick=0;
 private hostOrigin=INTRO_TICK; private productionOrigin=INTRO_TICK;
 private cameraOrigin=CAMERA_INTRO_TICK; private utilityOrigin=0;
 sample(hostTick:number):void {
  const delta=hostTick-this.hostOrigin;
  this.productionTick=this.productionOrigin+delta*PLAYBACK.production;
  this.cameraTick=this.cameraOrigin+delta*PLAYBACK.camera;
  this.utilityTick=this.utilityOrigin+delta*PLAYBACK.utility;
 }
 /** Seeking production alone must never alter camera position or utility phase. */
 seek(hostTick:number,productionTick:number):void {
  this.hostOrigin=hostTick;this.productionOrigin=productionTick;
  this.cameraOrigin=this.cameraTick;this.utilityOrigin=this.utilityTick;
  this.sample(hostTick);
 }
 restoreCamera(hostTick:number,cameraTick:number):void {
  this.seek(hostTick,this.productionTick);this.cameraOrigin=cameraTick;this.cameraTick=cameraTick;
 }
 reset(hostTick=0,productionTick=0,cameraTick=0):void {
  this.hostOrigin=hostTick;this.productionOrigin=productionTick;
  this.cameraOrigin=cameraTick;this.utilityOrigin=0;this.sample(hostTick);
 }
}
//#endregion
