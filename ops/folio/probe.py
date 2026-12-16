"""Public production checks. No tokens, cookies, authenticated content or write access."""
import concurrent.futures, hashlib, json, os, re, subprocess, time
from pathlib import Path

def digest(v):
    return hashlib.sha256(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()

def read(url):
    if not re.fullmatch(r'https://www\.foxue\.ai/jingzang/[a-z0-9-]+/[a-z0-9.-]+',url):
        raise ValueError("unexpected target")
    data=subprocess.check_output(['curl','--max-time','25','-fsS','-w','\n%{http_code} %{time_starttransfer}',url],stderr=subprocess.DEVNULL).decode()
    page,stats=data.rsplit('\n',1)
    status,ttfb=stats.split()
    if status!='200':raise ValueError('HTTP status')
    clean=re.sub('<script.*?</script>','',page,flags=re.S)
    body=' '.join(re.sub('<[^>]+>',' ',clean).split())
    ld=[json.loads(x) for x in re.findall('<script[^>]*type="application/ld\\+json"[^>]*>(.*?)</script>',page,re.S)]
    fields=dict(text=hashlib.sha256(body.encode()).hexdigest(),seo=re.findall('<title>.*?</title>|<link rel="canonical".*?>|<meta name="(?:robots|description)".*?>',page),ld=ld,links=re.findall('<a [^>]*?href="(.*?)"',clean),ids=re.findall(' id="([^"]+)"',clean))
    return {k:digest(v) for k,v in fields.items()},round(float(ttfb)*1000)

def check(item):
    name,row=item
    previous=set()
    for attempt in range(2):
        try:
            actual,ms=read(row['url'])
            failed={k for k,v in row['hashes'].items() if actual.get(k)!=v}
        except (ValueError,subprocess.SubprocessError,OSError):
            failed,ms={'unavailable'},None
        if not failed:return name,dict(ttfb=ms,diff=[])
        if not attempt:
            previous=failed
            time.sleep(3)
    return name,dict(ttfb=ms,diff=sorted(previous&failed or {'inconsistent'}))

if __name__=='__main__':
    pages=json.loads(Path(__file__).with_name('pages.json').read_text())
    if len(pages)!=11:raise ValueError("incomplete baseline")
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        report=dict(pool.map(check,pages.items()))
    Path('probe.json').write_text(json.dumps(report))
    bad={k:v['diff'] for k,v in report.items() if v['diff']}
    print('Public production pages:',len(report),'differences:',bad)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'],'a') as out:
            print('### Folio checks\n\n|Bucket|TTFB (ms)|Differences|\n|---|---:|---|',file=out)
            for k,v in report.items():print('|',k,'|',v['ttfb'],'|',','.join(v['diff']) or 'OK','|',file=out)
    if bad:raise SystemExit(1)
