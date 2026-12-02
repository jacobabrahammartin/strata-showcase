import * as T from 'three';
import {CELL} from './cell.generated.js';
import {panelData} from './panel-data.js';
//#region Geometry and material registries
export class GeometryRegistry {
 constructor(){this.items=new Map();}
 get(key,create){const g=this.items.get(key)??create();this.items.set(key,g);return g;}
 box(x,y,z,bevel=.025){const key=`b/${x}/${y}/${z}/${bevel}`;return this.get(key,()=>{
  const r=Math.min(bevel,x*.24,y*.24,z*.24),w=x-2*r,h=y-2*r,d=z-2*r;
  const s=new T.Shape();s.moveTo(-w/2,-h/2);s.lineTo(w/2,-h/2);s.lineTo(w/2,h/2);s.lineTo(-w/2,h/2);s.closePath();
  const g=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:r>0,bevelSize:r,bevelThickness:r,bevelSegments:3,steps:1,curveSegments:4});g.translate(0,0,-d/2);return g;
 });}
 cylinder(r,h,n=32,r2=r){return this.get(`c/${r}/${r2}/${h}/${n}`,()=>new T.CylinderGeometry(r2,r,h,n));}
 lathe(profile,n=40){return this.get(`l/${JSON.stringify(profile)}/${n}`,()=>new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n));}
 casting(length,r0,r1){return this.get(`casting/${length}/${r0}/${r1}`,()=>{const p=[[0,0],[r0*.75,0],[r0,.07],[r0,.15],[r0*.72,length*.32],[r1*.8,length*.72],[r1,length-.1],[r1*.8,length],[0,length]];const g=new T.LatheGeometry(p.map(v=>new T.Vector2(...v)),48);g.rotateZ(-Math.PI/2);return g;});}
 panel(){return this.get('screen-panel',()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(panelData.positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(panelData.normals,3));g.setAttribute('uv',new T.Float32BufferAttribute(panelData.uv,2));g.translate(0,-CELL.panel.thickness/2,0);g.computeBoundingSphere();return g;});}
 torus(r,t){return this.get(`tor/${r}/${t}`,()=>new T.TorusGeometry(r,t,12,48));}
 dispose(){this.items.forEach(g=>g.dispose());this.items.clear();}
}
export function seeded(seed=1325){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
function grain(kind){const c=document.createElement('canvas');const size=1024;c.width=c.height=size;const ctx=c.getContext('2d');const rng=seeded(kind==='steel'?91:301);const data=ctx.createImageData(size,size);const line=Array.from({length:size},()=>rng());for(let y=0;y<size;y++)for(let x=0;x<size;x++){const k=(y*size+x)*4;const v=kind==='steel'?135+line[y]*44+rng()*16+13*Math.sin(y*.71):100+rng()*38+18*Math.sin(x*.047)*Math.sin(y*.056)+9*Math.sin(x*.17+y*.13);data.data[k]=data.data[k+1]=data.data[k+2]=v;data.data[k+3]=255;}ctx.putImageData(data,0,0);const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(kind==='steel'?3:7,kind==='steel'?3:7);return tex;}
export class MaterialRegistry {
 constructor(){const steelGrain=grain('steel'),floorGrain=grain('concrete');const polymerGrain=grain('polymer');this.textures=[steelGrain,floorGrain,polymerGrain];const m=(color,metalness,roughness,extra={})=>new T.MeshPhysicalMaterial({color,metalness,roughness,...extra});this.items={steel:m(0xa4abb1,.94,.27,{bumpMap:steelGrain,bumpScale:.0005,anisotropy:.35}),chrome:m(0xd0d8df,1,.15),dark:m(0x242e35,.65,.46),paint:m(0x263943,.45,.37,{clearcoat:.22}),white:m(0xb6bfc2,.25,.38,{clearcoat:.18}),yellow:m(0xe7a51c,.28,.32,{clearcoat:.5}),red:m(0xbb1626,.02,.49,{bumpMap:polymerGrain,bumpScale:.00035}),rubber:m(0x12191c,0,.86),floor:m(0x65696a,.05,.51,{bumpMap:floorGrain,bumpScale:.015,roughnessMap:floorGrain}),wall:m(0x626d73,.23,.67),glass:m(0x96b4c2,0,.12,{transparent:true,opacity:.16,depthWrite:false}),black:m(0x090c10,.2,.65),glow:new T.MeshStandardMaterial({color:0xe3f0ff,emissive:0xc4deff,emissiveIntensity:2}),green:new T.MeshStandardMaterial({color:0x21df87,emissive:0x0b8c45,emissiveIntensity:1.5}),amber:new T.MeshStandardMaterial({color:0xffae26,emissive:0xff7200,emissiveIntensity:1.4})};}
 get(k){return this.items[k];} dispose(){Object.values(this.items).forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());}
}
export function mesh(parent,g,m,x=0,y=0,z=0){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
export function group(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}
export class Builder {
 constructor(g,m){this.g=g;this.m=m;this.tmp=new T.Object3D();}
 box(p,k,x,y,z,w,h,d,b=.025){return mesh(p,this.g.box(w,h,d,b),this.m.get(k),x,y,z);}
 cyl(p,k,x,y,z,r,h,axis='y',n=32){const o=mesh(p,this.g.cylinder(r,h,n),this.m.get(k),x,y,z);o.rotation.z=axis==='x'?Math.PI/2:0;o.rotation.x=axis==='z'?Math.PI/2:0;return o;}
 instances(p,geo,key,transforms){const o=new T.InstancedMesh(geo,this.m.get(key),transforms.length);transforms.forEach((v,i)=>{this.tmp.position.set(v[0],v[1],v[2]);this.tmp.rotation.set(v[3]??0,v[4]??0,v[5]??0);this.tmp.scale.set(1,1,1);this.tmp.updateMatrix();o.setMatrixAt(i,this.tmp.matrix);});o.instanceMatrix.needsUpdate=true;o.castShadow=o.receiveShadow=true;o.computeBoundingSphere();p.add(o);return o;}
 bolts(p,points,r=.047){return this.instances(p,this.g.cylinder(r,.04,6),'steel',points);}
}
export const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
//#endregion

 //#region Cached rigid-part batching (construction only)
export function batchRigidMeshes(root,registry){
 let removed=0,created=0;
 const parents=[];root.traverse(o=>{parents.push(o);});
 parents.forEach(parent=>{
  const groups=new Map();
  parent.children.forEach(o=>{
   if(!o.isMesh||o.isInstancedMesh||o.userData.dynamic||Array.isArray(o.material)||o.material.transparent||!o.geometry.getAttribute('uv'))return;
   const key=[o.material.uuid,o.castShadow,o.receiveShadow].join('/');const list=groups.get(key)??[];list.push(o);groups.set(key,list);
  });
  groups.forEach(list=>{
   if(list.length<2)return;
   list.forEach(o=>o.updateMatrix());
   const signature='rigid-batch/'+list.map(o=>o.geometry.uuid+':'+o.matrix.elements.join(',')).join('|');
   const merged=registry.get(signature,()=>{
    const parts=list.map(o=>{const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrix);return g;});
    const out=new T.BufferGeometry();
    ['position','normal','uv'].forEach(name=>{const attrs=parts.map(g=>g.getAttribute(name)),size=attrs[0].itemSize,total=attrs.reduce((n,a)=>n+a.array.length,0),data=new Float32Array(total);let offset=0;attrs.forEach(a=>{data.set(a.array,offset);offset+=a.array.length;});out.setAttribute(name,new T.BufferAttribute(data,size));});
    parts.forEach(g=>g.dispose());out.computeBoundingSphere();return out;
   });
   const first=list[0],batch=new T.Mesh(merged,first.material);batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;batch.name='Rigid material batch';
   parent.add(batch);list.forEach(o=>parent.remove(o));removed+=list.length;created++;
  });
 });return {removed,created,saved:removed-created};
}
//#endregion
