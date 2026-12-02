import {clamp,ease,mix} from './simulation.js';
//#region Exclusive camera ownership and deterministic spherical pose
export type CameraMode='cinematic'|'orbit'|'returning'|'fixed';
export interface CameraPose {x:number;y:number;z:number;tx:number;ty:number;tz:number;}
export const createCameraPose=():CameraPose=>({x:0,y:0,z:0,tx:0,ty:0,tz:0});
const copyPose=(a:CameraPose,b:CameraPose):CameraPose=>Object.assign(b,a);
interface Polar {radius:number;yaw:number;elevation:number;}
const createPolar=():Polar=>({radius:1,yaw:0,elevation:0});
const polarFrom=(p:CameraPose,out:Polar):Polar=>{const x=p.x-p.tx,y=p.y-p.ty,z=p.z-p.tz;out.radius=Math.hypot(x,y,z);out.yaw=Math.atan2(x,z);out.elevation=Math.atan2(y,Math.hypot(x,z));return out;};
const shortest=(a:number,b:number):number=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
function writePolar(p:Polar,out:CameraPose):CameraPose{const flat=p.radius*Math.cos(p.elevation);out.x=out.tx+flat*Math.sin(p.yaw);out.y=out.ty+p.radius*Math.sin(p.elevation);out.z=out.tz+flat*Math.cos(p.yaw);return out;}
export class CameraDirector {
 mode:CameraMode='cinematic';readonly pose=createCameraPose();
 private readonly orbit=createPolar();private readonly from=createCameraPose();private readonly fromPolar=createPolar();private readonly toPolar=createPolar();private readonly blended=createPolar();private returnStart=-1;
 private readonly handlers:Record<CameraMode,(p:CameraPose,ms:number)=>CameraPose>={cinematic:p=>copyPose(p,this.pose),fixed:p=>copyPose(p,this.pose),orbit:()=>writePolar(this.orbit,this.pose),returning:(p,ms)=>this.blend(p,ms)};
 setReducedMotion(reduced:boolean):void{switch(this.mode){case 'cinematic':case 'fixed':this.mode=reduced?'fixed':'cinematic';break;case 'returning':if(reduced)this.mode='fixed';break;case 'orbit':break;}}
 takeOrbit():void{if(this.mode==='orbit')return;polarFrom(this.pose,this.orbit);this.mode='orbit';}
 drag(dx:number,dy:number):void{this.takeOrbit();this.orbit.yaw=clamp(this.orbit.yaw-dx,-1.05,1.05);this.orbit.elevation=clamp(this.orbit.elevation+dy,.08,.65);this.limit();}
 zoom(scale:number):void{this.takeOrbit();this.orbit.radius=clamp(this.orbit.radius*scale,5,25);this.limit();}
 private limit():void{const maxRadiusY=(9.15-this.pose.ty)/Math.max(.08,Math.sin(this.orbit.elevation));const maxRadiusX=(16-Math.abs(this.pose.tx))/Math.max(.01,Math.abs(Math.sin(this.orbit.yaw)*Math.cos(this.orbit.elevation)));this.orbit.radius=clamp(this.orbit.radius,5,Math.max(5,Math.min(25,maxRadiusY,maxRadiusX)));}
 returnToCinema(reduced:boolean):void{switch(this.mode){case 'orbit':writePolar(this.orbit,this.pose);copyPose(this.pose,this.from);polarFrom(this.from,this.fromPolar);this.returnStart=-1;this.mode=reduced?'fixed':'returning';break;default:break;}}
 sample(p:CameraPose,ms:number):CameraPose{return this.handlers[this.mode](p,ms);}
 private blend(p:CameraPose,ms:number):CameraPose{this.returnStart=this.returnStart<0?ms:this.returnStart;const u=ease((ms-this.returnStart)/900);polarFrom(p,this.toPolar);this.pose.tx=mix(this.from.tx,p.tx,u);this.pose.ty=mix(this.from.ty,p.ty,u);this.pose.tz=mix(this.from.tz,p.tz,u);this.blended.radius=mix(this.fromPolar.radius,this.toPolar.radius,u);this.blended.yaw=this.fromPolar.yaw+shortest(this.fromPolar.yaw,this.toPolar.yaw)*u;this.blended.elevation=mix(this.fromPolar.elevation,this.toPolar.elevation,u);writePolar(this.blended,this.pose);if(u===1){this.mode='cinematic';copyPose(p,this.pose);}return this.pose;}
}
//#endregion
//#region Pointer capture and bounded gesture state
export class OrbitInputAdapter {
 private readonly ids=[-1,-1];private readonly xs=[0,0];private readonly ys=[0,0];
 constructor(private readonly element:HTMLElement,private readonly director:CameraDirector,private readonly changed:()=>void,signal:AbortSignal,private readonly enabled:()=>boolean=()=>true){
  const on=(event:string,fn:EventListener,passive=true)=>element.addEventListener(event,fn,{signal,passive});
  on('pointerdown',e=>this.down(e as PointerEvent),false);on('pointermove',e=>this.move(e as PointerEvent),false);
  on('pointerup',e=>this.up(e as PointerEvent));on('pointercancel',e=>this.up(e as PointerEvent));on('lostpointercapture',e=>this.up(e as PointerEvent));
  on('wheel',e=>{if(!this.enabled())return;const w=e as WheelEvent;w.preventDefault();this.director.zoom(Math.exp(clamp(w.deltaY*(w.deltaMode===1?16:1),-500,500)*.0015));this.changed();},false);
  on('contextmenu',e=>e.preventDefault(),false);
  const commands:Record<string,()=>void>={ArrowLeft:()=>this.director.drag(-.12,0),ArrowRight:()=>this.director.drag(.12,0),ArrowUp:()=>this.director.drag(0,.08),ArrowDown:()=>this.director.drag(0,-.08),'+':()=>this.director.zoom(.9),'-':()=>this.director.zoom(1.1)};
  on('keydown',e=>{const k=e as KeyboardEvent;const action=commands[k.key];if(!action||!this.enabled())return;k.preventDefault();action();this.changed();});
 }
 private down(e:PointerEvent):void{const i=this.ids.indexOf(-1);if(!this.enabled()||i<0||this.ids.includes(e.pointerId)||e.button!==0)return;e.preventDefault();this.ids[i]=e.pointerId;this.xs[i]=e.clientX;this.ys[i]=e.clientY;this.element.setPointerCapture(e.pointerId);this.element.focus({preventScroll:true});}
 private move(e:PointerEvent):void{const i=this.ids.indexOf(e.pointerId);if(i<0||!this.enabled())return;e.preventDefault();const x=this.xs[i]!,y=this.ys[i]!,other=1-i;const dx=e.clientX-x,dy=e.clientY-y;this.xs[i]=e.clientX;this.ys[i]=e.clientY;if(this.ids[other]!==-1){const before=Math.hypot(x-this.xs[other]!,y-this.ys[other]!),after=Math.hypot(e.clientX-this.xs[other]!,e.clientY-this.ys[other]!);this.director.zoom(Math.max(4,before)/Math.max(4,after));}else{const size=Math.max(1,Math.min(this.element.clientWidth,this.element.clientHeight));this.director.drag(dx/size*2.6,dy/size*1.8);}this.changed();}
 private up(e:PointerEvent):void{const i=this.ids.indexOf(e.pointerId);if(i>=0)this.ids[i]=-1;}
}
//#endregion
