"""Deterministic procedural screening panel and topology audit. Python standard library only."""
from __future__ import annotations
import json, math, hashlib
from collections import Counter
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
SPEC=json.loads((ROOT/'specifications/cell.json').read_text())

def axis(n:int, span:float, rib:float, inset:float)->list[float]:
    pitch=(span-rib)/n
    return [-span/2]+[v for i in range(n) for v in (-span/2+rib+i*pitch+inset,-span/2+(i+1)*pitch-inset)]+[span/2]

def panel_mesh(p:dict)->dict:
    w,l,h=p['width'],p['length'],p['thickness']; nx,nz=p['columns'],p['rows']; r=p['rib']; d=p['draft']; b=p['bevel']
    # Four rings: top lip, bevel end, tapered wall bottom, bottom lip.
    layers=[(h, -b),(h-b,0.0),(b,d),(0,d-b)]
    pos=[]; faces=[]; lookup={}
    def vert(x,y,z):
        k=tuple(round(v,9) for v in (x,y,z)); idx=lookup.get(k)
        if idx is None: idx=len(pos)//3;lookup[k]=idx;pos.extend(k)
        return idx
    def quad(a,b,c,d): faces.extend((a,b,c,a,c,d))
    axes=[(axis(nx,w,r,ins),axis(nz,l,r,ins),y) for y,ins in layers]
    def node(k,i,j):
        xs,zs,y=axes[k]; return vert(xs[i],y,zs[j])
    X=2*nx+1; Z=2*nz+1
    for i in range(X):
        for j in range(Z):
            if i%2==1 and j%2==1: continue
            # x cross z points down, so reverse for upper surface.
            quad(node(0,i,j),node(0,i,j+1),node(0,i+1,j+1),node(0,i+1,j))
            quad(node(3,i,j),node(3,i+1,j),node(3,i+1,j+1),node(3,i,j+1))
    # boundary of each hole, clockwise viewed from above in x-z plane
    for i in range(1,X,2):
        for j in range(1,Z,2):
            loop=[(i,j),(i,j+1),(i+1,j+1),(i+1,j)]
            for k in range(3):
                for a,c in zip(loop,loop[1:]+loop[:1]):
                    quad(node(k,*c),node(k,*a),node(k+1,*a),node(k+1,*c))
    # outer boundary, same top face orientation, connect bottom directly
    boundary=[(i,0) for i in range(X+1)]+[(X,j) for j in range(1,Z+1)]+[(i,Z) for i in range(X-1,-1,-1)]+[(0,j) for j in range(Z-1,0,-1)]
    for a,c in zip(boundary,boundary[1:]+boundary[:1]):
        quad(node(0,*a),node(0,*c),node(3,*c),node(3,*a))
    # Independently orient every connected face using shared edge adjacency.
    tris=[faces[i:i+3] for i in range(0,len(faces),3)]; edge={}
    for i,t in enumerate(tris):
        for a,c in zip(t,t[1:]+t[:1]): edge.setdefault(tuple(sorted((a,c))),[]).append((i,a,c))
    assert all(len(v)==2 for v in edge.values()),'nonmanifold edge'
    adj=[[] for _ in tris]
    for pairs in edge.values():
        (i,a,b),(j,c,d)=pairs; same=a==c and b==d; adj[i].append((j,same));adj[j].append((i,same))
    flips={0:False}; stack=[0]
    while stack:
        i=stack.pop()
        for j,same in adj[i]:
            f=flips[i]^same
            if j not in flips:flips[j]=f;stack.append(j)
            else: assert flips[j]==f
    assert len(flips)==len(tris)
    tris=[t[::-1] if flips[i] else t for i,t in enumerate(tris)]
    def vec(i):return pos[3*i:3*i+3]
    def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
    volume=sum(sum(a*b for a,b in zip(vec(t[0]),cross(vec(t[1]),vec(t[2])))) for t in tris)/6
    if volume<0:tris=[t[::-1] for t in tris];volume=-volume
    assert volume>0
    # Face-corner normals: hard edges kept, planar faces exact; bevel bands retained.
    out=[];norm=[];uv=[]
    for t in tris:
        a,b,c=map(vec,t); u=[b[i]-a[i] for i in range(3)];v=[c[i]-a[i] for i in range(3)];n=cross(u,v);m=math.sqrt(sum(x*x for x in n));assert m>1e-12
        n=[x/m for x in n]; axis_id=max(range(3),key=lambda i:abs(n[i])); dims=[i for i in range(3) if i!=axis_id]
        for pt in (a,b,c):out.extend(pt);norm.extend(n);uv.extend(pt[i]*2 for i in dims)
    return {'positions':out,'normals':norm,'uv':uv,'topology':{'vertices':len(pos)//3,'triangles':len(tris),'edges':len(edge),'volumeM3':volume,'boundaryEdges':0,'apertures':nx*nz,'euler':len(pos)//3-len(edge)+len(tris)}}

def compile_spec():
    p=SPEC['panel']; assert SPEC['units']=='meters' and SPEC['coordinateSystem']=='right-handed-y-up'
    assert p['rib']>2*p['bevel'] and p['draft']>=0 and p['thickness']>2*p['bevel']
    c=SPEC['conveyor']; o=c['outfeed']; rate=SPEC['timing']['productionRate']
    press=SPEC['timing']['pressSeconds']; robot=SPEC['timing']['phaseSeconds']
    assert robot['gripEnd']<press['clampStart']<press['clampEnd']<press['injectionEnd']<press['cureEnd']<press['openEnd']<press['ejectEnd']<robot['returnEnd']<SPEC['cycleSeconds']
    assert c['preRollCycles']>=3 and o['endX']>c['end'][0] and o['speedMps']>0 and o['transferSeconds']>0
    assert (c['poolCapacity']-1)*SPEC['cycleSeconds']/rate > SPEC['timing']['phaseSeconds']['releaseEnd']/rate+(c['end'][0]-c['start'][0])/c['speedMps']+(o['endX']-c['end'][0])/o['speedMps']+o['transferSeconds']
    assert (SPEC['conveyor']['end'][0]-SPEC['conveyor']['start'][0])/SPEC['conveyor']['speedMps'] < (SPEC['cycleSeconds']-2)/rate
    cells=SPEC['factory']['cells']; assert len(cells)==3 and len({x['id'] for x in cells})==len(cells)
    assert sorted(x['phaseFraction'] for x in cells)==[i/len(cells) for i in range(len(cells))]
    assert all(abs(a['z']-b['z'])>=SPEC['factory']['minimumLaneSpacing'] for i,a in enumerate(cells) for b in cells[i+1:])
    assert SPEC['factory']['physicalReferenceCycleSeconds']>=60
    src='// Generated by compile_assets.py; edit specifications/cell.json.\nexport const CELL = '+json.dumps(SPEC,indent=2)+' as const;\n'
    (ROOT/'src/cell.generated.ts').write_text(src)

def main():
    compile_spec()
    data=panel_mesh(SPEC['panel']); assert data['topology']['euler']==2-2*data['topology']['apertures']
    blob=json.dumps(data,separators=(',',':')); (ROOT/'src/panel-data.js').write_text('export const panelData = '+blob+';\n')
    (ROOT/'docs/geometry-audit.json').write_text(json.dumps({**data['topology'],'sha256':hashlib.sha256(blob.encode()).hexdigest()},indent=2)); print(data['topology'])
if __name__=='__main__':main()
