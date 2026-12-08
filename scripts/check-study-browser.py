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
    scan('reader')
    p.locator('#reader-settings summary').click()
    p.select_option('#reading-script','indopak')
    p.select_option('[data-edition=en]','english-rwwad')
    p.select_option('[data-edition=ur]','urdu-luqman')
    p.check('#compare-translations')
    p.select_option('#layout','columns')
    p.locator('#translation-size').press('ArrowRight')
    p.locator('[data-size="2"]').click()
    scan('settings')
    p.locator('#reader-settings summary').click()
    v=p.locator('[data-ref="1:2"]')
    assert v.locator('.translation small').all_text_contents()==['English · Rowwad','English · Pickthall','Urdu · Muhammad Luqman Salafi','Urdu · Junagarhi']
    assert 'Indo-Pak' in v.locator('.arabic').evaluate('e=>getComputedStyle(e).fontFamily')
    assert v.locator('.arabic').evaluate('e=>getComputedStyle(e).fontSize')=='36px'
    assert v.locator('.translation p').first.evaluate('e=>getComputedStyle(e).fontSize')=='18px'
    for width in [320,390,768,1280]:
        p.set_viewport_size({'width':width,'height':900})
        cols=v.locator('.verse-translations').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")
        assert (cols>1)==(width>=768),(width,cols)
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    v.locator('[data-complete]').click()
    p.reload()
    p.wait_for_selector('.verse')
    assert v.locator('[data-complete]').get_attribute('aria-pressed')=='true'
    scan('comparison')
    p.set_viewport_size({'width':390,'height':844})
    v.locator('.ayah-study summary').click()
    p.wait_for_selector('.word-card')
    v.locator('.word-card summary').first.click()
    scan('word-study')
    v.locator('.word-card a').first.click()
    p.wait_for_selector('.lex-examples')
    p.locator('#root-query').fill('ع ل م')
    p.wait_for_selector('.root-article h2:text-is("علم")')
    assert p.locator('#root-results a[href^="#topics"]').count()>0
    assert p.locator('#root-results a[href^="#prophets"]').count()>0
    scan('dictionary')
    p.locator('#root-query').fill('فأي')
    p.wait_for_selector('.root-article h2:text-is("فأي")')
    assert p.locator('.lex-examples li').count()>0
    p.goto(base+'#tafsir?ayah=1:2')
    p.wait_for_selector('.tafsir-text')
    assert p.locator('.source-block h2').count()==2
    scan('tafsir')
    b.close()
assert not issues,issues
print('PASS: offline restart, both scripts, 4 translations, responsive layouts, reading progress, word study, dictionary and Tafsir.')
