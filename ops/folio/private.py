"""Only main runs this adapter. Never emit credentials, identifiers or financial data."""
import base64, json, os, re, subprocess, time
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.parse import urlencode,quote

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

def request(url,token=None,data=None,headers=None):
    h=headers or {}
    if token:h['Authorization']='Bearer '+token
    if data is not None and not isinstance(data,bytes):
        data=json.dumps(data).encode()
        h['Content-Type']='application/json'
    with build_opener(NoRedirect).open(Request(url,data=data,headers=h),timeout=45) as r:
        return json.loads(r.read() or b'{}')

def google_token(key):
    def enc(x):return base64.urlsafe_b64encode(x).rstrip(b'=')
    def obj(x):return enc(json.dumps(x).encode())
    endpoint='https://oauth2.googleapis.com/token'
    now=int(time.time())
    body=obj(dict(alg='RS256',typ='JWT'))+b'.'+obj(dict(iss=key['client_email'],aud=endpoint,
        scope='https://www.googleapis.com/auth/documents',iat=now,exp=now+1800))
    # Sign locally via an anonymous pipe. No service-account key on disk.
    r,w=os.pipe()
    try:
        os.write(w,key['private_key'].encode());os.close(w)
        sig=subprocess.check_output(['openssl','dgst','-sha256','-sign','/dev/fd/'+str(r)],
            input=body,pass_fds=(r,),stderr=subprocess.DEVNULL)
    finally:os.close(r)
    form=urlencode(dict(grant_type='urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion=(body+b'.'+enc(sig)).decode())).encode()
    return request(endpoint,data=form,headers={'Content-Type':'application/x-www-form-urlencoded'})['access_token']

def append(cfg,marker,body):
    token=google_token(json.loads(os.environ['DOCS_KEY']))
    url='https://docs.googleapis.com/v1/documents/'+quote(cfg['document'],safe='')
    doc=request(url,token)
    if marker in json.dumps(doc,ensure_ascii=False):return
    request(url+':batchUpdate',token,dict(writeControl=dict(requiredRevisionId=doc['revisionId']),
        requests=[dict(insertText=dict(endOfSegmentLocation={},text='\n'+marker+'\n'+body+'\n'))]))

def iso(sec):return datetime.fromtimestamp(sec,timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')
def checked(v):
    if not v:raise ValueError('guard')

def metrics(cfg,ids,start,end,control=False):
    filt='environment:"production" AND route:/corpus-runtime/*'
    if ids:
        filt+=' AND '+('NOT ' if control else '')+'('+' OR '.join(
            'route:"/corpus-runtime/'+i+'/[slug]/[folio]"' for i in ids)+')'
    count=dict(metric='vercel.function_invocation.count',aggregation='count')
    payload=dict(scope=dict(ownerId=cfg['team'],projectIds=[cfg['project']]),metrics=dict(
        invocations=count,errors=dict(**count,filter='errorCode!="" OR httpStatus >= 500'),
        p75DurationMS=dict(metric='vercel.function_invocation.response_time_ms',aggregation='p75'),
        sumCpuTimeMs=dict(metric='vercel.function_invocation.function_cpu_time_ms',aggregation='sum')),
        filter=filt,groupBy=['environment'],bucketSeconds=900,timeRange=dict(start=iso(start),end=iso(end)))
    result=request('https://vercel.com/api/observability-api/v1/metrics?teamId='+cfg['team'],
                   os.environ['VERCEL_TOKEN'],payload)
    return {x['timestamp']:x['values'] for x in result['series']},result['summary'][0]['values']

def evaluate(cfg,stage,start,end,decide,regression):
    groups=re.findall(r'new Set\((\[.*?\])\)',Path('src/lib/folio-canary.ts').read_text())
    ids=[] if stage==100 else json.loads(groups[[5,25,50].index(stage)])
    baseline=cfg['baseline'][str(stage)]
    a,summary=metrics(cfg,ids,start,end)
    b,control=metrics(cfg,ids,start,end,True) if ids else ({},baseline)
    def rate(x):return x['errors']/x['invocations']
    def cpu(x):return x['sumCpuTimeMs']/x['invocations']
    windows=[]
    for t in range(start,end,900):
        x=a.get(iso(t));y=b.get(iso(t)) if ids else baseline
        if not x or not y or not x['invocations'] or not y['invocations']:
            windows.append((t,None,None))
        else:
            windows.append((t,x['p75DurationMS']/y['p75DurationMS'],rate(x)-rate(y)))
    ratio=cpu(summary)/cpu(baseline)
    if ids:ratio/=cpu(control)/cpu(baseline['control'])
    ux=summary['p75DurationMS']<=baseline['p75DurationMS'] and rate(summary)<=rate(baseline)
    if ids:ux=ux and summary['p75DurationMS']<=control['p75DurationMS'] and rate(summary)<=rate(control)
    # No expansion on missing synthetic or historical experience data.
    reading=json.loads(Path("reading.json").read_text()) if Path("reading.json").exists() else []
    ux=ux and os.getenv("READING")=="success" and len(reading)==8 and all(
        row["nextOK"] and row["fits"] and 0<row["lcp"]<=cfg["uxCeiling"][str(row["width"])]["lcp"]
        and 0<row["ttfb"]<=cfg["uxCeiling"][str(row["width"])]["ttfb"] for row in reading)
    action=decide(stage,(end-start)/3600,summary['invocations'],windows,regression,
                  bool(windows) and all(w[1] is not None for w in windows),ux,ratio<1)
    report=(f"UTC {iso(start)[:16]} 至 {iso(end)[:16]}，{summary['invocations']} 次调用，"
            f"每次 CPU 从 {cpu(baseline)/1000:.3f} 秒到 {cpu(summary)/1000:.3f} 秒，"
            f"P75 从 {baseline['p75DurationMS']:.0f} 到 {summary['p75DurationMS']:.0f} 毫秒，"
            f"错误率 {rate(summary):.3%}。以同组历史 CPU 计费为基数，月度 CPU 节省估计 "
            f"${baseline['monthlyCPU']*(1-ratio):.2f}，未扣新增构建和存储成本，非已结算金额。")
    return action,report

def sync(decide,live):
    cfg=json.loads(os.environ['FOLIO_CONFIG'])
    project=cfg['project']
    def api(path,data=None):
        return request('https://api.vercel.com/'+path+('&' if '?' in path else '?')+'teamId='+cfg['team'],
                       os.environ['VERCEL_TOKEN'],data)
    def current():
        alias=api('v4/aliases/www.foxue.ai')
        checked(alias['projectId']==project)
        return alias['deploymentId']
    def deployment(uid):
        d=api('v13/deployments/'+uid)
        checked(d['projectId']==project and d['target']=='production' and d['readyState']=='READY')
        return d
    def set_stage(n):
        api('v10/projects/'+project+'/env?upsert=true',dict(key='FOLIO_ROLLOUT_STAGE',
            value=str(n),target=['production'],type='plain'))
    uid=current()
    active=deployment(uid)
    meta=active['meta']
    checked(meta['githubCommitSha']==os.environ['GITHUB_SHA']==cfg['sha'])
    if uid==cfg['initial']:
        stage,prev,start=5,cfg['fallback'],cfg['start']
    else:
        checked(meta['folioController']==cfg['run'])
        stage,prev,start=int(meta['folioStage']),meta['folioPrevious'],active['ready']//1000
    checked(stage in (5,25,50,100))
    cfg['current']=uid
    before=deployment(prev)
    previous={5:0,25:5,50:25,100:50}[stage]
    if stage==5:checked(before['meta']['githubCommitSha']==cfg['fallbackSha'])
    elif stage==25:checked(prev==cfg['initial'])
    else:checked(before['meta']['folioStage']==str(previous) and before['meta']['folioController']==cfg['run'])
    probe=json.loads(Path('probe.json').read_text())
    checked(len(probe)==11)
    bad=[x['diff'] for x in probe.values() if x['diff']]
    regression=any('inconsistent' not in diff and 'unavailable' not in diff for diff in bad)
    if bad and not regression:
        # A runner outage must not be mistaken for a production regression.
        raise ValueError('inconclusive availability')
    end=(int(time.time())-120)//900*900
    start=(start+899)//900*900
    if regression:action,body='rollback','生产样本连续两次与正文或 SEO 基线不符。'
    elif end<=start:return
    else:
        checked(os.environ['PROBE']=='success')
        action,body=evaluate(cfg,stage,start,end,decide,False)
        body+=' 11 个固定页面的正文、SEO、结构化数据、链接及锚点检查通过。'
    if os.getenv("READING")!="success" and action!="rollback":action="hold"
    marker=f"Folio {stage}% · {iso(end)[:10]} · {action}"
    if live and action=='rollback':
        checked(current()==uid)
        api('v1/projects/'+project+'/rollback/'+prev,{})
        for _ in range(15):
            time.sleep(4)
            if current()==prev:break
        checked(current()==prev)
        set_stage(previous)
        append(cfg,marker,body+' 已核实域名切回上一个生产版本。停止放量。')
        raise ValueError('rollback')
    if live:
        append(cfg,marker,body)
    if action=='advance' and live:
        checked(current()==uid)
        upcoming={5:25,25:50,50:100}[stage]
        # Refuse a second build for a pending or failed transition.
        recent=api('v6/deployments?projectId='+project+'&target=production&limit=3')['deployments']
        checked(recent[0]['uid']==uid)
        set_stage(upcoming)
        try:
            checked(current()==uid)
            api('v13/deployments',dict(name='foxue-ai',project=project,target='production',
                gitSource=dict(type='github',repoId=1330028206,ref='main',sha=cfg['sha']),
                meta=dict(folioController=cfg['run'],folioPrevious=uid,folioStage=str(upcoming))))
        except Exception:
            set_stage(stage)
            raise
    print('Guard checks complete; '+('live' if live else 'shadow'))
