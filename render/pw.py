import io, re, sys, random, hashlib
import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
import os
HERE=os.path.dirname(os.path.abspath(__file__))
V=HERE+'/vendor/node_modules/'
def tile(z,x,y):
    rng=np.random.default_rng(int(hashlib.md5(f'{z}/{x}/{y}'.encode()).hexdigest()[:8],16))
    base=np.zeros((256,256,3),float)
    c=rng.choice([[70,100,50],[110,120,60],[140,120,80],[60,90,60]])
    n=rng.normal(0,14,(32,32,1)); n=np.kron(n,np.ones((8,8,1)))
    base[:]=c; base+=n+rng.normal(0,5,(256,256,1))
    im=Image.fromarray(np.clip(base,0,255).astype('uint8'))
    d=ImageDraw.Draw(im); d.rectangle([0,0,255,255],outline=(255,255,255,40)); d.text((6,6),f'{z}/{x}/{y}',fill=(255,255,255))
    b=io.BytesIO(); im.save(b,'PNG'); return b.getvalue()
def route(r):
    u=r.request.url
    def ok(body,ct): r.fulfill(status=200,body=body,content_type=ct,headers={'access-control-allow-origin':'*'})
    if u.startswith('https://local.test/'):
        return ok(open(HTML,'rb').read(),'text/html')
    if 'three.min.js' in u: return ok(open(V+'three/build/three.min.js','rb').read(),'application/javascript')
    if 'leaflet-rotate' in u: return ok(open(V+'leaflet-rotate/dist/leaflet-rotate-src.js','rb').read(),'application/javascript')
    if 'leaflet.min.js' in u: return ok(open(V+'leaflet/dist/leaflet.js','rb').read(),'application/javascript')
    if 'leaflet.min.css' in u: return ok(open(V+'leaflet/dist/leaflet.css','rb').read(),'text/css')
    m=re.search(r'/tile/(\d+)/(\d+)/(\d+)',u) or re.search(r'org/(\d+)/(\d+)/(\d+)\.png',u)
    if m:
        a,b,c=map(int,m.groups())
        if 'arcgis' in u: z,y,x=a,b,c
        else: z,x,y=a,b,c
        if 'Reference' in u: return ok(open(HERE+'/blank.png','rb').read(),'image/png')
        return ok(tile(z,x,y),'image/png')
    r.abort()
Image.new('RGBA',(256,256),(0,0,0,0)).save(HERE+'/blank.png')
HTML=HERE+'/../build/out.html'
def open_page(p,w=1400,h=850,html=None,dsf=1):
    global HTML
    if html: HTML=html
    br=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--disable-gpu-compositing'])
    pg=br.new_page(viewport={'width':w,'height':h},device_scale_factor=dsf)
    errs=[]; pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)[:300])); pg.on('console',lambda m:errs.append('CON '+m.type+' '+m.text[:200]) if m.type in('error','warning') else None)
    pg.route('**/*',route); pg.goto('https://local.test/'); pg.wait_for_timeout(1500)
    return br,pg,errs

def settle(pg,ms=6000):
    """wait until the orbit camera stops moving"""
    last=None; waited=0
    while waited<ms:
        o=pg.evaluate("JSON.stringify(SDV.V3.orb)")
        if o==last: return waited
        last=o; pg.wait_for_timeout(400); waited+=400
    return waited
