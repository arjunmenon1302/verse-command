import io
import json
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from urllib.request import HTTPRedirectHandler
from unittest.mock import Mock, patch

import server
from provider_cache import ProviderCache, SharedProviderCache
class GatewayTests(unittest.TestCase):
 def test_rss(self):
  self.assertEqual(server.rss(b'<rss><channel><item><title>Test</title><link>https://example.com</link></item></channel></rss>')[0]['title'],'Test')
 def test_search_contract(self):
  with patch('server.get',return_value={'state':'fresh','data':{}}) as g:
   r=server.api('/api/search',{'q':'Carrack','version':'test'})
   self.assertIn('game',r); self.assertTrue(any(c.args[1].get('filter[query]')=='Carrack' for c in g.call_args_list))
 def test_allowlist(self):
  for path,p in [('/api/browse',{'kind':'../../secret'}),('/api/detail',{'kind':'items','id':'../secret'}),('/api/economy',{'kind':'other'})]:
   with self.assertRaises(ValueError):server.api(path,p)
 def test_missing_key(self):
  with patch.dict('os.environ',{'UEX_TOKEN':''}):self.assertEqual(server.api('/api/economy',{})['state'],'key-required')
 def test_browse_params(self):
  with patch('server.get',return_value={}) as g:
   server.api('/api/browse',{'kind':'items','q':'helmet','version':'demo','page':'2'});self.assertEqual(g.call_args.args[1]['filter[query]'],'helmet');self.assertEqual(g.call_args.args[1]['page[number]'],2)
 def test_organization_search_is_allowlisted_and_cached(self):
  with patch('server.keyed') as keyed:
   server.api('/api/organizations',{'q':'Test','page':'2','commitment':'CA','languages':'en','recruiting':'1','refresh':'true','size':'unknown'})
   self.assertEqual(keyed.call_args.args[1], 'organizations/search')
   self.assertEqual(keyed.call_args.args[4], {'search':'Test','page':2,'commitment':'CA','languages':'en','recruiting':'1'})
   self.assertEqual(keyed.call_args.args[5], 6*server.HOUR)
 def test_trade_route_destination_is_forwarded(self):
  with patch('server.keyed') as keyed:
   server.api('/api/economy',{'kind':'commodities_routes','id_terminal_origin':'004','id_terminal_destination':'05'})
   self.assertEqual(keyed.call_args.args[4], {'id_terminal_origin':'4','id_terminal_destination':'5'})

 def test_ship_grid_parameter_is_bounded_and_validated(self):
  self.assertEqual(server.parse_cargo_grids('6:4,8:?'), ((6,4),(8,None)))
  with patch('server.get') as upstream:
   for params in ({'cargoGrids':'999999:8'}, {'cargoGrids':'6:large'}, {'originId':'not-a-terminal'}):
    with self.assertRaises(ValueError):
     server.api('/api/trade', params)
   upstream.assert_not_called()

 def test_trade_uses_public_bulk_feed_and_reuses_valid_snapshot(self):
  timestamp = 2_000_000_000
  rows = [
   {'id_commodity':1, 'id_terminal':2, 'terminal_name':'Origin', 'date_added':timestamp,
    'price_buy':10, 'scu_buy':600},
   {'id_commodity':1, 'id_terminal':3, 'terminal_name':'Destination', 'date_added':timestamp,
    'price_sell':20, 'scu_sell':550, 'scu_sell_stock':5000},
  ]
  raw = json.dumps({'status':'ok', 'data':rows}).encode()
  cache = ProviderCache()
  self.addCleanup(cache.close)
  with patch.object(server, 'CACHE', cache), patch.dict('os.environ', {'UEX_TOKEN':''}), \
       patch('provider_cache.time.time', return_value=timestamp) as clock, \
       patch('urllib.request.urlopen') as upstream:
   upstream.return_value = io.BytesIO(raw)
   with self.assertRaises(ValueError):
    server.api('/api/trade', {'objective':'hour'})
   upstream.assert_not_called()
   fresh = server.api('/api/trade', {})
   self.assertEqual(fresh['state'], 'fresh')
   self.assertEqual(fresh['data'][0]['quantity'], 512)
   self.assertEqual(fresh['data'][0]['demand'], 550)
   self.assertEqual(fresh['marketRecords'], 2)
   self.assertEqual(upstream.call_args.args[0].full_url, server.UEX + 'commodities_prices_all')
   self.assertNotIn('Authorization', upstream.call_args.args[0].headers)
   self.assertEqual(server.api('/api/trade', {'destination':'another terminal'})['data'], [])
   upstream.assert_called_once()
   clock.return_value += 31*60
   upstream.return_value = io.BytesIO(b'{"status":"ok","data":null}')
   stale = server.api('/api/trade', {})
   self.assertEqual(stale['state'], 'stale')
   self.assertEqual(stale['data'], fresh['data'])


class ProviderCacheTests(unittest.TestCase):
    url = 'https://example.invalid/test'

    def setUp(self):
        self.cache = ProviderCache()
        self.addCleanup(self.cache.close)

    def test_persistent_cache_and_token_scope(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'providers.sqlite3'
            original = ProviderCache(path)
            reopened = None
            headers = {'Authorization': 'Bearer fixture-secret'}
            try:
                with patch('urllib.request.urlopen', return_value=io.BytesIO(b'{"x":1}')) as upstream:
                    fresh = original.fetch(self.url, headers)
                upstream.assert_called_once()
                original.close()
                reopened = ProviderCache(path)
                with patch('urllib.request.urlopen', return_value=io.BytesIO(b'{"x":2}')) as upstream:
                    cached = reopened.fetch(self.url, headers)
                    self.assertEqual(cached, {**fresh, 'state': 'cached'})
                    self.assertEqual(upstream.call_count, 0)
                    self.assertEqual(reopened.fetch(self.url, {'Authorization': 'Bearer other'})['data'], {'x': 2})
                    upstream.assert_called_once()
                self.assertNotIn(b'fixture-secret', path.read_bytes())
            finally:
                original.close()
                if reopened:
                    reopened.close()

    def test_stale_and_failed_requests_respect_retry_window(self):
        with patch('provider_cache.time.time', return_value=1000) as clock:
            with patch('urllib.request.urlopen', return_value=io.BytesIO(b'{"x":1}')):
                self.cache.fetch(self.url, ttl=10)
            clock.return_value = 1011
            with patch('urllib.request.urlopen', side_effect=TimeoutError) as upstream:
                self.assertEqual(self.cache.fetch(self.url, ttl=10)['state'], 'stale')
                self.assertEqual(self.cache.fetch(self.url, ttl=10)['data'], {'x': 1})
                upstream.assert_called_once()
                self.assertEqual(self.cache.fetch(self.url + '/cold')['state'], 'unavailable')
                self.assertEqual(self.cache.fetch(self.url + '/cold')['state'], 'unavailable')
                self.assertEqual(upstream.call_count, 2)
            clock.return_value = 1132
            with patch('urllib.request.urlopen', return_value=io.BytesIO(b'{"x":2}')) as upstream:
                self.assertEqual(self.cache.fetch(self.url, ttl=10)['data'], {'x': 2})
                upstream.assert_called_once()

    def test_rate_limit_blocks_other_queries_until_retry_after(self):
        limited = HTTPError(self.url, 429, 'Rate limited', {'Retry-After': '60'}, None)
        with patch('provider_cache.time.time', return_value=1000) as clock:
            with patch('urllib.request.urlopen', side_effect=limited) as upstream:
                self.assertEqual(self.cache.fetch(self.url)['error'], 'Provider rate limit')
                self.assertEqual(self.cache.fetch(self.url + '/other')['state'], 'unavailable')
                upstream.assert_called_once()
            clock.return_value = 1061
            with patch('urllib.request.urlopen', return_value=io.BytesIO(b'[]')) as upstream:
                self.assertEqual(self.cache.fetch(self.url + '/other')['state'], 'fresh')
                upstream.assert_called_once()

    def test_parallel_cache_misses_share_one_upstream_request(self):
        worker_count = 6
        all_lookups_complete = threading.Event()
        lookup = self.cache.lookup
        lookup_count = 0

        def count_lookup(*args):
            nonlocal lookup_count
            result = lookup(*args)
            lookup_count += 1
            if lookup_count == worker_count:
                all_lookups_complete.set()
            return result

        def upstream_response(*args, **kwargs):
            self.assertTrue(all_lookups_complete.wait(timeout=5))
            return io.BytesIO(b'{"x":1}')

        with patch.object(self.cache, 'lookup', side_effect=count_lookup):
            with patch('urllib.request.urlopen', side_effect=upstream_response) as upstream:
                with ThreadPoolExecutor(max_workers=worker_count) as pool:
                    results = list(pool.map(self.cache.fetch, [self.url] * worker_count))
                self.assertEqual([result['data'] for result in results], [{'x': 1}] * worker_count)
                upstream.assert_called_once()

    def test_query_order_shares_one_gateway_cache_entry(self):
        with patch.object(server, 'CACHE', self.cache):
            with patch('urllib.request.urlopen', return_value=io.BytesIO(b'[]')) as upstream:
                server.get(self.url, {'a': 1, 'b': 2})
                self.assertEqual(server.get(self.url, {'b': 2, 'a': 1})['state'], 'cached')
                upstream.assert_called_once()

    def test_provider_credentials_are_not_forwarded_on_redirect(self):
        headers = {'Authorization': 'Bearer fixture', 'x-api-key': 'fixture'}
        with patch('urllib.request.urlopen', return_value=io.BytesIO(b'[]')) as upstream:
            self.cache.fetch(self.url, headers=headers)
        request = upstream.call_args.args[0]
        self.assertEqual(request.get_header('Authorization'), 'Bearer fixture')
        self.assertEqual(request.get_header('X-api-key'), 'fixture')
        redirected = HTTPRedirectHandler().redirect_request(
            request, None, 302, 'Found', {}, 'https://other.example.invalid/data'
        )
        self.assertIsNone(redirected.get_header('Authorization'))
        self.assertIsNone(redirected.get_header('X-api-key'))
        self.assertIsNotNone(redirected.get_header('User-agent'))

    def test_response_size_budget_evicts_old_entries(self):
        with patch('provider_cache.MAX_CACHE_BYTES', 3), patch('provider_cache.time.time', return_value=1000) as clock:
            with patch('urllib.request.urlopen', side_effect=lambda *args, **kwargs: io.BytesIO(b'[]')) as upstream:
                self.cache.fetch(self.url)
                clock.return_value = 1001
                self.cache.fetch(self.url + '/new')
                self.assertEqual(self.cache.fetch(self.url + '/new')['state'], 'cached')
                self.assertEqual(self.cache.fetch(self.url)['state'], 'fresh')
                self.assertEqual(upstream.call_count, 3)

    def test_shared_market_freshness_and_retry_across_instances(self):
        values = {}
        runtime = Mock()
        runtime.get.side_effect = values.get
        runtime.set.side_effect = lambda key, value, options: values.update({key: value})
        backing = SharedProviderCache(runtime)
        caches = [ProviderCache(shared_cache=backing) for _ in range(3)]
        for cache in caches:
            self.addCleanup(cache.close)
        with patch('provider_cache.time.time', return_value=1000) as clock:
            with patch('urllib.request.urlopen', return_value=io.BytesIO(b'[{"id":1}]')) as upstream:
                fresh = caches[0].fetch(self.url, ttl=10, shared=True)
                self.assertEqual(caches[1].fetch(self.url, ttl=10, shared=True), {**fresh, 'state':'cached'})
                upstream.assert_called_once()
            clock.return_value = 1011
            with patch('urllib.request.urlopen', side_effect=TimeoutError) as upstream:
                stale = caches[0].fetch(self.url, ttl=10, shared=True)
                self.assertEqual(stale['state'], 'stale')
                self.assertEqual(caches[2].fetch(self.url, ttl=10, shared=True), stale)
                upstream.assert_called_once()
        self.assertEqual(runtime.set.call_args.args[2], {'ttl':120})

    def test_shared_cache_outage_keeps_local_provider_available(self):
        runtime = Mock()
        runtime.get.side_effect = runtime.set.side_effect = TimeoutError
        self.cache.shared_cache = SharedProviderCache(runtime)
        with patch('urllib.request.urlopen', return_value=io.BytesIO(b'[]')) as upstream:
            with self.assertLogs('provider_cache', 'WARNING'):
                self.assertEqual(self.cache.fetch(self.url, shared=True)['state'], 'fresh')
            self.assertEqual(self.cache.fetch(self.url, shared=True)['state'], 'cached')
            upstream.assert_called_once()


class ShipCatalogTests(unittest.TestCase):
    build = '4.10.3-LIVE.13165946'

    def open_page(self, request, **kwargs):
        url = urlsplit(request.full_url)
        if url.path.endswith('/default'):
            return io.BytesIO(json.dumps({'data': {'code': self.build}}).encode())
        params = parse_qs(url.query)
        self.assertEqual(params['version'], [self.build])
        page = int(params['page[number]'][0])
        payload = {'meta': {'current_page':page, 'last_page':2, 'total':2}, 'data': [{
            'uuid': f'ship-{page}', 'name': 'Eclipse', 'version': self.build,
            'class_name': f'AEGS_Eclipse_{page}', 'manufacturer': {'name': 'Aegis Dynamics'},
            'cargo_grids': [{'scu': 2}],
        }]}
        return io.BytesIO(json.dumps(payload).encode())

    def test_assembles_pinned_pages_and_reuses_compact_shared_cache(self):
        saved = {}
        runtime = Mock(get=Mock(side_effect=saved.get), set=Mock(side_effect=lambda key, value, options: saved.update({key:value})))
        backing = SharedProviderCache(runtime)
        first = ProviderCache(shared_cache=backing)
        cold = ProviderCache(shared_cache=backing)
        self.addCleanup(first.close)
        self.addCleanup(cold.close)
        with patch('urllib.request.urlopen', side_effect=self.open_page) as upstream:
            with patch.object(server, 'CACHE', first):
                catalog = server.api('/api/ship-catalog', {})
            with patch.object(server, 'CACHE', cold):
                duplicate = server.api('/api/ship-catalog', {})
        self.assertEqual(catalog['build'], self.build)
        self.assertEqual(catalog['state'], 'fresh')
        self.assertEqual(duplicate, {**catalog, 'state':'cached'})
        self.assertEqual(upstream.call_count, 3)
        self.assertEqual(catalog['data'], [
            {'id':f'ship-{page}', 'name':'Eclipse', 'variant':f'AEGS_Eclipse_{page}', 'manufacturer':'Aegis Dynamics'}
            for page in (1, 2)
        ])

    def test_fails_closed_when_a_catalog_page_is_unavailable(self):
        cache = ProviderCache()
        self.addCleanup(cache.close)

        def missing_second_page(request, **kwargs):
            if parse_qs(urlsplit(request.full_url).query).get('page[number]') == ['2']:
                raise TimeoutError
            return self.open_page(request, **kwargs)

        with patch.object(server, 'CACHE', cache), patch('urllib.request.urlopen', side_effect=missing_second_page):
            result = server.api('/api/ship-catalog', {'version':self.build})
        self.assertEqual(result['state'], 'unavailable')
        self.assertIsNone(result['data'])


if __name__=='__main__':unittest.main()
