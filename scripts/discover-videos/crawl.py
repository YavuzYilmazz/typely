"""Crawl Wikimedia Commons for videos with usable English subtitles.

Stages (each cached as JSON in the output dir so reruns resume):
 1. search TimedText pages "*.webm.en.srt" / "*.ogv.en.srt"  -> titles.json
 2. batch videoinfo (50 per request): duration, license, mediatype -> info.json
 3. fetch English VTT for duration-qualified files, compute quality metrics -> subs.json
Polite: custom UA, ~1 request/second, exponential backoff on 429.
"""
import json, os, re, sys, time, urllib.parse, urllib.request, urllib.error

OUT = sys.argv[1]
UA = {'User-Agent': 'typely-dev/0.1 (open-source dictation site; video discovery crawl)'}
API = 'https://commons.wikimedia.org/w/api.php?'
DELAY = 1.1

def log(*a):
    print(*a, flush=True)

def http(params, raw=False):
    url = API + urllib.parse.urlencode(params)
    for attempt in range(6):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read()
            time.sleep(DELAY)
            return data.decode('utf-8', 'replace') if raw else json.loads(data)
        except urllib.error.HTTPError as e:
            if e.code == 429:
                wait = 10 * (attempt + 1)
                log(f'  429, waiting {wait}s'); time.sleep(wait); continue
            if raw and e.code in (400, 404):
                time.sleep(DELAY); return ''
            raise
        except Exception as e:  # network hiccup
            log('  error', e); time.sleep(5)
    raise RuntimeError('too many retries')

def cached(name, fn):
    path = os.path.join(OUT, name)
    if os.path.exists(path):
        return json.load(open(path))
    value = fn()
    json.dump(value, open(path, 'w'), ensure_ascii=False, indent=1)
    return value

# ---- Stage 1 ----
def stage_titles():
    files = []
    seen = set()
    for ext in ('webm', 'ogv'):
        offset = 0
        while True:
            d = http({'action': 'query', 'list': 'search', 'srnamespace': '102', 'format': 'json',
                      'srsearch': f'intitle:"{ext}.en.srt"', 'srlimit': '500', 'sroffset': str(offset)})
            hits = d.get('query', {}).get('search', [])
            for h in hits:
                t = h['title']
                m = re.match(r'^TimedText:(.+\.(?:webm|ogv))\.en\.srt$', t, re.I)
                if m and m.group(1) not in seen:
                    seen.add(m.group(1)); files.append(m.group(1))
            log(f'stage1 {ext} offset={offset} hits={len(hits)} total={len(files)}')
            cont = d.get('continue', {}).get('sroffset')
            if not hits or cont is None or cont >= 10000:
                break
            offset = cont
    return files

# ---- Stage 2 ----
def stage_info(files):
    partial = os.path.join(OUT, 'info.partial.json')
    state = json.load(open(partial)) if os.path.exists(partial) else {'next': 0, 'info': {}}
    info = state['info']
    for i in range(state['next'], len(files), 50):
        chunk = files[i:i + 50]
        d = http({'action': 'query', 'format': 'json', 'titles': '|'.join('File:' + f for f in chunk),
                  'prop': 'videoinfo', 'viprop': 'size|mediatype|extmetadata',
                  'viextmetadatafilter': 'LicenseShortName|ObjectName|Categories'})
        for p in d.get('query', {}).get('pages', {}).values():
            vi = (p.get('videoinfo') or [None])[0]
            if not vi:
                continue
            em = vi.get('extmetadata', {})
            info[p['title'][5:]] = {
                'duration': vi.get('duration') or 0,
                'mediatype': vi.get('mediatype'),
                'license': str(em.get('LicenseShortName', {}).get('value', '')),
                'categories': str(em.get('Categories', {}).get('value', ''))[:400],
            }
        log(f'stage2 {i + len(chunk)}/{len(files)}')
        json.dump({'next': i + 50, 'info': info}, open(partial, 'w'), ensure_ascii=False)
    return info

# ---- Stage 3 ----
STOP = set('the a an and of to in is it that you for on with this was are be as we have i at by they from not but or so what can our his her'.split())
TAG = re.compile(r'<[^>]*>')
NOISE = re.compile(r'\[[^\]]*\]|\([^)]*\)|♪')

def analyse(vtt, duration):
    blocks = re.findall(r'(\d[\d:.,]+)\s*-->\s*(\d[\d:.,]+)[^\n]*\n((?:.+\n?)+)', vtt)
    def ts(s):
        s = s.replace(',', '.'); parts = s.split(':')
        return sum(float(x) * 60 ** i for i, x in enumerate(reversed(parts)))
    speech = 0.0; texts = []
    for a, b, t in blocks:
        clean = NOISE.sub(' ', TAG.sub('', t)).strip()
        if re.search(r'\w', clean):
            texts.append(' '.join(clean.split()))
            speech += max(0.0, ts(b) - ts(a))
    text = ' '.join(texts)
    words = re.findall(r"[A-Za-z']+", text)
    n = len(words)
    stop_ratio = sum(w.lower() in STOP for w in words) / n if n else 0
    punct = len(re.findall(r'[.?!,]', text)) / n if n else 0
    return {
        'cues': len(texts), 'words': n,
        'wpm': n / (duration / 60) if duration else 0,
        'coverage': speech / duration if duration else 0,
        'stop_ratio': round(stop_ratio, 3), 'punct_ratio': round(punct, 3),
        'sample': text[:240],
    }

def stage_subs(info):
    path = os.path.join(OUT, 'subs.json')
    subs = json.load(open(path)) if os.path.exists(path) else {}
    todo = [f for f, v in info.items() if v['mediatype'] == 'VIDEO' and 60 <= v['duration'] <= 720 and f not in subs]
    log(f'stage3 todo={len(todo)} done={len(subs)}')
    for i, f in enumerate(todo):
        vtt = http({'action': 'timedtext', 'title': 'File:' + f, 'lang': 'en', 'trackformat': 'vtt'}, raw=True)
        subs[f] = analyse(vtt, info[f]['duration']) if '-->' in vtt else None
        if i % 20 == 0:
            json.dump(subs, open(path, 'w'), ensure_ascii=False, indent=1)
            log(f'stage3 {i}/{len(todo)}')
    json.dump(subs, open(path, 'w'), ensure_ascii=False, indent=1)
    return subs

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    files = cached('titles.json', stage_titles)
    log('files', len(files))
    info = cached('info.json', lambda: stage_info(files))
    log('info', len(info))
    if len(sys.argv) > 2 and sys.argv[2] == 'info-only':
        sys.exit(0)
    subs = stage_subs(info)
    log('DONE', sum(1 for v in subs.values() if v))
