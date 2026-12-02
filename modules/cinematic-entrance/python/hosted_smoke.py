"""Release gate: exercise the actual local-vendor WebGL page over HTTP.
Software WebGL in CI is a functional check, not a physical GPU benchmark.
"""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import functools
import json
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
EVIDENCE = ROOT / 'smoke-evidence'
EVIDENCE.mkdir(exist_ok=True)
assert (DIST / 'vendor/three.module.js').is_file(), 'Three.js vendor file missing'
assert (DIST / 'vendor/three.core.js').is_file(), 'Three.js core missing'
assert 'cdn.jsdelivr.net' not in (DIST / 'index.html').read_text(), 'CDN dependency found'
server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(SimpleHTTPRequestHandler, directory=str(DIST)))
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
url = f'http://127.0.0.1:{server.server_port}/'
results = []
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'])
        for name, width, height in [('desktop', 1280, 720), ('portrait', 390, 844), ('landscape', 844, 390)]:
            page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=1, has_touch=name=='portrait')
            errors = []
            external = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            def local_only(route):
                if route.request.url.startswith(url):
                    route.continue_()
                else:
                    external.append(route.request.url)
                    route.abort()
            page.route('**/*', local_only)
            try:
                page.goto(url, wait_until='domcontentloaded', timeout=120000)
                page.wait_for_function("window.STRATA && document.querySelector('#loading').hidden && document.querySelector('#viewport canvas')", timeout=120000)
                page.wait_for_function("STRATA.getMotionEvidence().appliedTick >= 6660 && STRATA.getMotionEvidence().renderCalls > 0", timeout=120000)
                first = page.evaluate("STRATA.getMotionEvidence()")
                warm = page.evaluate("STRATA.getProductEvidence()")
                factory = page.evaluate("STRATA.getFactoryEvidence()")
                assert len(factory['cells']) == 3 and len({c['stage'] for c in factory['cells']}) >= 2, factory
                assert len({p['globalId'] for c in factory['cells'] for p in c['products'] if p['visible']}) >= 9, factory
                assert factory['batchSavings'] > 0, factory
                assert len([p for p in warm if p['visible']]) >= 3, warm
                assert any(p['owner']=='inspection' for p in warm), warm
                page.wait_for_function("(a) => { const b=STRATA.getMotionEvidence(); return b.appliedTick > a.appliedTick && Math.hypot(...b.tool.map((v,i)=>v-a.tool[i])) > 0.035 && Math.abs(b.fanAngle-a.fanAngle)>0.03; }", arg=first, timeout=120000)
                moved = page.evaluate("STRATA.getMotionEvidence()")
                dp = moved['appliedTick'] - first['appliedTick']
                dc = moved['cameraTick'] - first['cameraTick']
                du = moved['utilityTick'] - first['utilityTick']
                assert dp > 0 and abs(dc/dp - .45/1.3) < 1e-6, (first,moved)
                assert abs(du/dp - 1/1.3) < 1e-6, (first,moved)
                page.evaluate("STRATA.dispatch({type:'pause'}); STRATA.dispatch({type:'seek',tick:2*60})")
                page.wait_for_function("STRATA.getMotionEvidence().appliedTick === 120", timeout=30000)
                approach = page.evaluate("STRATA.getMotionEvidence()")
                page.evaluate("STRATA.dispatch({type:'pause'}); STRATA.dispatch({type:'seek',tick:8*60})")
                page.wait_for_function("STRATA.getSnapshot().owner === 'robot' && /^\\d+ draws/.test(document.querySelector('#diagnostics').textContent)", timeout=15000)
                page.wait_for_function("STRATA.getMotionEvidence().appliedTick === 480", timeout=30000)
                transfer = page.evaluate("STRATA.getMotionEvidence()")
                assert sum((a-b)**2 for a,b in zip(approach['tool'],transfer['tool'])) > .1, (approach,transfer)
                assert approach['cameraTick'] == transfer['cameraTick'] and approach['camera'] == transfer['camera'], (approach,transfer)
                assert approach['utilityTick'] == transfer['utilityTick'], (approach,transfer)
                page.screenshot(path=str(EVIDENCE / f'{name}.png'), timeout=120000)
                page.evaluate("STRATA.dispatch({type:'seek',tick:12.5*60})")
                page.wait_for_function("STRATA.getMotionEvidence().appliedTick === 750", timeout=30000)
                overlap = page.evaluate("() => ({state:STRATA.getSnapshot(),products:STRATA.getProductEvidence()})")
                assert overlap['state']['pressStage']=='inject' and overlap['state']['owner']=='robot', overlap
                assert any(p['id']==1 and p['owner']=='forming' and not p['visible'] for p in overlap['products']), overlap
                page.evaluate("STRATA.dispatch({type:'seek',tick:18*60})")
                page.wait_for_function("STRATA.getMotionEvidence().appliedTick === 1080", timeout=30000)
                ready = page.evaluate("STRATA.getProductEvidence()")
                assert any(p['id']==1 and p['owner']=='mold' and p['visible'] for p in ready), ready
                assert any(p['id']==0 and p['owner']=='conveyor' and p['visible'] for p in ready), ready
                page.evaluate("STRATA.dispatch({type:'seek',tick:(22*10+1)*60})")
                page.wait_for_function("STRATA.getMotionEvidence().appliedTick === (22*10+1)*60", timeout=30000)
                later = page.evaluate("STRATA.getProductEvidence()")
                assert any(p['id']==10 and p['visible'] for p in later), later
                assert len([p for p in later if p['visible']]) >= 3, later
                page.evaluate("STRATA.dispatch({type:'seek',tick:8*60})")
                page.wait_for_function("STRATA.getMotionEvidence().appliedTick === 480", timeout=30000)
                snapshot = page.evaluate("""() => ({state: STRATA.getSnapshot().state, tick: STRATA.getSnapshot().tick, owner: STRATA.getSnapshot().owner, width: document.querySelector('canvas').width, height: document.querySelector('canvas').height, overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight, diagnostics: document.querySelector('#diagnostics').textContent})""")
                assert snapshot['state'] == 'paused' and snapshot['tick'] == 480, snapshot
                assert snapshot['width'] > 0 and snapshot['height'] > 0 and not snapshot['overflow'], snapshot
                assert snapshot['diagnostics'] and int(snapshot['diagnostics'].split()[0]) > 0, snapshot
                page.evaluate("STRATA.dispatch({type:'play'})")
                bounds = page.locator('#viewport canvas').bounding_box()
                x, y = bounds['width']*.55, bounds['height']*.45
                page.mouse.move(x,y); page.mouse.down(); page.mouse.move(x+35,y+15,steps=4); page.mouse.up()
                page.wait_for_function("STRATA.getCameraEvidence().mode === 'orbit'", timeout=30000)
                orbit = page.evaluate("STRATA.getCameraEvidence()")
                page.wait_for_function("(tick) => STRATA.getSnapshot().tick > tick+5", arg=snapshot['tick'], timeout=30000)
                manual = page.evaluate("STRATA.getCameraEvidence()")
                assert orbit['pose']==manual['pose'], (orbit,manual)
                page.mouse.wheel(0,-120)
                page.wait_for_function("(p) => STRATA.getCameraEvidence().pose.x !== p.x", arg=orbit['pose'], timeout=30000)
                page.locator('#camera-mode').click()
                page.wait_for_function("STRATA.getCameraEvidence().mode === 'cinematic'", timeout=30000)
                if name == 'portrait':
                    session = page.context.new_cdp_session(page)
                    def touch(kind, points):
                        session.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': px, 'y': py, 'id': index} for index, (px, py) in enumerate(points)]})
                    before_touch = page.evaluate("STRATA.getCameraEvidence()")
                    touch('touchStart', [(x,y)])
                    touch('touchMove', [(x+25,y+12)])
                    touch('touchEnd', [])
                    page.wait_for_function("STRATA.getCameraEvidence().mode === 'orbit'", timeout=30000)
                    touch_orbit = page.evaluate("STRATA.getCameraEvidence()")
                    assert touch_orbit['pose'] != before_touch['pose'], (before_touch,touch_orbit)
                    def radius(p):
                        return sum((p[k]-p['t'+k])**2 for k in 'xyz')**.5
                    touch('touchStart', [(x-20,y),(x+20,y)])
                    touch('touchMove', [(x-50,y),(x+50,y)])
                    touch('touchEnd', [])
                    page.wait_for_function("(p) => {const q=STRATA.getCameraEvidence().pose;return Math.hypot(q.x-q.tx,q.y-q.ty,q.z-q.tz)<p-.1;}", arg=radius(touch_orbit['pose']), timeout=30000)
                    page.locator('#camera-mode').click()
                    page.wait_for_function("STRATA.getCameraEvidence().mode === 'cinematic'", timeout=30000)
                    session.detach()
                # Hold a mid-transition sample, then reverse without resetting manufacturing.
                page.evaluate("STRATA.dispatch({type:'seek',tick:(22*8+1)*60})")
                page.wait_for_function("STRATA.getSnapshot().tick >= (22*8+1)*60", timeout=30000)
                before_entry = page.evaluate("STRATA.getSnapshot().tick")
                page.locator('#enter').click()
                page.evaluate("STRATA.setEntranceProgress(.58)")
                page.wait_for_function("STRATA.getEntranceEvidence().progress === .58 && STRATA.getEntranceEvidence().fragmentVisible", timeout=30000)
                mid = page.evaluate("STRATA.getEntranceEvidence()")
                assert mid['stencilBits'] >= 1 and mid['stencil'] and mid['triangles']==1464 and mid['portalVisible'], mid
                page.screenshot(path=str(EVIDENCE / f'{name}-portal-mid.png'), timeout=120000)
                page.wait_for_function("(tick)=>STRATA.getSnapshot().tick>tick+5", arg=before_entry, timeout=30000)
                page.locator('#cancel-entry').click()
                page.wait_for_function("STRATA.getSnapshot().state === 'playing' && STRATA.getEntranceEvidence().progress === 0", timeout=30000)
                assert page.evaluate("STRATA.getSnapshot().tick") > before_entry
                page.locator('#enter').click()
                page.wait_for_function("STRATA.getSnapshot().state === 'entered' && STRATA.getEntranceEvidence().destinationVisible", timeout=30000)
                end_entry = page.evaluate("STRATA.getEntranceEvidence()")
                assert end_entry['progress']==1 and not end_entry['fragmentVisible'] and end_entry['cardCount']==3, end_entry
                page.screenshot(path=str(EVIDENCE / f'{name}-portal-destination.png'), timeout=120000)
                page.locator('#back').click()
                page.wait_for_function("STRATA.getSnapshot().state === 'playing' && STRATA.getEntranceEvidence().progress === 0", timeout=30000)
                assert not errors and not external, (errors, external)
                results.append({'profile': name, 'status': 'passed', 'overlap': overlap, 'readyProducts': ready, 'entranceMid': mid, 'entranceDestination': end_entry, 'factory': factory, 'orbit': orbit, 'warmProducts': warm, 'laterProducts': later, 'motionStart': first, 'motionAfter': moved, 'approach': approach, 'transfer': transfer, **snapshot})
            except Exception as exc:
                results.append({'profile': name, 'status': 'failed', 'error': str(exc), 'pageErrors': errors, 'externalRequests': external})
                raise
            finally:
                page.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()
    (EVIDENCE / 'results.json').write_text(json.dumps(results, indent=2))
    print(json.dumps(results, indent=2))
