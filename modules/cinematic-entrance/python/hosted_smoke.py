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
            page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=1)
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
                page.wait_for_function("STRATA.getSnapshot().tick > 0", timeout=120000)
                page.evaluate("STRATA.dispatch({type:'pause'}); STRATA.dispatch({type:'seek',tick:30*60})")
                page.wait_for_function("STRATA.getSnapshot().owner === 'robot' && /^\\d+ draws/.test(document.querySelector('#diagnostics').textContent)", timeout=15000)
                page.screenshot(path=str(EVIDENCE / f'{name}.png'), timeout=120000)
                snapshot = page.evaluate("""() => ({state: STRATA.getSnapshot().state, tick: STRATA.getSnapshot().tick, owner: STRATA.getSnapshot().owner, width: document.querySelector('canvas').width, height: document.querySelector('canvas').height, overflow: document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight, diagnostics: document.querySelector('#diagnostics').textContent})""")
                assert snapshot['state'] == 'paused' and snapshot['tick'] == 1800, snapshot
                assert snapshot['width'] > 0 and snapshot['height'] > 0 and not snapshot['overflow'], snapshot
                assert snapshot['diagnostics'] and int(snapshot['diagnostics'].split()[0]) > 0, snapshot
                assert not errors and not external, (errors, external)
                results.append({'profile': name, 'status': 'passed', **snapshot})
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
