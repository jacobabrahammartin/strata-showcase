"""Build a single page with original application source inlined; vendor Three.js when installed."""
from pathlib import Path
import os, re, shutil
ROOT=Path(__file__).resolve().parents[1]; OUT=ROOT/'dist';OUT.mkdir(exist_ok=True)
paths=[ROOT/'build/cell.generated.js',ROOT/'build/kinematics.js',ROOT/'build/simulation.js',ROOT/'build/production.js',ROOT/'build/camera.js',ROOT/'build/entrance-transition.js',ROOT/'src/panel-data.js',ROOT/'src/geometry.js',ROOT/'src/factory.js',ROOT/'src/portal.js',ROOT/'src/runtime.js']
def strip(source):
    source=re.sub(r'import\s+(?:\* as \w+|\{[^}]*\})\s+from\s+[\'\"][^\'\"]+[\'\"];?','',source)
    return re.sub(r'\bexport\s+(?=(?:const|class|function|let|var)\b)','',source)
code='\n'.join(strip(p.read_text()) for p in paths)
# Dynamic import exposes a useful dependency failure state even when a CDN is unreachable.
base=(ROOT/'src/index.template.html').read_text()
def html(url):return base.replace('<!-- MODULE -->',f'<script type="module">\ntry {{\nconst T=await import({url!r});\n{code}\n}} catch(error) {{document.getElementById("loading-message").textContent="Live 3D could not start. "+String(error)+". Use a WebGL 2 browser and allow the pinned Three.js dependency.";console.error(error);}}\n</script>')
local=ROOT/'node_modules/three/build';
if (local/'three.module.js').exists() and (local/'three.core.js').exists():
    vendor=OUT/'vendor';vendor.mkdir(exist_ok=True)
    for filename in ('three.module.js','three.core.js'):shutil.copy2(local/filename,vendor/filename)
    shutil.copy2(ROOT/'node_modules/three/LICENSE',vendor/'LICENSE');(OUT/'index.html').write_text(html('./vendor/three.module.js'));print('Local Three.js bundled.')
else:
    if os.environ.get('STRATA_REQUIRE_LOCAL_THREE') == '1':
        (OUT/'index.html').unlink(missing_ok=True)
        raise SystemExit('Release blocked: genuine local Three.js modules are required.')
    (OUT/'index.html').write_text(html('https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js'))
    print('CDN-dependent build: install pinned Three.js then rerun build for offline local hosting.')
