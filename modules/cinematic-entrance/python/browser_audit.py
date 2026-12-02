from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import functools,threading,json
ROOT=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=str(ROOT/'dist')));threading.Thread(target=server.serve_forever,daemon=True).start()
results=[]
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox','--enable-unsafe-swiftshader'])
  for name,w,h in [('desktop',1280,720),('portrait',390,844),('landscape',844,390)]:
   page=browser.new_page(viewport={'width':w,'height':h});errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.route('https://cdn.jsdelivr.net/**',lambda r:r.abort());page.set_content((ROOT/'dist/index.html').read_text(),wait_until='domcontentloaded');page.wait_for_function("document.querySelector('#loading-message').textContent.includes('could not start')",timeout=6000)
   results.append({'profile':name,'dependencyFailureHandled':True,'pageErrors':errs,'rendered3D':False,'overflow':page.evaluate('document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight'),'message':page.locator('#loading-message').inner_text()});page.close()
  browser.close()
except Exception as exc:results.append({'blocked':str(exc)})
finally:server.shutdown()
(ROOT/'docs/browser-audit.json').write_text(json.dumps(results,indent=2));print(json.dumps(results,indent=2))
