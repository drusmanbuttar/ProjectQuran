"""Capture the released reader through the native Android accessibility hierarchy."""
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

def adb(*args):
    return subprocess.check_output(['adb',*args])

def tree():
    result=subprocess.run(['adb','exec-out','uiautomator','dump','/dev/tty'],capture_output=True,timeout=35)
    data=result.stdout
    start,end=data.find(b'<?xml'),data.rfind(b'</hierarchy>')
    if start < 0 or end < start:
        return ET.Element('hierarchy')
    return ET.fromstring(data[start:end+len(b'</hierarchy>')])

def find_control(text):
    for _ in range(25):
        for node in tree().iter('node'):
            labels=[node.get(key,'').strip() for key in ('text','content-desc')]
            if text in labels:
                return node
        time.sleep(1)
    raise ValueError('Control not found: '+text)

def tap(node):
    x1,y1,x2,y2=map(int,re.findall(r'-?\d+',node.get('bounds')))
    adb('shell','input','tap',str((x1+x2)//2),str((y1+y2)//2))

def capture(name):
    time.sleep(1)
    Path('store-media',name+'.png').write_bytes(adb('exec-out','screencap','-p'))

Path('store-media').mkdir(exist_ok=True)
app='com.drusmanbuttar.projectquran.preview'
adb('shell','svc','wifi','disable')
adb('shell','svc','data','disable')
adb('shell','am','force-stop',app)
for ref,link in [('2:38','pocketquran://ayah/2/38'),('114:6','https://usmanbuttar.com/apps/pockett-quran/surah/114/#ayah-6')]:
    # Explicit package tests native intent consumption, independent of domain approval.
    print(adb('shell','am','start','-W','-a','android.intent.action.VIEW','-d',link,'-p',app).decode(),flush=True)
    marker='android-ayah-'+ref.replace(':','-')
    stable=0
    for attempt in range(18):
        rows=tree()
        labels=[n.get(k,'') for n in rows.iter('node') for k in ('text','content-desc')]
        # A cold emulator may report a launcher ANR over a healthy WebView.
        # Only use the system Wait control for the launcher. Fail any reader ANR.
        anr=[label for label in labels if "isn't responding" in label or "isn’t responding" in label]
        if anr:
            if not all(label.startswith('Pixel Launcher ') for label in anr):
                capture(marker+'-anr')
                raise RuntimeError('Application not responding')
            wait=next((n for n in rows.iter('node') if n.get('text')=='Wait' and n.get('package')=='android'),None)
            if wait is not None:
                print('Waiting for Pixel Launcher on the test emulator',flush=True)
                tap(wait)
            stable=0
            time.sleep(2)
            continue
        # Require the requested verse to remain visible across fresh UI snapshots.
        found=any(re.search(r'(?<!\d)'+ref+r'(?!\d)',s) for s in labels)
        stable=stable+1 if found else 0
        if stable>=3:
            print('Verified visible offline reference',ref,flush=True)
            capture(marker)
            break
        time.sleep(1)
    else:
        capture(marker+'-failure')
        raise RuntimeError('No visible matching reference for '+ref)
