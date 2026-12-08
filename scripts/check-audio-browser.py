"""Stream actual recitations into an isolated Chromium session. No recording is saved."""
import os,threading,functools,subprocess
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
base='http://127.0.0.1:%d/'%server.server_port
prefix='https://cdn.islamic.network/quran/audio/64/ar.abdurrahmaansudais/'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROME_PATH'),headless=True)
    p=b.new_page()
    # Use curl as a transport for this runner. Do not alter the audio or simulate media events.
    def stream(route):
        url=route.request.url
        if not url.startswith(prefix) or url[len(prefix):] not in ('1.mp3','2.mp3','3.mp3','45.mp3','6236.mp3'):
            return route.abort()
        audio=subprocess.check_output(['curl','--max-time','30','-fsS',url])
        assert len(audio)>1024
        route.fulfill(status=200,content_type='audio/mpeg',body=audio)
    p.route('https://cdn.islamic.network/**',stream)
    p.set_default_timeout(60000)
    for ref in ['1:1','2:38','114:6']:
        p.goto(base+'#reader?surah='+ref.split(':')[0]+'&ayah='+ref)
        p.locator('[data-listen="'+ref+'"]').click()
        p.wait_for_function("document.querySelector('audio')?.currentTime > 0.05")
        print('Playing',ref,flush=True)
        if ref=='1:1':
            p.evaluate("window.firstAudio=document.querySelector('audio')")
            p.wait_for_function("""firstAudio.src.endsWith('/2.mp3') && firstAudio.currentTime>0.05 && !firstAudio.paused""")
            assert p.evaluate("document.querySelectorAll('audio').length===1 && firstAudio===document.querySelector('audio')")
            print('PASS: real end event advanced to 1:2 on the same player',flush=True)
            ref='1:2'
        p.locator('[data-listen="'+ref+'"]').click()
        assert p.locator('audio').count()==0
    b.close()
