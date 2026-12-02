import * as T from 'three';import {Builder,group,mesh,seq,batchRigidMeshes} from './geometry.js';
import {HZ,BASE,SHOULDER,UPPER,FORE,MOLD,BELT,EXIT,GRIP_OFFSET,ROLLER_RADIUS,PRODUCT_CAPACITY,OUTFEED_END,OUTFEED_SPEED,PLAYBACK,createProductPose,evaluateProduct} from './simulation.js';
import {CELL} from './cell.generated.js';
import {createSnapshot,evaluate} from './simulation.js';
import {cellTick} from './production.js';
//#region Architectural environment
export function createEnvironment(scene,b){
 const root=group(scene);b.box(root,'floor',0,-.14,-5,36,.26,34,.02);b.box(root,'wall',0,4.9,-20,36,10,.25);b.box(root,'wall',-17.8,4.9,-6,.25,10,28);b.box(root,'dark',0,9.9,-6,36,.2,29);
 const xs=seq(8,i=>-15+i*4.5);b.instances(root,b.g.box(.27,9.6,.32,.012),'dark',xs.flatMap(x=>[[x,4.8,-19.7],[x,4.8,7.7]]));b.instances(root,b.g.box(.23,.32,27.5,.01),'steel',xs.map(x=>[x,9.3,-6]));
 b.instances(root,b.g.box(35,.19,.25,.01),'dark',seq(13,i=>[0,9,-18+i*2]));
 b.instances(root,b.g.box(.07,8.7,.08,.005),'steel',seq(72,i=>[-17.5+i*.49,4.7,-19.81]));
 b.instances(root,b.g.box(34,.04,.035,.004),'dark',seq(21,i=>[0,.005,-19.4+i*1.4]));
 b.instances(root,b.g.box(.035,.008,28,.002),'dark',seq(13,i=>[-16+i*2.7,.002,-6]));
 b.instances(root,b.g.box(.13,.012,7,.002),'yellow',[[-6.6,.007,.6],[6.8,.007,.6]]);
 b.instances(root,b.g.box(2.7,.10,.42,.025),'glow',xs.flatMap(x=>[-16,-10,-4,2,6].map(z=>[x,8.6,z])));
 xs.forEach(x=>{b.box(root,'dark',x,8.78,-4,2.9,.17,.48);b.box(root,'dark',x,8.78,2,2.9,.17,.48);});
 // Safety fencing with actual repeated thin steel members and anchored posts.
 const fence=group(root,0,0,-15.5);b.instances(fence,b.g.box(.045,2.1,.045,.008),'yellow',seq(13,i=>[-6+i,1.05,0]));b.instances(fence,b.g.box(.018,1.7,.018,.002),'dark',seq(121,i=>[-6+i*.10,1.17,.015]));b.instances(fence,b.g.box(12,.018,.018,.002),'dark',seq(18,i=>[0,.32+i*.10,.015]));b.box(fence,'yellow',0,.25,0,12,.06,.05);b.box(fence,'yellow',0,2.08,0,12,.06,.05);
 // Background storage, machines and utility infrastructure.
 const rear=group(root,0,0,-12);
 seq(4,i=>-12+i*3).forEach(x=>{b.box(rear,'paint',x,1.5,-6,2.4,3,1.35);b.box(rear,'white',x,1.6,-5.29,2.12,2.7,.08);b.box(rear,'dark',x,.2,-5.2,2.25,.35,.1);b.box(rear,'black',x+.55,2.25,-5.22,.45,.36,.07);b.box(rear,'green',x+.55,2.25,-5.17,.36,.27,.025);});
 seq(3,i=>4+i*3.1).forEach(x=>{b.instances(rear,b.g.box(.09,4.2,.09,.008),'dark',[[x-1,2.1,-6.7],[x+1,2.1,-6.7],[x-1,2.1,-5.3],[x+1,2.1,-5.3]]);seq(3,j=>.4+j*1.45).forEach(y=>{b.box(rear,'steel',x,y,-6,2.2,.1,1.5);b.box(rear,'white',x-.4,y+.4,-6,.65,.68,1.1);b.box(rear,'dark',x+.45,y+.32,-6,.72,.55,1.1);});});
 return root;
}
//#endregion
//#region Injection press assembly
export function createPress(scene,b){
 const p=group(scene);b.box(p,'paint',-4.05,.34,0,5.55,.68,2.35,.06);b.box(p,'dark',-4.05,.12,0,5.6,.24,2.4);b.box(p,'steel',-4.05,.71,0,5.35,.12,2.15);
 b.box(p,'white',-5.65,1.82,0,2.18,2.2,2.05,.06);b.box(p,'dark',-5.65,1.84,1.04,1.78,1.72,.09);b.instances(p,b.g.box(1.38,.035,.04,.004),'steel',seq(12,i=>[-5.65,1.16+i*.12,1.1]));
 b.box(p,'paint',-4.0,3.05,0,2.2,.3,2.1);b.box(p,'dark',-3.25,1.65,0,.38,1.9,1.65);b.box(p,'steel',-3.01,1.65,0,.18,1.52,1.28);
 b.box(p,'steel',-2.85,1.65,0,.22,.96,.79,.035);b.box(p,'dark',-2.72,1.65,0,.035,.88,.69,.01);
 // Tooling core pins follow the same 7 × 5 product pattern.
 const {width,length,columns,rows,rib,thickness,draft}=CELL.panel;const pitchX=(width-rib)/columns,pitchZ=(length-rib)/rows,clearance=CELL.mold.toolClearance;
 const pins=seq(columns,i=>-width/2+rib+i*pitchX+(pitchX-rib)/2).flatMap(x0=>seq(rows,j=>-length/2+rib+j*pitchZ+(pitchZ-rib)/2).map(z0=>[MOLD[0],MOLD[1]-x0,z0]));
 // Approximate visible tooling; final cavity/core machining validation is outstanding.
 b.instances(p,b.g.box(thickness+clearance,pitchX-rib-2*draft-2*clearance,pitchZ-rib-2*draft-2*clearance,.001),'chrome',pins);
 const tie=seq(2,i=>.93+i*1.45).flatMap(y=>[-.72,.72].map(z=>[-2.0,y,z,0,0,Math.PI/2]));b.instances(p,b.g.cylinder(.085,2.8,40),'chrome',tie);
 b.box(p,'dark',-.76,1.65,0,.25,1.85,1.65);b.box(p,'paint',-.76,.8,0,.52,.15,1.8);
 const moving=group(p,-2.42,1.65,0);b.box(moving,'steel',0,0,0,.28,1.52,1.28);b.box(moving,'dark',-.17,0,0,.15,1.0,.83);b.box(moving,'steel',-.13,0,0,.095,.91,.74);
 // Cavity perimeter aligned to the product envelope, not a filled decorative block.
 const rim=.028,depth=thickness+.002;[-1,1].forEach(sign=>{b.box(moving,'steel',-.21,sign*(width/2+rim/2),0,depth,rim,length+2*rim,.003);b.box(moving,'steel',-.21,0,sign*(length/2+rim/2),depth,width,rim,.003);});b.bolts(moving,[-.55,.55].flatMap(y=>[-.49,.49].map(z=>[.16,y,z,0,0,Math.PI/2])));
 b.cyl(p,'dark',-4.25,1.65,0,.25,1.1,'x');const injectionRod=b.cyl(p,'chrome',-3.77,1.65,0,.13,.7,'x');injectionRod.userData.dynamic=true;b.cyl(p,'steel',-4.8,1.65,0,.35,.23,'x');
 const hopper=mesh(p,b.g.lathe([[0,0],[.12,0],[.12,.28],[.43,.78],[.43,.96],[.4,1.0],[0,1.0]]),b.m.get('steel'),-4.65,2.93,0);hopper.castShadow=true;
 b.box(p,'paint',-5.7,1.65,1.27,.9,1.2,.22,.04);b.box(p,'black',-5.7,1.87,1.4,.76,.49,.08);b.box(p,'glow',-5.7,1.87,1.45,.67,.39,.02);b.cyl(p,'red',-5.43,1.3,1.45,.085,.07,'z');
 b.box(p,'yellow',-4.2,.81,1.02,2.2,.07,.07);b.box(p,'yellow',-4.2,2.99,1.02,2.2,.07,.07);b.box(p,'glass',-4.2,1.9,1.03,2.12,2.1,.015,.003);
 const ejector=group(p,MOLD[0],MOLD[1],MOLD[2]);b.cyl(ejector,'chrome',-.12,0,0,.04,.25,'x');
 return {moving,ejector,apply(s){moving.position.x=-2.42+s.platen;ejector.position.x=MOLD[0]+s.ejector;injectionRod.position.x=-3.77+.12*s.injection;}};
}
//#endregion
//#region Industrial robot: yaw, shoulder, elbow, orientation wrist
export function createRobot(scene,b){
 const base=group(scene,...BASE);b.box(base,'dark',0,.16,0,1.05,.32,1.05,.055);b.bolts(base,[-.42,.42].flatMap(x=>[-.42,.42].map(z=>[x,.34,z])));b.cyl(base,'steel',0,.39,0,.43,.16);const j1=group(base,0,.45,0);b.cyl(j1,'yellow',0,.2,0,.36,.42);b.box(j1,'yellow',0,.51,0,.57,.63,.6,.10);
 const j2=group(j1,0,SHOULDER-.45,0);b.cyl(j2,'dark',0,0,0,.37,.52,'z');b.cyl(j2,'steel',0,0,.28,.26,.075,'z');b.cyl(j2,'steel',0,0,-.28,.26,.075,'z');
 mesh(j2,b.g.casting(UPPER,.29,.23),b.m.get('yellow'));b.box(j2,'dark',UPPER*.43,0,-.25,.74,.1,.09,.035);
 const j3=group(j2,UPPER,0,0);b.cyl(j3,'yellow',0,0,0,.28,.5,'z');b.cyl(j3,'steel',0,0,.26,.19,.065,'z');mesh(j3,b.g.casting(FORE,.24,.15),b.m.get('yellow'));b.box(j3,'dark',FORE*.46,0,-.17,.74,.10,.10,.035);
 const wrist=group(j3,FORE,0,0);b.cyl(wrist,'dark',0,0,0,.185,.29,'z');const j4=group(wrist);const j5=group(j4);const j6=group(j5);b.cyl(j4,'yellow',0,0,0,.15,.27);b.cyl(j5,'steel',0,.03,0,.13,.12);b.box(j6,'dark',0,-.045,0,.56,.11,.24,.035);b.box(j6,'steel',0,-.11,0,.5,.045,.19,.008);
 const left=group(j6,0,-.10,.17),right=group(j6,0,-.10,-.17);[left,right].forEach(g=>{b.box(g,'steel',0,-.065,0,.43,.13,.055,.01);b.box(g,'rubber',0,-.12,0,.38,.045,.08,.006);});
 // Flexible harness: fixed topology, one dynamic vertex buffer, analytically sampled cable.
 const N=40,R=10,arr=new Float32Array((N+1)*(R+1)*3),normals=new Float32Array(arr.length),idx=[];for(let i=0;i<N;i++)for(let k=0;k<R;k++){const a=i*(R+1)+k;idx.push(a,a+R+1,a+1,a+1,a+R+1,a+R+2);}const cableGeo=new T.BufferGeometry();cableGeo.setAttribute('position',new T.BufferAttribute(arr,3).setUsage(T.DynamicDrawUsage));cableGeo.setAttribute('normal',new T.BufferAttribute(normals,3).setUsage(T.DynamicDrawUsage));cableGeo.setIndex(idx);const cable=mesh(scene,cableGeo,b.m.get('rubber'));cable.frustumCulled=false;cable.userData.dynamic=true;
 const p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3(),p3=new T.Vector3(),v=new T.Vector3(),tangent=new T.Vector3(),side=new T.Vector3(),up=new T.Vector3(),ref=new T.Vector3(0,0,1);
 function updateCable(){j2.getWorldPosition(p0);scene.worldToLocal(p0);p0.z-=.3;j3.getWorldPosition(p1);scene.worldToLocal(p1);p1.y+=.27;p1.z-=.27;wrist.getWorldPosition(p3);scene.worldToLocal(p3);p3.y+=.11;p3.z-=.14;p2.copy(p1).lerp(p3,.6);p2.y+=.24;for(let i=0;i<=N;i++){const t=i/N,u=1-t;v.set(0,0,0).addScaledVector(p0,u*u*u).addScaledVector(p1,3*u*u*t).addScaledVector(p2,3*u*t*t).addScaledVector(p3,t*t*t);tangent.set(0,0,0).addScaledVector(p0,-3*u*u).addScaledVector(p1,3*u*u-6*u*t).addScaledVector(p2,6*u*t-3*t*t).addScaledVector(p3,3*t*t).normalize();side.crossVectors(tangent,ref);side.lengthSq()<1e-8&&side.set(1,0,0);side.normalize();up.crossVectors(tangent,side).normalize();for(let k=0;k<=R;k++){const a=k/R*Math.PI*2,off=(i*(R+1)+k)*3,c=.043*Math.cos(a),d=.043*Math.sin(a);arr[off]=v.x+side.x*c+up.x*d;arr[off+1]=v.y+side.y*c+up.y*d;arr[off+2]=v.z+side.z*c+up.z*d;normals[off]=(side.x*c+up.x*d)/.043;normals[off+1]=(side.y*c+up.y*d)/.043;normals[off+2]=(side.z*c+up.z*d)/.043;}}cableGeo.attributes.position.needsUpdate=true;cableGeo.attributes.normal.needsUpdate=true;}
 return {tool:j6,apply(s){j1.rotation.y=s.yaw;j2.rotation.z=s.shoulder;j3.rotation.z=s.elbow;j4.rotation.z=s.wristZ;j5.rotation.y=s.wristY;j6.rotation.x=s.wristX;left.position.z=.11+.24*s.jaw;right.position.z=-left.position.z;updateCable();},dispose(){cableGeo.dispose();}};
}
//#endregion
//#region Conveyor and product handling
export function createConveyor(scene,b){const root=group(scene);const mid=(BELT[0]-.60+EXIT)/2;const len=EXIT-BELT[0]+.60;const z=BELT[2];[-.47,.47].forEach(d=>{b.box(root,'steel',mid,.75,z+d,len,.26,.10,.02);b.instances(root,b.g.box(.11,.7,.11,.012),'dark',seq(5,i=>[mid-len/2+.32+i*(len-.64)/4,.35,z+d]));});b.box(root,'dark',mid,.46,z,len,.12,.88);
 const n=47,start=mid-len/2+.08,spacing=(len-.16)/(n-1);const rollers=new T.InstancedMesh(b.g.cylinder(ROLLER_RADIUS,.88,28),b.m.get('chrome'),n);rollers.castShadow=true;rollers.receiveShadow=true;root.add(rollers);const markGeo=b.g.get('roller-index-mark',()=>new T.BoxGeometry(.008,.78,.003).translate(ROLLER_RADIUS,0,0));const marks=new T.InstancedMesh(markGeo,b.m.get('dark'),n);root.add(marks);const tmp=new T.Object3D();const tilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2),spin=new T.Quaternion(),axis=new T.Vector3(0,1,0);b.instances(root,b.g.cylinder(.085,.10,24),'dark',seq(n,i=>[start+i*spacing,.84,z+.48,Math.PI/2,0,0]));
 b.box(root,'paint',mid,.62,z+.7,.8,.42,.4,.045);b.cyl(root,'steel',mid,.65,z+.96,.15,.35,'z');
 // Open inspection portal: physical clearance for every transferred panel.
 [-.55,.55].forEach(d=>b.box(root,'paint',EXIT,1.32,z+d,.38,1.15,.17,.025));b.box(root,'white',EXIT,1.90,z,.42,.20,1.27,.025);b.box(root,'green',EXIT,1.78,z,.13,.025,.82,.003);
 b.instances(root,b.g.cylinder(.045,.13,24),'steel',seq(n,i=>[start+i*spacing,.84,z-.48,Math.PI/2,0,0]));
 b.instances(root,b.g.box(.04,.05,.07,.004),'chrome',seq(65,i=>[mid-len/2+.12+i*(len-.24)/64,.72,z+.55]));
 b.box(root,'yellow',mid+1.2,1.33,z-.62,.07,1.1,.07,.01);b.box(root,'dark',mid+1.2,1.87,z-.42,.12,.10,.35,.015);b.box(root,'green',mid+1.2,1.87,z-.23,.06,.06,.02,.003);
 let lastRoller=NaN;return {apply(s){if(lastRoller===s.roller)return;lastRoller=s.roller;spin.setFromAxisAngle(axis,-s.roller);tmp.quaternion.copy(tilt).multiply(spin);for(let i=0;i<n;i++){tmp.position.set(start+i*spacing,BELT[1]-ROLLER_RADIUS-CELL.panel.thickness/2,z);tmp.updateMatrix();rollers.setMatrixAt(i,tmp.matrix);marks.setMatrixAt(i,tmp.matrix);}rollers.instanceMatrix.needsUpdate=true;marks.instanceMatrix.needsUpdate=true;},root};}
export function createProducts(scene,b){const slots=seq(PRODUCT_CAPACITY,slot=>({pose:createProductPose(slot),panel:mesh(scene,b.g.panel(),b.m.get('red'))}));slots.forEach(({panel},i)=>{panel.name=`manufactured-panel-slot-${i}`;panel.userData.dynamic=true;});return {getHandoff:()=>slots.filter(({panel,pose})=>panel.visible&&(pose.owner==='conveyor'||pose.owner==='inspection')).sort((a,b)=>Math.abs(a.pose.x-4)-Math.abs(b.pose.x-4))[0]??slots.find(({panel})=>panel.visible),getEvidence:()=>slots.map(({pose,panel})=>({id:pose.id,generation:pose.generation,owner:pose.owner,x:panel.position.x,visible:panel.visible})),apply(s){slots.forEach(({pose,panel})=>{evaluateProduct(s,pose);panel.position.set(pose.x,pose.y,pose.z);panel.rotation.set(0,0,pose.angle);panel.visible=pose.owner!=='exit'&&pose.owner!=='forming';panel.userData.productId=pose.id;panel.userData.generation=pose.generation;});},panel:slots[0].panel};}
//#endregion

//#region Deterministic visible auxiliary equipment
export function createUtilityMotion(scene,b){
 const fans=seq(4,i=>-12+i*3).map(x=>{
  const housing=group(scene,x-.58,2.18,-17.12);b.cyl(housing,'dark',0,0,0,.32,.075,'z');
  mesh(housing,b.g.torus(.30,.022),b.m.get('steel'),0,0,.075);
  const fan=group(housing,0,0,.07);b.cyl(fan,'chrome',0,0,0,.06,.085,'z');
  seq(5,i=>i*Math.PI*2/5).forEach(a=>{const blade=group(fan,0,0,0);blade.rotation.z=a;const part=b.box(blade,'steel',.155,0,0,.20,.075,.022,.009);part.rotation.z=.32;});
  return fan;
 });
 const apply=(_snapshot,utilityTick)=>fans.forEach((fan,i)=>{fan.rotation.z=utilityTick/HZ*(3.1+i*.3)+i*.4;});
 return {fan:fans[0],apply};
}
//#endregion

//#region Continuous downstream inspection and accumulation line
export function createInspectionConveyor(scene,b){
 const root=group(scene),z=BELT[2],length=OUTFEED_END-EXIT+.42,mid=EXIT+length/2;
 const height=BELT[1]-ROLLER_RADIUS-CELL.panel.thickness/2;
 [-.47,.47].forEach(d=>{
  b.box(root,'steel',mid,.75,z+d,length,.26,.10,.02);
  b.instances(root,b.g.box(.11,.7,.11,.012),'dark',seq(6,i=>[EXIT+.22+i*(length-.44)/5,.35,z+d]));
 });
 b.box(root,'dark',mid,.46,z,length,.12,.88);
 const n=Math.ceil(length/.12),spacing=length/n;
 const rolls=new T.InstancedMesh(b.g.cylinder(ROLLER_RADIUS,.88,28),b.m.get('chrome'),n);
 const stripe=new T.InstancedMesh(b.g.get('roller-index-mark',()=>new T.BoxGeometry(.008,.78,.003).translate(ROLLER_RADIUS,0,0)),b.m.get('dark'),n);
 root.add(rolls,stripe);rolls.castShadow=rolls.receiveShadow=true;
 const tmp=new T.Object3D(),tilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.PI/2),spin=new T.Quaternion(),axis=new T.Vector3(0,1,0);
 b.instances(root,b.g.cylinder(.085,.10,24),'dark',seq(n,i=>[EXIT+(i+.5)*spacing,.84,z+.48,Math.PI/2,0,0]));
 b.instances(root,b.g.cylinder(.045,.13,24),'steel',seq(n,i=>[EXIT+(i+.5)*spacing,.84,z-.48,Math.PI/2,0,0]));
 b.box(root,'paint',mid,.60,z+.72,.8,.4,.4,.04);b.cyl(root,'steel',mid,.64,z+.96,.15,.35,'z');
 // Open-ended enclosed discharge tunnel. Pool recycling occurs inside this occluded zone.
 const tunnel=OUTFEED_END+.04;
 [-.57,.57].forEach(d=>b.box(root,'dark',tunnel,1.32,z+d,1.48,1.20,.18,.025));
 b.box(root,'dark',tunnel,1.90,z,1.48,.20,1.32,.025);b.box(root,'black',tunnel+.68,1.40,z,.12,1.05,1.15,.01);
 b.box(root,'white',tunnel-.71,1.81,z,.08,.18,1.31,.012);
 // A small inspection sensor gantry, not a fictitious second manufacturing operation.
 [-.58,.58].forEach(d=>b.box(root,'yellow',EXIT+1.35,1.25,z+d,.07,1.02,.07,.01));
 b.box(root,'dark',EXIT+1.35,1.75,z,.12,.10,1.23,.015);b.box(root,'green',EXIT+1.35,1.68,z,.06,.025,.12,.003);
 let last=NaN;
 return {apply(s){const angle=s.tick/HZ/PLAYBACK.production*OUTFEED_SPEED/ROLLER_RADIUS;if(angle===last)return;last=angle;spin.setFromAxisAngle(axis,-angle);tmp.quaternion.copy(tilt).multiply(spin);for(let i=0;i<n;i++){tmp.position.set(EXIT+(i+.5)*spacing,height,z);tmp.updateMatrix();rolls.setMatrixAt(i,tmp.matrix);stripe.setMatrixAt(i,tmp.matrix);}rolls.instanceMatrix.needsUpdate=true;stripe.instanceMatrix.needsUpdate=true;},root};
}
//#endregion

 //#region Staggered independent manufacturing cells
export function createManufacturingCell(scene,b,config,snapshot=createSnapshot()){
 const root=group(scene,0,0,config.z);root.name='Manufacturing cell '+config.id;
 const press=createPress(root,b),robot=createRobot(root,b),conveyor=createConveyor(root,b),inspection=createInspectionConveyor(root,b),products=createProducts(root,b);
 const graph=[press,robot,conveyor,inspection,products];
 const batching=batchRigidMeshes(root,b.g);
 return {root,press,robot,products,snapshot,config,batching,apply(tick){evaluate(cellTick(tick,config),snapshot);graph.forEach(system=>system.apply(snapshot));},dispose(){robot.dispose();},evidence(){return {cell:config.id,tick:snapshot.tick,cycle:snapshot.cycle,stage:snapshot.stage,pressStage:snapshot.pressStage,productId:snapshot.productId,products:products.getEvidence().map(p=>({...p,globalId:config.id+':'+p.id}))};}};
}
//#endregion
