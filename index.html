"""Use the existing, previously working update.py API helpers."""
import json
import time
from pathlib import Path
from datetime import datetime, timezone, timedelta
from update import find_id, get_player, KNOWN_IDS

KST = timezone(timedelta(hours=9))
FILE = Path('players.json')

def stamp():
    return datetime.now(KST).isoformat(timespec='seconds')

def parse_time(value):
    try:
        d = datetime.fromisoformat(value.replace(' KST', '+09:00'))
        return d.astimezone(KST) if d.tzinfo else None
    except (ValueError, TypeError, AttributeError):
        return None

def read_roster():
    names = json.loads(Path('members.json').read_text(encoding='utf-8'))
    if not isinstance(names, list) or any(not isinstance(n, str) or not n.strip() for n in names):
        raise ValueError('members.json must be an array of non-empty names')
    names = [n.strip() for n in names]
    if len(set(names)) != len(names):
        raise ValueError('Duplicate names in members.json')
    return names

def sample(p):
    t = parse_time(p.get('updatedAt'))
    if t is None or not isinstance(p.get('power'), int) or not isinstance(p.get('itemLevel'), int):
        return None
    return {'at': t.isoformat(timespec='seconds'), 'power': p['power'], 'itemLevel': p['itemLevel']}

def retain_hourly(points, current):
    cutoff = current - timedelta(days=9)
    buckets = {}
    for p in points:
        t = parse_time(p.get('at'))
        if t is None or t < cutoff or t > current or not isinstance(p.get('power'), int) or not isinstance(p.get('itemLevel'), int):
            continue
        key = t.replace(minute=0, second=0, microsecond=0)
        if key not in buckets or t >= parse_time(buckets[key]['at']):
            buckets[key] = p
    return [buckets[k] for k in sorted(buckets)]

def main():
    names = read_roster()
    old = json.loads(FILE.read_text(encoding='utf-8')) if FILE.exists() else {}
    previous = {p['name']: p for p in old.get('players', [])}
    history = old.get('history', {})
    result, new_history = [], {}
    success = 0
    blocked = False
    for name in names:
        prior = previous.get(name, {})
        points = list(history.get(name, []))
        # Migrate only a genuine, timestamped previously successful record.
        if not points and prior.get('status') == 'success':
            s = sample(prior)
            if s:
                points.append(s)
        if blocked:
            player = {**prior, 'name': name, 'status': 'skipped'}
        else:
            try:
                cid = prior.get('characterId') or KNOWN_IDS.get(name) or find_id(name)
                player = get_player(name, cid)
                player['updatedAt'] = stamp()
                player['status'] = 'success'
                s = sample(player)
                if s is None:
                    raise ValueError('Invalid power/item data')
                points.append(s)
                success += 1
                print(f"SUCCESS {name}: {player['job']} | {player['power']} | {player['itemLevel']}")
            except Exception as e:
                player = {**prior, 'name': name, 'status': 'failed'}
                print(f'FAILED {name}: {e}')
                if getattr(e, 'code', None) in (403, 429):
                    blocked = True
                    print('Access restricted: stopping further requests.')
            if not blocked:
                time.sleep(2)
        result.append(player)
        new_history[name] = retain_hourly(points, datetime.now(KST))
    out = {
        'source': 'NC AION2', 'updatedAt': stamp() if success else old.get('updatedAt'),
        'lastAttemptAt': stamp(), 'successCount': success, 'totalCount': len(names),
        'players': result, 'history': new_history
    }
    try:
        collect_skill_data(out, old)
    except Exception as e:
        print('SKILL ERROR', type(e).__name__)
        out['skillAnalysis'] = old.get('skillAnalysis', {})
    temp = FILE.with_suffix('.tmp')
    temp.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
    temp.replace(FILE)
    print(f'COMPLETED: {success}/{len(names)}')
    if names and success == 0:
        print('::warning::No successful NC updates; last known values retained.')
    elif success < len(names):
        print('::warning::Some NC updates failed; last known values retained.')

# SCORPION skill snapshot extension. Pilot first; set SKILL_PILOT = None after successful test.
SKILL_PILOT = '어둠의염화'
SKILL_BUDGET_SECONDS = 180

def skill_snapshot(equipment, details, collected):
    items = equipment['equipment']['equipmentList']
    skills = equipment['skill']['skillList']
    by_slot = {x['item']['slotPos']: x['detail'] for x in details}
    if len(by_slot) != len(items) or set(by_slot) != {x['slotPos'] for x in items}:
        raise ValueError('Incomplete equipment details')
    out = []
    for item in items:
        d = by_slot[item['slotPos']]
        if d['id'] != item['id'] or d.get('enchantLevel') != item.get('enchantLevel',0)+item.get('exceedLevel',0):
            raise ValueError('Equipment changed or level mismatch')
        opts = d.get('subSkills', [])
        if not isinstance(opts,list) or any(not isinstance(s.get('level'),int) or s['level']<1 for s in opts):
            raise ValueError('Invalid skill options')
        out.append({'slot':item['slotPos'], 'slotName':item['slotPosName'], 'name':item['name'], 'id':item['id'], 'category':d.get('categoryName',''), 'grade':item.get('grade'), 'level':d['enchantLevel'], 'options':[{'id':s['id'],'name':s['name'],'level':s['level'],'added':bool(s.get('added'))} for s in opts], 'sources':d.get('sources',[])})
    return {'at':collected,'status':'success','items':out,'skills':[{'id':s['id'],'name':s['name'],'category':s['category'],'level':s['skillLevel']} for s in skills]}

def collect_skill_data(out, old):
    from urllib.request import Request, urlopen
    from urllib.parse import urlencode
    from urllib.error import HTTPError
    import os
    prior = old.get('skillAnalysis',{})
    snapshots = {p['name']:prior[p['name']] for p in out['players'] if p['name'] in prior}
    deadline = time.monotonic()+SKILL_BUDGET_SECONDS
    def get(path, params):
        remaining = deadline-time.monotonic()
        if remaining <= 0: raise TimeoutError('Skill collection time budget')
        url='https://aion2.plaync.com/api/character/'+path+'?'+urlencode(params)
        req=Request(url,headers={'User-Agent':'Mozilla/5.0','Accept':'application/json','Referer':'https://aion2.plaync.com/'})
        with urlopen(req, timeout=min(8,remaining)) as r: return json.load(r)
    candidates=[p for p in out['players'] if p.get('status')=='success' and p.get('characterId') and (SKILL_PILOT is None or p['name']==SKILL_PILOT)]
    candidates.sort(key=lambda p:snapshots.get(p['name'],{}).get('at',''))
    for p in candidates:
        name=p['name']; start=stamp()
        try:
            common={'characterId':p['characterId'],'serverId':2011,'lang':'ko'}
            eq=get('equipment',common); details=[]
            for item in eq['equipment']['equipmentList']:
                d=get('equipment/item',{**common,'id':item['id'],'slotPos':item['slotPos'],'enchantLevel':item.get('enchantLevel',0)+item.get('exceedLevel',0)})
                details.append({'item':item,'detail':d})
            end=get('equipment',common)
            def signature(e):
                return (sorted((i['slotPos'],i['id'],i.get('enchantLevel'),i.get('exceedLevel')) for i in e['equipment']['equipmentList']),sorted((s['id'],s['skillLevel']) for s in e['skill']['skillList']))
            if signature(eq)!=signature(end): raise ValueError('Equipment or skill levels changed during collection')
            snapshots[name]=skill_snapshot(eq,details,stamp()); print('SKILL SUCCESS',name,len(details))
        except Exception as e:
            print('SKILL FAILED',name,type(e).__name__,str(e)[:180]); snapshots[name]={**snapshots.get(name,{}),'status':'stale' if snapshots.get(name,{}).get('items') else 'failed','attemptAt':start}
            if getattr(e,'code',None) in (401,403,429) or time.monotonic()>=deadline or isinstance(e,TimeoutError): break
    out['skillAnalysis']=snapshots

if __name__ == '__main__':
    main()
