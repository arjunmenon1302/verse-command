# VERSE//COMMAND
Independent Star Citizen fan companion, v1.0. Dependency-free Python gateway + vanilla JS installable PWA.

## Run locally
Python 3.10+ required. In this folder:

```sh
cp .env.example .env
python3 server.py
```
Open http://localhost:8080. The Wiki, status, developer feed and Trade Intelligence bulk market feed work without keys. Set `UEX_TOKEN` for the Economy and Operations UEX lookups and `SC_API_KEY` for the unofficial RSI API in `.env`, then restart. Keys stay server-side. Open the HTML directly for browser-local features.

## Deploy
`docker build -t verse-command .` then `docker run --rm -p 8080:8080 --env-file .env -e HOST=0.0.0.0 verse-command`. For iPhone, deploy behind an HTTPS reverse proxy or managed container service. Open in Safari > Share > Add to Home Screen. The provided server is a personal-use prototype, not a hardened public multi-user service. Add authentication, gateway rate limits, TLS and a production HTTP server before public deployment. Never expose your key-enabled gateway publicly without access controls.

The Git-connected Vercel project serves `public/` as static assets and routes `/api/<endpoint>` to the same gateway in a Python 3.13 Function. Keep preview deployment protection enabled. Configure optional provider keys as Vercel environment variables for the intended environment.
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

- **Session planner:** Activity checklists, crew assignments, and waypoints with optional per-leg time and fuel estimates. Mark refuel stops to reset the fuel budget after arrival. Save plans offline and download a Markdown brief with trade report provenance and budget warnings.
- **Fleet and game records:** Capture a build-specific fleet snapshot with cargo grids, editable slots, installed equipment, and reported offers. Track planned equipment separately and check a selected item’s reported fit. Compare up to four ship or build snapshots and filter the comparison to differences.
- **Travel and economy:** Append an atlas destination to an existing plan or start a new one. Both UEX ranking views can create a hauling plan with exact terminal IDs, the selected ship, and available report dates and builds.
- **Industry and reputation:** Track refinery and other work orders, calculate crew shares, choose blueprint ingredients, and aggregate a shopping list against personal inventory. Crafting retains material IDs, units, and minimum quality. Unknown or insufficient-quality stock cannot satisfy a known quality minimum. Unresolved requirements flag the shopping list as incomplete. Seed reputation goals from extracted prerequisites and faction ladders and record each manual credit.
- **Community and reference:** Search public organizations via the cached unofficial RSI API, and use the searchable in-app field reference for common flight, control, and troubleshooting tasks.

Workspace data is stored on the current browser origin. Export and merge workspace JSON from **Operations → Session planner** to move data between devices. Version 2 includes comparison snapshots and accepts version 1 exports. Review same-ID conflicts and inventory changes before applying them. When the combined comparison list is larger than four, choose the snapshots to keep. The browser keeps saved plans and workspace tools usable offline. Live data views need a prior cached response when offline. Route reports, slot matches, and contract records are planning references. Confirm prices, stock, equipment fit, and actual mission availability in the game.

## Architecture
Browser -> same-origin allowlisted Python gateway -> upstream sources. The gateway uses Python's built-in SQLite to cache provider responses across restarts. The browser service worker keeps recent successful responses for offline use. Data source labels show fetch status and the time the provider data was last fetched. The frontend uses escaped text rendering and validated HTTP(S) links.

### Provider caching and quota

| Data | Cache lifetime |
| --- | --- |
| RSI service status | 90 seconds |
| News, developer RSS, and UEX prices, commodity averages, and routes | 15 minutes |
| Wiki default build | 30 minutes |
| UEX bulk market snapshot | 30 minutes |
| Search, database lists, and unpinned database details | 1 hour |
| Version-pinned details, UEX reference catalogs, and Development data | 6 hours |

Repeated requests, including the app's refresh button, reuse fresh results. The gateway combines simultaneous requests for the same provider query and waits two minutes before retrying a failed query. Rate limits pause requests to the affected provider for its `Retry-After` interval, or 15 minutes if it omits one. Older successful results remain available with a stale label while a provider is unavailable.

For local and Docker runs, the default cache directory is `.verse-cache/`. Set `VERSE_CACHE_DIR` to use another directory. The cache retains up to 300 entries and 128 MiB of response data. Authenticated responses are scoped to the configured credential, with hashed cache keys. For Docker, add `-v verse-cache:/app/.verse-cache` to retain the cache across container replacements.

On Vercel, SQLite runs in memory. Vercel Runtime Cache shares the public bulk market snapshot and retry window across warm and cold function instances in the same region and environment. The latest successful snapshot is eligible for stale fallback for up to seven days, subject to eviction and the per-route report age filter. The 30-minute freshness window still controls upstream refreshes. Other provider responses and simultaneous request deduplication stay in the current process. A cache outage or eviction can lead to fresh upstream requests from several instances.

## Trade Intelligence

Open **Trade intelligence** to rank single-commodity routes. Choose **My fleet**, a ship from the searchable **Ship catalog**, or **Manual capacity** (512 SCU by default). The catalog returns autocomplete matches across the selected build, including common typos and distinct ship variants. Fleet and catalog ships use their reported cargo configuration, with external grids available by opt-in. Fleet entries are scoped to the browser origin. To use the fleet saved on another deployment or browser, export the workspace there and follow **Import workspace** from the empty fleet panel. Set capital and optional buy and sell terminals, then open **Advanced filters** for maximum report age, trip costs, trip time, and ranking order. Results name both terminals and show cargo, net profit, ROI, and hourly profit when trip minutes are supplied. Open **Prices and reports** for per-SCU prices and report dates and builds.

The gateway pins the catalog index to one Wiki game build and caches compact vehicle pages for six hours using the existing provider cache. Vercel shares these pages through Runtime Cache. The browser downloads the complete index in one request and matches names locally without sending search text upstream. A complete cached index remains searchable offline. A ship's cargo configuration still requires a cached or live vehicle detail response for that build.

UEX prices are in aUEC per SCU. The quantity cap uses reported purchase stock (`scu_buy`) and forecast sell demand (`scu_sell`). Rows need both a positive quantity and a report timestamp inside the age window. Results use the older of the two report timestamps. Where UEX reports box sizes, ranking uses a single compatible box size per recommendation and counts whole boxes that fit the selected grids’ reported capacity and maximum box size. Partial and missing grid or terminal data are labeled. The estimate does not model 3D loading, ship access, or mixed box packing. Confirm in-game availability and cargo fit before buying. Travel times and fuel remain pilot-entered. Route-risk and legality filters, linked return routes, market history, and trade earnings tracking are outside this release.

## Data sources and limitations
- https://api.star-citizen.wiki/developers — public game/Comm-Link API. Credit required; noncommercial use under RSI fandom rules.
- https://starcitizen.tools/Star_Citizen_Wiki:API — MediaWiki article search.
- https://status.robertsspaceindustries.com/index.json — official status JSON, verified in public documentation/web retrieval.
- https://www.developertracker.com/star-citizen/rss — developer RSS.
- https://uexcorp.space/api/documentation/ — UEX v2. The Trade Intelligence bulk endpoint is public.
- https://starcitizen-api.com/docs/introduction — unofficial RSI v2, key required.
- Official RSI news, Support, Spectrum, Erkul, FleetYards and other specialist resources are linked, not all independently ingested. No claim of exhaustive coverage of every fan API or private endpoint.

The public UEX bulk response has been checked against the live endpoint. Authenticated providers require real credentials to verify. Personal data is local to the browser origin. Export it before clearing site data.

## Tests

Run `python3 -m unittest discover -v` and `node --check` on each JavaScript file in `public/`. The Operations workflow also runs these browser checks:

```sh
cd tests/browser
npm ci
npx playwright install chromium
npm test
```

The browser suite verifies the Titan-to-hauling workflow, a downloaded Markdown brief, offline reload, v1 workspace imports, cargo configuration handoffs, and provider fields using isolated fixtures. Separately smoke-test live provider responses on the deployed app.

`python3 tests/live_smoke.py https://verse-command-tau.vercel.app --require-keyed` checks the live Production gateway, pinned ship builds, cargo-grid ranking, cache reuse, and the configured UEX and RSI routes.
