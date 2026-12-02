import * as T from 'three';
import {clamp,mix} from './simulation.js';
//#region Stencil aperture and actual triangle-cluster transport
function apertureShape(points){const s=new T.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s;}
const portalPoints=[[-.82,-1], [.55,-1],[1,-.47],[.82,1],[-.55,1],[-1,.47]];
const outerPoints=portalPoints.map(([x,y])=>[x*1.13,y*1.13]);
function stencilMaterial(material,ref=1){
 Object.assign(material,{transparent:true,stencilWrite:true,stencilRef:ref,stencilFunc:T.EqualStencilFunc,stencilFail:T.KeepStencilOp,stencilZFail:T.KeepStencilOp,stencilZPass:T.KeepStencilOp});return material;
}
export function createEntrancePortal(camera,geometry,materials){
 const host=new T.Group();host.name='STRATA entrance stencil layer';host.renderOrder=1000;camera.add(host);host.visible=false;
 const aperture=apertureShape(portalPoints),maskGeo=new T.ShapeGeometry(aperture);
 const maskMat=new T.MeshBasicMaterial({colorWrite:false,depthTest:false,depthWrite:false,transparent:true,stencilWrite:true,stencilRef:1,stencilFunc:T.AlwaysStencilFunc,stencilFail:T.KeepStencilOp,stencilZFail:T.KeepStencilOp,stencilZPass:T.ReplaceStencilOp});
 const mask=new T.Mesh(maskGeo,maskMat);mask.position.z=-6;mask.renderOrder=1000;host.add(mask);
 const blackMat=stencilMaterial(new T.ShaderMaterial({depthTest:false,depthWrite:true,vertexShader:'varying vec2 vUV; void main(){vUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 vUV; void main(){float glow=0.012*max(0.,1.-length(vUV-vec2(.5)));gl_FragColor=vec4(vec3(.009,.014,.020)+glow,1.);}'}));
 const black=new T.Mesh(maskGeo,blackMat);black.position.z=-6;black.renderOrder=1001;host.add(black);
 const emblemShape=apertureShape(outerPoints);const hole=new T.Path();portalPoints.slice().reverse().forEach(([x,y],i)=>i?hole.lineTo(x,y):hole.moveTo(x,y));hole.closePath();emblemShape.holes.push(hole);
 const emblemGeo=new T.ExtrudeGeometry(emblemShape,{depth:.12,bevelEnabled:true,bevelSize:.025,bevelThickness:.025,bevelSegments:2,steps:1});
 const emblemMat=new T.MeshBasicMaterial({color:0xb82639,transparent:true,depthTest:false,depthWrite:false});const emblem=new T.Mesh(emblemGeo,emblemMat);emblem.position.z=-5.98;emblem.renderOrder=1006;host.add(emblem);
 // Actual 3D test cards, clipped by the same stencil. Not the main presentation implementation.
 const cardRoot=new T.Group();host.add(cardRoot);
 const cardGeo=geometry.box(1.8,2.5,.08,.055);
 const cardMat=stencilMaterial(new T.MeshBasicMaterial({color:0x16242e,depthTest:true,depthWrite:true}));
 const cardEdgeMat=stencilMaterial(new T.MeshBasicMaterial({color:0xaebac5,depthTest:true,depthWrite:true}));
 const red=stencilMaterial(materials.get('red').clone());red.depthTest=true;red.depthWrite=true;red.transparent=true;
 const cards=Array.from({length:3},(_,i)=>{const g=new T.Group();cardRoot.add(g);const body=new T.Mesh(cardGeo,cardMat);body.renderOrder=1002;g.add(body);const edge=new T.Mesh(geometry.box(1.67,.022,.018,.004),cardEdgeMat);edge.position.set(0,1.15,.05);edge.renderOrder=1003;g.add(edge);return g;});
 const target=new T.Mesh(geometry.panel(),red);target.name='Canonical destination screening panel';target.rotation.set(.63,-.18,.08);target.position.set(0,.18,.23);target.scale.setScalar(1.32);target.renderOrder=1004;cards[1].add(target);
 // Immutable canonical source; one geometry copy with triangle-center attributes.
 const base=geometry.panel(),fragmentGeo=base.index?base.toNonIndexed():base.clone();
 const pos=fragmentGeo.getAttribute('position'),centers=new Float32Array(pos.count*3);
 for(let i=0;i<pos.count;i+=3){const x=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3,y=(pos.getY(i)+pos.getY(i+1)+pos.getY(i+2))/3,z=(pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2))/3;for(let k=0;k<3;k++){const j=(i+k)*3;centers[j]=x;centers[j+1]=y;centers[j+2]=z;}}
 fragmentGeo.setAttribute('clusterCenter',new T.BufferAttribute(centers,3));
 const sourceWorld=new T.Matrix4(),sourceView=new T.Matrix4(),targetView=new T.Matrix4(),sourcePoint=new T.Vector3();
 const fragmentMat=new T.ShaderMaterial({uniforms:{sourceMatrix:{value:sourceView},destinationMatrix:{value:targetView},travel:{value:0}},vertexShader:`
 attribute vec3 clusterCenter;uniform mat4 sourceMatrix,destinationMatrix;uniform float travel;varying vec3 vN;varying float vLight;
 void main(){float t=travel;float arc=sin(3.14159265*t);vec3 src=(sourceMatrix*vec4(position,1.)).xyz;vec3 dst=(destinationMatrix*vec4(position,1.)).xyz;
 vec3 center=clusterCenter;vec3 offset=vec3(sin(center.x*29.+center.z*11.),cos(center.z*31.+center.x*7.),sin(center.x*17.-center.z*13.));
 vec3 p=mix(src,dst,t)+arc*(offset*.55+vec3(0.,.32,0.));
 vN=normalize(mix(mat3(sourceMatrix)*normal,mat3(destinationMatrix)*normal,t));vLight=.42+.58*abs(dot(vN,normalize(vec3(.5,.7,1.))));gl_Position=projectionMatrix*vec4(p,1.);}
 `,fragmentShader:'varying vec3 vN; varying float vLight; void main(){gl_FragColor=vec4(vec3(.72,.075,.105)*vLight,1.);}',side:T.DoubleSide,depthTest:false,depthWrite:false,transparent:true});
 const fragments=new T.Mesh(fragmentGeo,fragmentMat);fragments.frustumCulled=false;fragments.renderOrder=1005;host.add(fragments);
 let sourceId=-1;let current=0;
 function capture(slot){const mesh=slot?.panel;if(!mesh)throw Error('No visible manufactured source panel');mesh.updateWorldMatrix(true,false);sourceWorld.copy(mesh.matrixWorld);sourcePoint.setFromMatrixPosition(sourceWorld);sourceId=slot.pose.id;return sourcePoint;}
 function apply(tracks,aspect,reduced=false){
  const p=tracks.progress;current=p;host.visible=p>0;const opening=tracks.portal;
  const h=6*Math.tan(T.MathUtils.degToRad(camera.fov*.5)),wide=h*aspect;
  const full=Math.max(h,wide)*2.1+.15,scale=mix(.10,full,opening);
  mask.scale.set(scale,scale,1);black.scale.copy(mask.scale);emblem.scale.set(scale,scale,1);
  mask.visible=black.visible=emblem.visible=p>.38;emblem.visible=p>.38&&opening<.999;
  const fit=Math.min(1,aspect/.85);cardRoot.scale.setScalar(fit);
  cards.forEach((c,i)=>{const side=i-1;c.position.set(side*mix(3.8,1.8,tracks.cards),0,-4.7/fit-Math.abs(side)*.55);c.rotation.y=side*mix(.72,.38,tracks.cards);c.visible=p>.55;});
  target.visible=p>=.94;fragments.visible=!reduced&&p>.12&&p<.94;
  camera.updateMatrixWorld(true);host.updateMatrixWorld(true);
  sourceView.multiplyMatrices(camera.matrixWorldInverse,sourceWorld);targetView.multiplyMatrices(camera.matrixWorldInverse,target.matrixWorld);
  fragmentMat.uniforms.travel.value=tracks.transport;
 }
 function evidence(){return {progress:current,sourceId,triangles:pos.count/3,stencil:maskMat.stencilWrite&&maskMat.stencilZPass===T.ReplaceStencilOp,portalVisible:mask.visible&&host.visible,fragmentVisible:fragments.visible&&host.visible,destinationVisible:target.visible&&host.visible,sourcePosition:sourcePoint.toArray(),cardCount:cards.length};}
 function dispose(){camera.remove(host);maskGeo.dispose();emblemGeo.dispose();fragmentGeo.dispose();[maskMat,blackMat,emblemMat,cardMat,cardEdgeMat,red,fragmentMat].forEach(m=>m.dispose());}
 return {capture,apply,evidence,dispose};
}
//#endregion
