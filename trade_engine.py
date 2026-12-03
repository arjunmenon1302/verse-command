"""Rank single-commodity routes from UEX last-reported terminal prices."""
from collections import defaultdict
from decimal import Decimal, InvalidOperation, ROUND_FLOOR
import heapq
import re
import time

MIN_POSITIVE = Decimal('0.00000001')
MAX_NUMBER = Decimal('1e15')
CONTAINER_SIZES = frozenset({1, 2, 4, 8, 16, 24, 32})


def container_sizes(raw):
    if isinstance(raw, str):
        raw = re.split(r'[,|\s]+', raw.strip())
    if not isinstance(raw, list):
        return frozenset()
    return frozenset(size for size in CONTAINER_SIZES if any(str(size) == str(item) for item in raw))


def pack_cargo(limit, grids, origin_sizes, destination_sizes):
    """Estimate the load using one box size across the reported ship grids."""
    if not grids:
        return limit, None, 'unverified'
    common = origin_sizes & destination_sizes if origin_sizes and destination_sizes else origin_sizes or destination_sizes
    if origin_sizes and destination_sizes and not common:
        return 0, None, 'incompatible'
    if not common or not any(max_box is not None for _, max_box in grids):
        return limit, None, 'unverified'

    def quantity(size):
        slots = sum(capacity // size for capacity, max_box in grids if max_box is not None and max_box >= size)
        return min(limit // size, slots) * size

    packed, size = max((quantity(size), size) for size in common)
    known = origin_sizes and destination_sizes and all(max_box is not None for _, max_box in grids)
    if not packed and not known:
        return limit, None, 'unverified'
    return packed, size, 'reported' if known else 'partial'


def number(value):
    try:
        value = Decimal(str(value))
        if value.is_finite() and (value == 0 or MIN_POSITIVE <= value <= MAX_NUMBER):
            return value
    except (InvalidOperation, ValueError, TypeError):
        pass
    return None

def rank_routes(rows, capacity, budget, origin='', objective='profit', max_age=48, now=None,
                cost=0, minutes=0, destination='', origin_id='', destination_id='', grids=()):
    now = time.time() if now is None else now
    cap, cash, expense, duration = map(number, (capacity, budget, cost, minutes))
    if not cap or not cash or expense is None or duration is None or cap > 100000 or cash > 1e12:
        raise ValueError('Invalid capacity, capital or trip costs')
    if objective not in ('profit','roi','hour') or (objective == 'hour' and not duration):
        raise ValueError('Choose a valid objective and enter trip minutes for hourly ranking')
    if max_age not in (6, 12, 24, 48, 72, 168):
        raise ValueError('Invalid maximum report age')
    if cash <= expense:
        return []
    if grids:
        cap = min(cap, sum(capacity for capacity, _ in grids))
    origin = origin.strip().casefold()
    destination = destination.strip().casefold()
    groups = defaultdict(list)
    for row in rows:
        if not isinstance(row, dict) or not row.get('id_commodity') or not row.get('id_terminal'):
            continue
        stamp = number(row.get('date_modified')) or number(row.get('date_added'))
        if not stamp or not 0 <= now-float(stamp) <= max_age*3600:
            continue
        groups[str(row['id_commodity'])].append((row, stamp))
    def candidates():
        for commodity, entries in groups.items():
            buyers = [
                (row, stamp, number(row.get('price_buy')), number(row.get('scu_buy')), container_sizes(row.get('container_sizes')) if grids else None)
                for row, stamp in entries
                if str(row.get('status_buy')) != '1' and origin in str(row.get('terminal_name') or '').casefold()
                and (not origin_id or str(row['id_terminal']) == origin_id)
            ]
            sellers = [
                (row, stamp, number(row.get('price_sell')), number(row.get('scu_sell')), container_sizes(row.get('container_sizes')) if grids else None)
                for row, stamp in entries
                if destination in str(row.get('terminal_name') or '').casefold()
                and (not destination_id or str(row['id_terminal']) == destination_id)
            ]
            for a, ta, buy, supply, origin_sizes in buyers:
                if not buy or not supply:
                    continue
                buy_limit = min(cap, (cash-expense)/buy, supply)
                for z, tz, sell, demand, destination_sizes in sellers:
                    if not sell or not demand or sell <= buy or str(a['id_terminal']) == str(z['id_terminal']):
                        continue
                    limit = int(min(buy_limit, demand).to_integral_value(rounding=ROUND_FLOOR))
                    units, container_scu, ship_fit = pack_cargo(limit, grids, origin_sizes, destination_sizes)
                    if units <= 0:
                        continue
                    investment = units*buy
                    profit = units*(sell-buy)-expense
                    if profit <= 0:
                        continue
                    roi = profit/(investment+expense)*100
                    hourly = profit*60/duration if duration else None
                    yield {
                        'commodity': str(a.get('commodity_name') or commodity),
                        'origin': str(a.get('terminal_name') or a['id_terminal']),
                        'destination': str(z.get('terminal_name') or z['id_terminal']),
                        'commodityId': commodity, 'originId': a['id_terminal'], 'destinationId': z['id_terminal'],
                        'quantity': int(units), 'buy': float(buy), 'sell': float(sell),
                        'supply': float(supply), 'demand': float(demand), 'investment': float(investment),
                        'profit': float(profit), 'roi': float(roi),
                        'hourly': float(hourly) if hourly is not None else None,
                        'reportedAt': float(min(ta, tz)), 'originReportedAt': float(ta),
                        'destinationReportedAt': float(tz),
                        'originBuild': a.get('game_version'), 'destinationBuild': z.get('game_version'),
                        'containerScu': container_scu, 'shipFit': ship_fit,
                    }
    key = {'profit':'profit','roi':'roi','hour':'hourly'}[objective]
    return heapq.nlargest(30, candidates(), key=lambda r:(r[key],r['profit'],r['reportedAt']))
