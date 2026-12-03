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

## Operations workspace

- **Session planner:** Activity checklists, crew assignments, and waypoints with optional per-leg time and fuel estimates. Save plans offline and download a Markdown brief.
- **Fleet and game records:** Seed a fleet entry with installed equipment, inspect cargo grids, check a selected item's reported size and type against ship slots, and turn buy or rental reports into shopping stops. Compare up to four ship or build snapshots and filter the comparison to differences.
- **Travel and economy:** Search the curated destination atlas and open additional Wiki locations in the database. Rank UEX routes against capacity, capital, fees, and reported quantities, then turn a result into a hauling plan.
- **Industry and reputation:** Track refinery and other work orders, calculate crew shares, choose blueprint ingredients, and aggregate a shopping list against personal inventory. Seed reputation targets from extracted faction ladders and record contract credits manually.
- **Community and reference:** Search public organizations via the cached unofficial RSI API, and use the searchable in-app field reference for common flight, control, and troubleshooting tasks.

Workspace data is stored on the current browser origin. Export and merge workspace JSON from **Operations → Session planner** to move data between devices. The browser keeps saved plans and workspace tools usable offline. Live data views need a prior cached response when offline. Route reports, slot matches, and contract records are planning references. Confirm prices, stock, equipment fit, and actual mission availability in the game.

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
`python3 -m unittest -v test_server.py` and `node --check public/app.js`, `node --check public/catalog.js`, `node --check public/operations.js`, and `node --check public/sw.js`. Browser smoke checks should also cover catalog records, route planning, workspace export and import, and offline reload. Unit tests use fixture responses.
