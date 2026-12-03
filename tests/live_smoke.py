"""Check an existing deployment against live providers without using local credentials."""

import argparse
import json
from urllib.parse import urlencode, urlsplit
from urllib.request import urlopen

BUILDS = ('4.10.3-LIVE.13165946', '4.10.2-LIVE.12881860')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origin', help='HTTPS origin of the deployed application')
    parser.add_argument('--require-keyed', action='store_true', help='Also check Production UEX and RSI routes')
    arguments = parser.parse_args()
    origin = arguments.origin.rstrip('/')
    url = urlsplit(origin)
    if url.scheme != 'https' or not url.hostname or url.path or url.query or url.fragment or url.username:
        parser.error('Pass an HTTPS origin without credentials or a path.')

    def get(endpoint, **params):
        query = '?' + urlencode(params) if params else ''
        with urlopen(origin + '/api/' + endpoint + query, timeout=20) as response:
            return json.load(response)

    def data(endpoint, **params):
        response = get(endpoint, **params)
        if response.get('state') not in ('fresh', 'cached') or response.get('data') is None:
            raise RuntimeError(f'{endpoint} returned {response.get("state")}: {response.get("error")}')
        body = response['data']
        return body.get('data', body) if isinstance(body, dict) else body

    health = get('health')
    assert health.get('ok'), 'Python API health check failed'
    ships = data('browse', kind='vehicles', q='Avenger Titan')
    titan = next(row for row in ships if row.get('name') == 'Avenger Titan')
    for build in BUILDS:
        ship = data('detail', kind='vehicles', id=titan['uuid'], version=build)
        assert ship['name'] == titan['name'] and ship['version'] == build and ship.get('cargo_grids')

    catalog = get('ship-catalog')
    assert catalog.get('state') in ('fresh', 'cached') and catalog.get('build'), 'Ship catalog index is unavailable'
    entries = catalog.get('data') or []
    ids = {row['id'] for row in entries}
    assert len(ids) == len(entries) and titan['uuid'] in ids, 'Ship catalog has missing or duplicate entries'
    assert any(row['name'] == 'Vanduul Scythe' for row in entries), 'Ship catalog did not include the last-page fixture'
    cached = get('ship-catalog')
    assert cached['state'] == 'cached' and cached['build'] == catalog['build'] and cached['data'] == entries
    print(f'{len(entries)} catalog entries on {catalog["build"]}, complete index reused.')

    trade = get('trade', capacity=512, age=168)
    assert trade.get('data') and trade['marketRecords'] > 0
    constrained = get('trade', capacity=8, cargoGrids='6:4,2:2', age=168)
    assert constrained.get('data') and all(0 < row['quantity'] <= 8 for row in constrained['data'])
    assert constrained['state'] == 'cached' and constrained['fetchedAt'] == trade['fetchedAt']
    print(f'Avenger Titan across two builds verified; {trade["marketRecords"]} UEX market reports, shared snapshot reused.')

    if arguments.require_keyed:
        assert health.get('uexConfigured') and health.get('rsiConfigured'), 'Provider keys are missing'
        routes = data('economy', kind='commodities_routes', id_commodity=33)
        assert any(row.get('origin_terminal_name') and row.get('destination_terminal_name') for row in routes)
        organizations = data('organizations', q='Star Citizen', languages='en', commitment='CA', recruiting='1')
        if isinstance(organizations, dict):
            organizations = organizations.get('organizations') or organizations.get('results') or []
        assert any(row.get('characteristics', {}).get('language') for row in organizations)
        print('Keyed Operations routes and organization fields verified.')


if __name__ == '__main__':
    main()
