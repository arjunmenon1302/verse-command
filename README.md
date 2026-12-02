# VERSE//COMMAND
Independent Star Citizen fan companion, v1.0. Dependency-free Python gateway + vanilla JS installable PWA.

## Run locally
Python 3.10+ required. In this folder:

```sh
cp .env.example .env
python3 server.py
```
Open http://localhost:8080. No keys needed for Wiki, status, dev feed or local utilities. Set UEX_TOKEN (https://uexcorp.space/api/documentation/) and SC_API_KEY (https://starcitizen-api.com/) in `.env` for authenticated features; restart. Keys stay server-side. The HTML preview can be opened directly for offline features only.

## Deploy
`docker build -t verse-command .` then `docker run --rm -p 8080:8080 --env-file .env -e HOST=0.0.0.0 verse-command`. For iPhone, deploy behind an HTTPS reverse proxy or managed container service. Open in Safari > Share > Add to Home Screen. The provided server is a personal-use prototype, not a hardened public multi-user service. Add authentication, gateway rate limits, TLS and a production HTTP server before public deployment. Never expose your key-enabled gateway publicly without access controls.

## Scope and engineering decisions
- Dashboard: official status JSON, Wiki default build, recent Comm-Links and developer RSS, bookmarks and checklist.
- Search: cross-resource Wiki API plus MediaWiki article search and local field manual.
- Database: ships, items, locations, missions, commodities, blueprints, lore, Comm-Links and versions; pagination, raw record inspection and version pinning.
- Events: keyword-classified news plus user-confirmed events and individual ICS downloads. No inferred event times.
- Economy: UEX commodity averages, terminal prices, terminals, routes and items; verify all data in game. Commodity/terminal IDs can be obtained from the relevant lists. Price columns are commodity-centric; non-commodity resources may use other units or omit prices.
- Development: authenticated unofficial RSI API v2 response inspector, with official roadmap link.
- Tools: cargo profit, target-income time estimate, UTC converter, personal checklist, notes and bookmarks; JSON export. Calculator defaults are examples, not live market prices.
- PWA: app-shell cache, bounded last-successful API cache with stale annotation, localStorage. No cross-device sync, account login, notifications or direct game integration.

## Architecture
Browser -> same-origin allowlisted Python gateway -> upstream sources. The gateway uses Python's built-in SQLite to cache provider responses across restarts. The browser service worker keeps recent successful responses for offline use. Data source labels show fetch status and the time the provider data was last fetched. The frontend uses escaped text rendering and validated HTTP(S) links.

### Provider caching and quota

| Data | Cache lifetime |
| --- | --- |
| RSI service status | 90 seconds |
| News, developer RSS, and UEX prices, commodity averages, and routes | 15 minutes |
| Wiki default build | 30 minutes |
| Search, database lists, and unpinned database details | 1 hour |
| Version-pinned details, UEX reference catalogs, and Development data | 6 hours |

Repeated requests, including the app's refresh button, reuse fresh results. The gateway combines simultaneous requests for the same provider query and waits two minutes before retrying a failed query. Rate limits pause requests to the affected provider for its `Retry-After` interval, or 15 minutes if it omits one. Older successful results remain available with a stale label while a provider is unavailable.

The default cache directory is `.verse-cache/`. Set `VERSE_CACHE_DIR` to use another directory. The cache retains up to 300 entries and 128 MiB of response data. Authenticated responses are scoped to the configured credential, with hashed cache keys. For Docker, add `-v verse-cache:/app/.verse-cache` to retain the cache across container replacements.

## Data sources and limitations
- https://api.star-citizen.wiki/developers — public game/Comm-Link API. Credit required; noncommercial use under RSI fandom rules.
- https://starcitizen.tools/Star_Citizen_Wiki:API — MediaWiki article search.
- https://status.robertsspaceindustries.com/index.json — official status JSON, verified in public documentation/web retrieval.
- https://www.developertracker.com/star-citizen/rss — developer RSS.
- https://uexcorp.space/api/documentation/ — UEX v2, token required in this app.
- https://starcitizen-api.com/docs/introduction — unofficial RSI v2, key required.
- Official RSI news, Support, Spectrum, Erkul, FleetYards and other specialist resources are linked, not all independently ingested. No claim of exhaustive coverage of every fan API or private endpoint.

Live upstream end-to-end calls could not be executed in the build sandbox (DNS/network unavailable). The gateway is based on publicly documented schemas; validate each provider with real credentials/network before deployment. Some filters, version fields and response shapes may need adjustment as providers evolve. Personal data is local to browser origin; export it before clearing site data. No import UI in v1.

## Tests
`python3 -m unittest -v test_server.py` and `node --check public/app.js`. Run browser smoke checks locally (all navigation, bookmarks, event export, calculator, service-worker install, API failure messages). Tests use fixture responses; no live data asserted.

## Trade Intelligence (v1.1)
Open Trade intelligence in the navigation. Enter capacity (default 512 SCU), capital, optional purchase terminal substring, report age and trip expenses. The gateway caches UEX commodities_prices_all for 30 minutes and ranks single commodity routes by estimated net profit or ROI; hourly ranking requires a manually supplied common trip duration. Only rows with positive reported SCU and timestamps inside the chosen age window qualify. Unknown inventory is excluded, not assumed unlimited. Market reports are not live inventory reservations. No legality, jurisdiction, travel-distance, version compatibility or route safety filter is implemented yet. Mixed cargo, multi-stop routes, return circuits, price history and ship profiles are deferred. Verify the upstream field meanings and units against a live response before relying on recommendations.

Trade tests: python3 -m unittest -v test_trade_engine.py. Fixtures are synthetic; live API and browser verification remain required.
