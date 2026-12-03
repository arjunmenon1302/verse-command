"""Verse Command: read-only, allowlisted API gateway. Python 3.10+; no dependencies."""
import os, json, logging, re, urllib.parse, xml.etree.ElementTree as ET
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from provider_cache import ProviderCache
from trade_engine import rank_routes
ROOT=Path(__file__).parent; PUBLIC=ROOT/'public'
WIKI='https://api.star-citizen.wiki/api/'; UEX='https://api.uexcorp.uk/2.0/'; RSI='https://api.starcitizen-api.com/v2/'
MINUTE=60
HOUR=60*MINUTE
UEX_CATALOGS={'terminals','items','vehicles'}
LOG = logging.getLogger(__name__)

CACHE = ProviderCache()

def fetch(url, **kwargs):
    return CACHE.fetch(url, **kwargs)

def rss(raw):
    root=ET.fromstring(raw); out=[]
    for el in root.iter():
        if el.tag.split('}')[-1] not in ('item','entry'): continue
        fields={c.tag.split('}')[-1]:(''.join(c.itertext()).strip() or c.get('href','')) for c in el}
        out.append({'title':fields.get('title','Untitled'),'url':fields.get('link',''),'date':fields.get('pubDate') or fields.get('published') or fields.get('updated'),'summary':re.sub('<[^>]+>',' ',fields.get('description') or fields.get('summary',''))[:450]})
    if not out: raise ValueError('No feed entries')
    return out[:40]

def get(url,params=None,**kwargs):
    return fetch(url+('?' + urllib.parse.urlencode(sorted(params.items())) if params else ''),**kwargs)

def keyed(base, path, key, header, params=None, ttl=900):
    token=os.getenv(key,'')
    if not token: return {'state':'key-required','data':None,'error':f'Set {key} in .env'}
    return get(base+path,params,headers={header:('Bearer '+token if header=='Authorization' else token)},ttl=ttl)

def parse_market(raw):
    payload = json.loads(raw)
    if isinstance(payload, dict) and payload.get('status') == 'requests_limit_reached':
        return payload  # Let ProviderCache handle the provider cooldown.
    if not isinstance(payload, dict) or payload.get('status') != 'ok' or not isinstance(payload.get('data'), list):
        raise ValueError('Unexpected UEX market response')
    return payload['data']

SHIP_PAGE_SIZE = 50
MAX_SHIP_PAGES = 20


def parse_ship_catalog_page(raw):
    payload = json.loads(raw)
    rows = payload.get('data') if isinstance(payload, dict) else None
    meta = payload.get('meta') if isinstance(payload, dict) else None
    if not isinstance(rows, list) or not isinstance(meta, dict):
        raise ValueError('Unexpected Wiki vehicle response')
    page, last, total = (meta.get(key) for key in ('current_page', 'last_page', 'total'))
    if not all(type(value) is int for value in (page, last, total)) or not 1 <= page <= last <= MAX_SHIP_PAGES:
        raise ValueError('Unexpected Wiki vehicle pagination')
    if not 0 <= total <= MAX_SHIP_PAGES * SHIP_PAGE_SIZE or len(rows) > SHIP_PAGE_SIZE:
        raise ValueError('Unexpected Wiki vehicle count')

    ships = []
    build = ''
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError('Unexpected Wiki vehicle record')
        ident, name, version = (row.get(key) for key in ('uuid', 'name', 'version'))
        if not all(isinstance(value, str) and value.strip() for value in (ident, name, version)) or (build and version != build):
            raise ValueError('Unexpected Wiki vehicle identity or build')
        build = version
        manufacturer = row.get('manufacturer')
        compact = {'id': ident, 'name': name}
        fields = {'gameName': row.get('game_name'), 'variant': row.get('class_name') or row.get('slug'),
                  'manufacturer': manufacturer.get('name') if isinstance(manufacturer, dict) else manufacturer}
        compact.update({key: value for key, value in fields.items() if isinstance(value, str) and value})
        ships.append(compact)
    return {'page': page, 'last': last, 'total': total, 'build': build, 'ships': ships}


def ship_catalog(version):
    unavailable = {'state': 'unavailable', 'error': 'Ship catalog unavailable', 'data': None}
    if not version:
        resolved = get(WIKI + 'game-versions/default', ttl=30 * MINUTE, shared=True)
        payload = resolved.get('data')
        build = payload.get('data') if isinstance(payload, dict) else None
        version = build.get('code') if isinstance(build, dict) else None
        if not isinstance(version, str) or not version:
            return unavailable

    def fetch_page(page):
        params = {'page[number]': page, 'page[size]': SHIP_PAGE_SIZE, 'version': version}
        return get(WIKI + 'vehicles', params, ttl=6 * HOUR, parser=parse_ship_catalog_page,
                   shared=True, cache_variant='ship-catalog-v1')

    first = fetch_page(1)
    head = first.get('data')
    if not head:
        return unavailable
    with ThreadPoolExecutor(max_workers=6) as pool:
        pages = [first, *pool.map(fetch_page, range(2, head['last'] + 1))]

    ships = {}
    for page, result in enumerate(pages, 1):
        data = result.get('data')
        if not data or data['page'] != page or any(data[key] != head[key] for key in ('build', 'last', 'total')):
            return unavailable
        ships.update((row['id'], row) for row in data['ships'])
    if len(ships) != head['total']:
        return unavailable

    states = {page['state'] for page in pages}
    state = 'stale' if 'stale' in states else 'fresh' if 'fresh' in states else 'cached'
    return {'state': state, 'fetchedAt': min(page['fetchedAt'] for page in pages),
            'data': list(ships.values()), 'build': head['build'] or version}

def parse_cargo_grids(value):
    if not value:
        return ()
    parts = value.split(',')
    if len(parts) > 64 or any(not re.fullmatch(r'[1-9][0-9]{0,5}:(?:[0-9]{1,4}|\?)', part) for part in parts):
        raise ValueError('Invalid ship cargo grids')
    grids = []
    for part in parts:
        capacity, max_box = part.split(':')
        if int(capacity) > 100000:
            raise ValueError('Invalid ship cargo grid capacity')
        grids.append((int(capacity), None if max_box == '?' else int(max_box)))
    return tuple(grids)

def api(path,p):
    q=p.get('q','').strip()[:150]; version=p.get('version','').strip()[:100]; page=max(1,min(1000,int(p.get('page','1'))))
    params={'page[number]':page,'page[size]':24};
    if version: params['version']=version
    if path=='/api/dashboard':
        jobs={
            'news':lambda:get(WIKI+'comm-links',{'page[size]':24,'sort':'-created_at'},ttl=15*MINUTE),
            'dev':lambda:fetch('https://www.developertracker.com/star-citizen/rss',parser=rss,ttl=15*MINUTE),
            'status':lambda:fetch('https://status.robertsspaceindustries.com/index.json',ttl=90),
            'version':lambda:get(WIKI+'game-versions/default',ttl=30*MINUTE),
        }
        with ThreadPoolExecutor(max_workers=4) as pool: return dict(zip(jobs,pool.map(lambda f:f(),jobs.values())))
    if path=='/api/search':
        if len(q)<2: return {'state':'unavailable','error':'Enter at least 2 characters','data':None}
        params={'filter[query]':q,**({'version':version} if version else {})}
        with ThreadPoolExecutor(max_workers=2) as pool:
            a=pool.submit(get,WIKI+'search',params,ttl=HOUR); b=pool.submit(get,'https://starcitizen.tools/api.php',{'action':'query','list':'search','srsearch':q,'srlimit':12,'format':'json'},ttl=HOUR)
            return {'game':a.result(),'wiki':b.result()}
    if path=='/api/browse':
        kind=p.get('kind','vehicles')
        if kind not in ('vehicles','items','locations','missions','commodities','blueprints','galactapedia','comm-links','game-versions'): raise ValueError('Unsupported resource')
        if kind in ('comm-links','galactapedia','game-versions'): params.pop('version',None)
        if q and kind!='game-versions': params['filter[title]' if kind in ('comm-links','galactapedia') else 'filter[query]']=q
        return get(WIKI+kind,params,ttl=HOUR)
    if path=='/api/ship-catalog':
        return ship_catalog(version)
    if path=='/api/detail':
        kind=p.get('kind',''); ident=p.get('id','')
        if kind not in ('vehicles','items','locations','missions','commodities','blueprints','galactapedia','comm-links') or not re.fullmatch(r'[\w.-]{1,150}',ident): raise ValueError('Invalid resource')
        return get(WIKI+kind+'/'+urllib.parse.quote(ident,safe=''),{'version':version} if version else None,ttl=6*HOUR if version else HOUR)
    if path=='/api/trade':
        origin_id, destination_id = (p.get(key, '') for key in ('originId', 'destinationId'))
        if any(value and not re.fullmatch(r'[1-9][0-9]{0,9}', value) for value in (origin_id, destination_id)):
            raise ValueError('Invalid terminal ID')
        options = {
            'capacity': p.get('capacity', '512'), 'budget': p.get('budget', '2000000'),
            'origin': p.get('origin', '').strip()[:100], 'destination': p.get('destination', '').strip()[:100],
            'objective': p.get('objective', 'profit'), 'max_age': int(p.get('age', '48')),
            'cost': p.get('cost', '0'), 'minutes': p.get('minutes', '0'),
            'origin_id': origin_id, 'destination_id': destination_id,
            'grids': parse_cargo_grids(p.get('cargoGrids', '')),
        }
        rank_routes([], **options)  # Reject invalid inputs before making a provider request.
        result = get(UEX + 'commodities_prices_all', ttl=30*MINUTE, parser=parse_market, shared=True)
        rows = result.get('data')
        if rows is None:
            return result
        return {**result, 'data': rank_routes(rows, **options), 'marketRecords': len(rows)}
    if path=='/api/economy':
        kind=p.get('kind','commodities')
        if kind not in ('commodities','commodities_prices','terminals','items','commodities_routes','vehicles','vehicles_purchases_prices','vehicles_rentals_prices'): raise ValueError('Unsupported economy resource')
        params={}
        for k in ('id_commodity','id_terminal','id_terminal_origin','id_terminal_destination'):
            if p.get(k,'').isdigit(): params[k]=p[k].lstrip('0') or '0'
        return keyed(UEX,kind,'UEX_TOKEN','Authorization',params,6*HOUR if kind in UEX_CATALOGS else 15*MINUTE)
    if path=='/api/development':
        kind=p.get('kind','roadmap/starcitizen')
        kind={'roadmap/release':'roadmap/starcitizen','roadmap/progress':'progress-tracker/deliverables','starmap/star-systems':'starmap/systems'}.get(kind,kind)
        if kind not in ('roadmap/starcitizen','versions','ships','starmap/systems','progress-tracker/deliverables'): raise ValueError('Unsupported development resource')
        return keyed(RSI,kind,'SC_API_KEY','x-api-key',ttl=6*HOUR)
    if path=='/api/organizations':
        params={'page':page}
        if q: params['search']=q
        for key, options in (
            ('commitment', ('CA','RE','HA')), ('recruiting', ('0','1')),
            ('size', ('small','medium','large')),
        ):
            if p.get(key) in options: params[key]=p[key]
        language=p.get('languages','')
        if re.fullmatch(r'[a-z]{2}',language): params['languages']=language
        return keyed(RSI,'organizations/search','SC_API_KEY','x-api-key',params,6*HOUR)
    if path=='/api/health': return {'ok':True,'uexConfigured':bool(os.getenv('UEX_TOKEN')),'rsiConfigured':bool(os.getenv('SC_API_KEY'))}
    raise ValueError('Unknown API route')

class ApiHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        try:
            data = api(url.path, dict(urllib.parse.parse_qsl(url.query)))
            status = 200
        except (ValueError, TypeError) as error:
            data = {'error': str(error)}
            status = 400
        except Exception:
            LOG.error('Unexpected gateway failure on %s', url.path)
            data = {'error': 'Internal gateway error'}
            status = 500
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header('X-Content-Type-Options','nosniff'); self.send_header('Referrer-Policy','no-referrer'); self.send_header('X-Frame-Options','DENY'); super().end_headers()

class Handler(SimpleHTTPRequestHandler, ApiHandler):
    def __init__(self,*a,**kw): super().__init__(*a,directory=str(PUBLIC),**kw)

    def do_GET(self):
        if urllib.parse.urlsplit(self.path).path.startswith('/api/'):
            return ApiHandler.do_GET(self)
        return super().do_GET()

if __name__=='__main__':
    env_file = ROOT / '.env'
    if env_file.is_file():
        for line in env_file.read_text().splitlines():
            if '=' in line and not line.lstrip().startswith('#'):
                key, value = line.split('=', 1)
                os.environ.setdefault(key.strip(), value.strip().strip('"\''))
    CACHE.close()
    CACHE = ProviderCache(Path(os.getenv('VERSE_CACHE_DIR') or ROOT/'.verse-cache')/'providers.sqlite3')
    port=int(os.getenv('PORT','8080')); host=os.getenv('HOST','127.0.0.1')
    with ThreadingHTTPServer((host,port),Handler) as server:
        print(f'VERSE//COMMAND at http://{host}:{server.server_port}',flush=True)
        server.serve_forever()
