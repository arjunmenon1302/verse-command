"""Rank single-commodity routes from UEX last-reported terminal prices."""
from collections import defaultdict
from decimal import Decimal, InvalidOperation, ROUND_FLOOR
import time
import heapq

def number(value):
    try:
        n = Decimal(str(value))
        return n if n.is_finite() and 0 <= n <= Decimal('1e15') else None
    except (InvalidOperation, ValueError, TypeError):
        return None

def rank_routes(rows, capacity, budget, origin='', objective='profit', max_age=48, now=None, cost=0, minutes=0):
    now = time.time() if now is None else now
    cap, cash, expense, duration = map(number, (capacity, budget, cost, minutes))
    if not cap or not cash or expense is None or duration is None or cap > 100000 or cash > 1e12:
        raise ValueError('Invalid capacity, capital or trip costs')
    if objective not in ('profit','roi','hour') or (objective == 'hour' and not duration):
        raise ValueError('Choose a valid objective and enter trip minutes for hourly ranking')
    if max_age not in (6, 12, 24, 48, 72, 168):
        raise ValueError('Invalid maximum report age')
    groups = defaultdict(list)
    for row in rows:
        if not isinstance(row, dict) or not row.get('id_commodity') or not row.get('id_terminal'):
            continue
        stamp = number(row.get('date_modified') or row.get('date_added'))
        if not stamp or not 0 <= now-float(stamp) <= max_age*3600:
            continue
        groups[str(row['id_commodity'])].append((row, stamp))
    def candidates():
        for commodity, entries in groups.items():
            buyers = [(r,t,number(r.get('price_buy')),number(r.get('scu_buy'))) for r,t in entries]
            sellers = [(r,t,number(r.get('price_sell')),number(r.get('scu_sell'))) for r,t in entries]
            for a, ta, buy, supply in buyers:
                if not buy or not supply or (origin and origin.casefold() not in str(a.get('terminal_name','')).casefold()):
                    continue
                for z, tz, sell, demand in sellers:
                    if not sell or not demand or sell <= buy or str(a['id_terminal']) == str(z['id_terminal']):
                        continue
                    units = min(cap, (cash-expense)/buy, supply, demand).to_integral_value(rounding=ROUND_FLOOR)
                    if units <= 0:
                        continue
                    investment = units*buy
                    profit = units*(sell-buy)-expense
                    if profit <= 0:
                        continue
                    roi = profit/(investment+expense)*100
                    hourly = profit*60/duration if duration else None
                    yield dict(commodity=str(a.get('commodity_name') or commodity), origin=str(a.get('terminal_name') or a['id_terminal']), destination=str(z.get('terminal_name') or z['id_terminal']), commodityId=commodity, originId=a['id_terminal'], destinationId=z['id_terminal'], quantity=int(units), buy=float(buy), sell=float(sell), supply=float(supply), demand=float(demand), investment=float(investment), profit=float(profit), roi=float(roi), hourly=float(hourly) if hourly is not None else None, reportedAt=float(min(ta,tz)), originReportedAt=float(ta), destinationReportedAt=float(tz))
    key = {'profit':'profit','roi':'roi','hour':'hourly'}[objective]
    return heapq.nlargest(30, candidates(), key=lambda r:(r[key],r['profit'],r['reportedAt']))
