import io
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.error import HTTPError
from unittest.mock import patch

import server
from provider_cache import ProviderCache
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

    def test_response_size_budget_evicts_old_entries(self):
        with patch('provider_cache.MAX_CACHE_BYTES', 3), patch('provider_cache.time.time', return_value=1000) as clock:
            with patch('urllib.request.urlopen', side_effect=lambda *args, **kwargs: io.BytesIO(b'[]')) as upstream:
                self.cache.fetch(self.url)
                clock.return_value = 1001
                self.cache.fetch(self.url + '/new')
                self.assertEqual(self.cache.fetch(self.url + '/new')['state'], 'cached')
                self.assertEqual(self.cache.fetch(self.url)['state'], 'fresh')
                self.assertEqual(upstream.call_count, 3)


if __name__=='__main__':unittest.main()
