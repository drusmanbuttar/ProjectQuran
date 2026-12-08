"""Run with Python Playwright, Chromium and AXE_PATH pointing to axe-core 4.10.3."""
import os,threading,functools
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
base='http://127.0.0.1:%d/'%server.server_port
output=Path(os.getenv('PREVIEW_DIR','/tmp/pocket-quran-review'))
output.mkdir(parents=True,exist_ok=True)
issues=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH'),headless=True)
    c=b.new_context(viewport={'width':390,'height':844})
    p=c.new_page()
    p.set_default_timeout(12000)
    p.on('pageerror',lambda e:issues.append(str(e)))
    def scan(name):
        p.evaluate("document.fonts.ready")
        p.add_script_tag(path=os.environ['AXE_PATH'])
        result=p.evaluate("""async ()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target,v.nodes[0].failureSummary])""")
        print(name,result,flush=True)
        issues.extend(result)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),name
        p.screenshot(path=str(output/(name+'.png')))
    p.goto(base+'#reader?surah=1&ayah=1:2')
    p.wait_for_selector('.verse')
    p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    p.wait_for_function('!!navigator.serviceWorker.controller')
    c.set_offline(True)
    p.reload()
    p.wait_for_selector('.verse')
    p.goto(base+'#study')
    p.locator('a[href="#graph"]').first.click()
    p.wait_for_selector('.kgitem')
    p.reload()
    p.wait_for_selector('.kgitem')
    assert p.locator('.kgitem span').all_text_contents()==['4:135','4:58','2:282','83:1-3','42:38','99:7-8']
    assert p.locator('#kg-select option').count()==82
    for w in (320,390,1024):
        p.set_viewport_size({'width':w,'height':950})
        scan('ethics-'+str(w))
    p.locator('[data-zoom="1"]').click()
    assert p.locator('.kgscroll').evaluate('e=>e.scrollWidth>e.clientWidth')
    p.locator('[data-zoom="0"]').click()
    p.locator('.k0').click()
    p.wait_for_function("document.querySelector('.kgcenter')?.textContent==='Justice'")
    p.wait_for_selector('#graph-roots a',state='attached')
    assert p.locator('.kgitem[href*="t-society"]').count()
    p.locator('.kg details').last.locator('summary').click()
    scan('justice')
    p.locator('#graph-roots a').first.click()
    p.wait_for_selector('.root-article')
    for lang in ['ar','ur']:
        p.goto(base+'#graph?node=t-society&lang='+lang)
        p.wait_for_selector('.kg[lang='+lang+']')
        p.set_viewport_size({'width':390,'height':950})
        scan('society-'+lang)
    p.select_option('#kg-select',label='آدم',index=None)
    p.wait_for_function("location.hash.includes('node=p-adam')")
    p.locator('.kg details a[href^="#tafsir"]').first.click()
    p.wait_for_selector('.tafsir-text')
    assert not issues,issues
    print('PASS offline graph')
