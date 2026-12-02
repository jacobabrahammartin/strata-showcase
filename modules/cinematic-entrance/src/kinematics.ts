//#region Analytic spherical wrist — Z/Y/X intrinsic joint axes
export interface WristPose {wristX:number;wristY:number;wristZ:number;wristCondition:number;}
/** Decompose Rz(-shoulder-elbow) Ry(-base) Rz(tool). No objects allocated. */
export function solveWrist(yaw:number,shoulder:number,elbow:number,tool:number,out:WristPose):void {
    const a=-(shoulder+elbow), b=-yaw;
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),ct=Math.cos(tool),st=Math.sin(tool);
    const m11=ca*cb*ct-sa*st,m21=sa*cb*ct+ca*st,m31=-sb*ct;
    const m32=sb*st,m33=cb;
    out.wristY=Math.asin(Math.max(-1,Math.min(1,-m31)));
    out.wristCondition=Math.sqrt(Math.max(0,1-m31*m31));
    out.wristZ=Math.atan2(m21,m11);
    out.wristX=Math.atan2(m32,m33);
}
//#endregion
