"""Small synthetic reading test. Only opens public pages with an ephemeral profile."""
import json, subprocess, time, urllib.request, os
from pathlib import Path

def run():
    proc=subprocess.Popen(['chromedriver','--port=9515'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    def invoke(endpoint,body=None):
        req=urllib.request.Request('http://127.0.0.1:9515/'+endpoint,
            data=json.dumps(body).encode() if body is not None else None,headers={'Content-Type':'application/json'})
        return json.load(urllib.request.urlopen(req,timeout=35))['value']
    try:
        for _ in range(30):
            try:
                if invoke('status')['ready']:break
            except OSError:time.sleep(.2)
        session=invoke('session',{'capabilities':{'alwaysMatch':{'browserName':'chrome',
            'goog:chromeOptions':{'args':['--headless=new','--disable-dev-shm-usage','--no-first-run']}}}})['sessionId']
        prefix='session/'+session+'/'
        pages=json.loads(Path(__file__).with_name('pages.json').read_text())
        samples=[]
        for width in (390,1280):
            invoke(prefix+'goog/cdp/execute',{'cmd':'Emulation.setDeviceMetricsOverride','params':
                {'width':width,'height':844,'deviceScaleFactor':1,'mobile':width==390}})
            for k in ['cb57','cb69','dg25','sc01']:
                url=pages[k]['url']
                invoke(prefix+'url',{'url':url})
                result=invoke(prefix+'execute/async',{'args':[],'script':"""
                    const done=arguments[0], n=performance.getEntriesByType('navigation')[0];
                    const link=[...document.links].find(a=>/下一(阅读|版)页/.test(a.innerText));
                    let lcp=0;
                    new PerformanceObserver(list=>lcp=list.getEntries().at(-1).startTime)
                      .observe({type:'largest-contentful-paint',buffered:true});
                    setTimeout(()=>done({lcp,ttfb:n.responseStart,
                      fits:document.documentElement.scrollWidth<=innerWidth+1,
                      next:link?.href}),1000);
                """})
                target=result.pop('next',None)
                if not target or not target.startswith('https://www.foxue.ai/jingzang/') or target==url:
                    raise ValueError('missing next page')
                invoke(prefix+'url',{'url':target})
                ok=invoke(prefix+'execute/sync',{'args':[target],'script':"""
                    return document.querySelector('link[rel=canonical]')?.href===arguments[0]
                      && document.body.innerText.length>400;
                """})
                result.update(width=width,bucket=k,nextOK=ok)
                samples.append(result)
        Path('reading.json').write_text(json.dumps(samples))
        for x in samples:print(x)
        if not all(x['nextOK'] and x['fits'] and x['lcp'] and x['ttfb'] for x in samples):
            raise ValueError('incomplete reading evidence')
    finally:
        if 'session' in locals():
            try:urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:9515/session/'+session,method='DELETE'),timeout=5).close()
            except OSError:pass
        proc.terminate()

if __name__=='__main__':run()
