"""Vercel Functions entry point for the same read-only gateway used locally."""

from vercel.cache import RuntimeCache

from provider_cache import SharedMarketCache
from server import ApiHandler, CACHE

CACHE.shared_market = SharedMarketCache(RuntimeCache(namespace='verse-command:market:v1'))


class handler(ApiHandler):
    pass
