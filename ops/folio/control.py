"""Fail-closed controller. Scheduled probes work without any credentials."""
import json, os, sys
from pathlib import Path
from datetime import datetime, timezone

STAGES = {5:25,25:50,50:100}
def decide(stage, hours, samples, windows, regression, complete, ux, saving):
    if regression:
        return 'rollback'
    previous={}
    for t, latency, error in windows:
        for label, value, threshold in [('p75',latency,1.05),('error',error,.001)]:
            if value is None:
                complete=False
                continue
            if (label=='p75' and value>threshold) or (label=='error' and value>=threshold):
                if previous.get(label)==t-900:
                    return 'rollback'
                previous[label]=t
    if not complete or not ux or not saving or samples<1000:
        return 'hold'
    if stage in STAGES and hours >= (168 if stage==5 else 24):
        return 'advance'
    return 'hold'

def main():
    if os.getenv('MODE','') in ('','observe'):
        print('Observation only. No production mutation or private reporting.')
        return
    if os.environ['MODE'] not in ('shadow','live'):
        raise ValueError('Unrecognized mode')
    if not os.getenv('VERCEL_TOKEN') or not os.getenv('FOLIO_CONFIG'):
        raise ValueError('Missing isolated credentials')
    from private import sync
    sync(decide,os.environ['MODE']=='live')

if __name__=='__main__':
    try:
        main()
    except Exception:
        # Provider payloads and exception text may contain identifiers or private data.
        sys.exit('Private watch incomplete. Check restricted credentials, telemetry and deployment state.')
