"""Persistent response cache and retry control for the outbound gateway."""

import hashlib
import json
import logging
import math
import sqlite3
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import Future
from email.utils import parsedate_to_datetime
from pathlib import Path

MAX_RESPONSE_BYTES = 12_000_000
MAX_CACHE_BYTES = 128 * 1024 * 1024
MAX_ENTRIES = 300
FAILURE_RETRY_SECONDS = 120
RATE_LIMIT_RETRY_SECONDS = 900
SHARED_RETENTION_SECONDS = 7 * 24 * 60 * 60
MAX_SHARED_BYTES = 1_900_000
LOG = logging.getLogger(__name__)

SCHEMA = """
CREATE TABLE IF NOT EXISTS responses (
    key TEXT PRIMARY KEY,
    fetched_at REAL,
    body BLOB,
    retry_at REAL NOT NULL,
    error TEXT
);
CREATE TABLE IF NOT EXISTS cooldowns (
    scope TEXT PRIMARY KEY,
    retry_at REAL NOT NULL
);
"""


def fingerprint(*parts):
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest()


def rate_limit_retry_at(value, now):
    if value:
        try:
            return now + max(1, int(value))
        except (ValueError, OverflowError):
            try:
                return max(now + 1, parsedate_to_datetime(value).timestamp())
            except (ValueError, TypeError, OverflowError, OSError):
                pass
    return now + RATE_LIMIT_RETRY_SECONDS


class SharedProviderCache:
    """Store public responses and retry windows in Vercel Runtime Cache."""

    def __init__(self, runtime):
        self.runtime = runtime

    def read(self, key):
        snapshot = self.runtime.get(key)
        retry = self.runtime.get(key + ':retry')
        old = None
        if snapshot is not None:
            fetched_at, body = snapshot
            if math.isfinite(fetched_at) and isinstance(json.loads(body), (list, dict)):
                old = (fetched_at, body.encode(), 0, None)
        return old, retry if retry is not None else (0, None)

    def save(self, key, fetched_at, body, retry_at, error):
        if error is not None:
            ttl = min(SHARED_RETENTION_SECONDS, max(1, math.ceil(retry_at - time.time())))
            self.runtime.set(key + ':retry', [retry_at, error], {'ttl': ttl})
        elif body is not None:
            entry = [fetched_at, body.decode()]
            if len(json.dumps(entry).encode()) <= MAX_SHARED_BYTES:
                self.runtime.set(key, entry, {'ttl': SHARED_RETENTION_SECONDS})


class ProviderCache:
    def __init__(self, path=None, shared_cache=None):
        self.lock = threading.Lock()
        self.inflight = {}
        self.shared_cache = shared_cache
        self.db = None
        if path is not None:
            try:
                path = Path(path)
                path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
                self.db = self.open_database(path)
            except (OSError, sqlite3.Error):
                LOG.warning('Could not open the provider cache on disk. Using memory.')
        if self.db is None:
            self.db = self.open_database(':memory:')

    @staticmethod
    def open_database(path):
        db = sqlite3.connect(path, check_same_thread=False)
        try:
            db.executescript(SCHEMA)
        except sqlite3.Error:
            db.close()
            raise
        return db

    def close(self):
        with self.lock:
            self.db.close()

    def use_memory(self):
        LOG.warning('Provider cache disk access failed. Using memory.')
        self.db.close()
        self.db = self.open_database(':memory:')

    def fetch(self, url, headers=None, ttl=300, parser=json.loads, shared=False, cache_variant=None):
        headers = headers or {}
        identity = sorted((name.lower(), value) for name, value in headers.items())
        key = fingerprint(url, identity, cache_variant) if cache_variant else fingerprint(url, identity)
        scope = fingerprint(urllib.parse.urlsplit(url).netloc, identity)
        with self.lock:
            try:
                old, retry_at = self.lookup(key, scope)
            except sqlite3.Error:
                self.use_memory()
                old, retry_at = None, 0
            now = time.time()
            if old and old[1] is not None and now - old[0] < ttl:
                state = 'cached'
            elif retry_at > now or (old and old[2] > now):
                state = 'blocked'
            else:
                pending = self.inflight.get(key)
                owner = pending is None
                if owner:
                    pending = self.inflight[key] = Future()
                state = 'fetch'

        if state == 'cached':
            return {'state': 'cached', 'fetchedAt': old[0], 'data': json.loads(old[1])}
        if state == 'blocked':
            return self.failure(old, 'Provider rate limit' if retry_at > now else old[3])
        if not owner:
            return pending.result()

        try:
            backing = self.shared_cache if shared else None
            result = None
            if backing:
                old, result = self.lookup_shared(backing, key, ttl, old)
            if result is None:
                result = self.fetch_upstream(url, headers, parser, key, scope, old, backing)
            pending.set_result(result)
            return result
        except BaseException as exc:
            pending.set_exception(exc)
            raise
        finally:
            with self.lock:
                del self.inflight[key]

    def lookup_shared(self, backing, key, ttl, old):
        try:
            snapshot, (retry_at, error) = backing.read(key)
            if snapshot and (not old or old[0] is None or snapshot[0] > old[0]):
                old = snapshot
            now = time.time()
            if old and old[1] is not None and now - old[0] < ttl:
                data = json.loads(old[1])
                self.store(key, old[0], old[1])
                return old, {'state': 'cached', 'fetchedAt': old[0], 'data': data}
            if retry_at > now:
                result = self.failure(old, error)
                fetched_at, body = old[:2] if old else (None, None)
                self.store(key, fetched_at, body, retry_at, error)
                return old, result
        except Exception:
            LOG.warning('Shared provider cache read failed.')
        return old, None

    def lookup(self, key, scope):
        old = self.db.execute(
            'SELECT fetched_at, body, retry_at, error FROM responses WHERE key = ?', (key,)
        ).fetchone()
        cooldown = self.db.execute(
            'SELECT retry_at FROM cooldowns WHERE scope = ?', (scope,)
        ).fetchone()
        return old, cooldown[0] if cooldown else 0

    @staticmethod
    def failure(old, error):
        if old and old[1] is not None:
            return {'state': 'stale', 'fetchedAt': old[0], 'data': json.loads(old[1]), 'error': error}
        return {'state': 'unavailable', 'error': error, 'data': None}

    def fetch_upstream(self, url, headers, parser, key, scope, old, backing):
        cooldown = None
        try:
            req = urllib.request.Request(url, headers={
                'User-Agent': 'VerseCommand/1.0 (personal fan companion)',
                'Accept': 'application/json, application/rss+xml, application/xml, text/xml, */*',
            })
            for name, value in headers.items():
                req.add_unredirected_header(name, value)
            with urllib.request.urlopen(req, timeout=8) as res:
                raw = res.read(MAX_RESPONSE_BYTES + 1)
            if len(raw) > MAX_RESPONSE_BYTES:
                raise ValueError('Response exceeded size limit')
            value = parser(raw)
            if isinstance(value, dict) and value.get('status') == 'requests_limit_reached':
                cooldown = time.time() + RATE_LIMIT_RETRY_SECONDS
                raise ValueError('Provider rate limit')
            if isinstance(value, dict) and (value.get('status') == 'error' or value.get('success') is False):
                raise ValueError('Provider returned an error')
            now = time.time()
            body = json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()
        except urllib.error.HTTPError as exc:
            now = time.time()
            error = f'Upstream HTTP {exc.code}'
            if exc.code == 429:
                cooldown = rate_limit_retry_at(exc.headers.get('Retry-After') if exc.headers else None, now)
                error = 'Provider rate limit'
            exc.close()
        except (OSError, ValueError, ET.ParseError) as exc:
            now = time.time()
            error = 'Provider rate limit' if cooldown else type(exc).__name__
        else:
            self.store(key, now, body)
            self.store_shared(backing, key, now, body)
            return {'state': 'fresh', 'fetchedAt': now, 'data': value}

        fetched_at, body = old[:2] if old else (None, None)
        retry_at = cooldown if cooldown is not None else now + FAILURE_RETRY_SECONDS
        self.store(key, fetched_at, body, retry_at, error, (scope, cooldown) if cooldown else None)
        self.store_shared(backing, key, fetched_at, body, retry_at, error)
        return self.failure(old, error)

    @staticmethod
    def store_shared(backing, key, fetched_at, body, retry_at=0, error=None):
        if backing:
            try:
                backing.save(key, fetched_at, body, retry_at, error)
            except Exception:
                LOG.warning('Shared provider cache write failed.')

    def store(self, key, fetched_at, body, retry_at=0, error=None, cooldown=None):
        entry = key, fetched_at, body, retry_at, error
        with self.lock:
            try:
                self.save(entry, cooldown)
            except sqlite3.Error:
                self.use_memory()
                self.save(entry, cooldown)

    def save(self, entry, cooldown):
        with self.db:
            self.db.execute(
                'INSERT OR REPLACE INTO responses VALUES (?, ?, ?, ?, ?)', entry,
            )
            if cooldown:
                self.db.execute('DELETE FROM cooldowns WHERE retry_at <= ?', (time.time(),))
                self.db.execute(
                    'INSERT INTO cooldowns VALUES (?, ?) ON CONFLICT(scope) DO UPDATE '
                    'SET retry_at = max(cooldowns.retry_at, excluded.retry_at)', cooldown,
                )
            self.db.execute("""
                DELETE FROM responses WHERE key IN (
                    SELECT key FROM (
                        SELECT key, row_number() OVER recent AS position,
                               sum(coalesce(length(body), 0)) OVER recent AS bytes
                        FROM responses
                        WINDOW recent AS (ORDER BY max(coalesce(fetched_at, 0), retry_at) DESC, key)
                    ) WHERE position > ? OR bytes > ?
                )
            """, (MAX_ENTRIES, MAX_CACHE_BYTES))
