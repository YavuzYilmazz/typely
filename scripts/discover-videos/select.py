"""Stage 3 (sampled) + final selection.

usage: select.py OUT_DIR fetch|pick [LIMIT]
  fetch: diversity-first sample of candidates from info.json, fetch & analyse subtitles -> subs.json
  pick:  filter by quality, cap per series, balance levels -> picked.json
"""
import importlib.util, json, os, re, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('crawl', os.path.join(HERE, 'crawl.py'))
crawl = importlib.util.module_from_spec(spec)
sys.argv_backup = sys.argv
sys.argv = [sys.argv[0], sys.argv[1]]
spec.loader.exec_module(crawl)
sys.argv = sys.argv_backup

OUT, MODE = sys.argv[1], sys.argv[2]
LIMIT = int(sys.argv[3]) if len(sys.argv) > 3 else 700

BLOCK = re.compile(
    r'surger|implant|autops|wound|injur|gore|corpse|killed|killing|murder|execut|massacre|genocide|holocaust|nazi|hitler|'
    r'stalin|trotsky|terror|bomb|shooting|gun|weapon|missile|strike|combat|warfare|\bwar\b|military|army|navy|marine|'
    r'air force|soldier|troops|sex|porn|nude|drug|overdose|suicide|abuse|covid|vaccin|pandemic|funeral|memorial|'
    r'pronunciation|^en-|^de-|^fr-|^ru-|^ja-',
    re.I,
)

def series_key(name):
    base = re.sub(r'\.(webm|ogv)$', '', name, flags=re.I)
    base = re.sub(r'\([^)]*\)', ' ', base)
    base = re.sub(r'\d+', ' ', base)
    tokens = [t for t in re.split(r'[^A-Za-z]+', base.lower()) if t]
    return ' '.join(tokens[:3])

def candidates():
    info = json.load(open(os.path.join(OUT, 'info.json')))
    groups = defaultdict(list)
    for f, v in info.items():
        if v.get('mediatype') != 'VIDEO' or not (60 <= v.get('duration', 0) <= 600):
            continue
        if BLOCK.search(f) or BLOCK.search(v.get('categories', '')):
            continue
        groups[series_key(f)].append(f)
    # Round-robin across series so no single series dominates the sample.
    order, depth = [], 0
    while len(order) < LIMIT:
        added = False
        for key in sorted(groups):
            if depth < len(groups[key]):
                order.append(groups[key][depth]); added = True
                if len(order) >= LIMIT:
                    break
        if not added:
            break
        depth += 1
    return info, order

def fetch():
    info, order = candidates()
    path = os.path.join(OUT, 'subs.json')
    subs = json.load(open(path)) if os.path.exists(path) else {}
    todo = [f for f in order if f not in subs]
    crawl.log(f'fetch: sample={len(order)} todo={len(todo)}')
    for i, f in enumerate(todo):
        vtt = crawl.http({'action': 'timedtext', 'title': 'File:' + f, 'lang': 'en', 'trackformat': 'vtt'}, raw=True)
        subs[f] = crawl.analyse(vtt, info[f]['duration']) if '-->' in vtt else None
        if i % 20 == 0:
            json.dump(subs, open(path, 'w'), ensure_ascii=False, indent=1)
            crawl.log(f'fetch {i}/{len(todo)}')
    json.dump(subs, open(path, 'w'), ensure_ascii=False, indent=1)
    crawl.log('FETCH DONE', sum(1 for v in subs.values() if v))

def level_of(wpm):
    return 'beginner' if wpm < 135 else 'intermediate' if wpm < 170 else 'advanced'

def pick(target=200, per_series=5):
    info = json.load(open(os.path.join(OUT, 'info.json')))
    subs = json.load(open(os.path.join(OUT, 'subs.json')))
    good = []
    for f, s in subs.items():
        if not s:
            continue
        if s['words'] < 80 or s['cues'] < 10 or s['coverage'] < 0.35:
            continue
        if s['stop_ratio'] < 0.25 or s['punct_ratio'] < 0.05 or not (80 <= s['wpm'] <= 230):
            continue
        good.append({'file': f, 'level': level_of(s['wpm']), 'duration': info[f]['duration'], **s})
    by_series = defaultdict(list)
    for g in sorted(good, key=lambda g: -g['punct_ratio']):
        by_series[series_key(g['file'])].append(g)
    picked = []
    for key in sorted(by_series, key=lambda k: -len(by_series[k])):
        picked.extend(by_series[key][:per_series])
    picked = picked[:target]
    json.dump(picked, open(os.path.join(OUT, 'picked.json'), 'w'), ensure_ascii=False, indent=1)
    counts = defaultdict(int)
    for p in picked:
        counts[p['level']] += 1
    print('good', len(good), 'series', len(by_series), 'picked', len(picked), dict(counts))

if MODE == 'fetch':
    fetch()
elif MODE == 'pick':
    pick()
