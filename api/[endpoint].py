"""Vercel Functions entry point for the same read-only gateway used locally."""

from vercel.cache import RuntimeCache

from provider_cache import SharedProviderCache
from server import ApiHandler, CACHE

# Keep the existing namespace so cached market data survives the change.
CACHE.shared_cache = SharedProviderCache(RuntimeCache(namespace='verse-command:market:v1'))


class handler(ApiHandler):
    pass
