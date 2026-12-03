import unittest
from trade_engine import container_sizes, pack_cargo, rank_routes

NOW = 2000000000
def market(terminal, **kw):
    return dict(id_commodity=1,id_terminal=terminal,commodity_name='Fixture',terminal_name=str(terminal),date_modified=NOW-60,**kw)

class TradeTests(unittest.TestCase):
    def test_grid_space_and_terminal_box_sizes_change_ranked_load(self):
        rows = [
            market(1, price_buy=100, scu_buy=20, container_sizes='4,8|16', game_version='4.10'),
            market(2, price_sell=150, scu_sell=20, container_sizes=[4, 8]),
        ]
        result = rank_routes(rows, 16, 2000, now=NOW, grids=((6, 4), (10, 8)))[0]
        self.assertEqual((result['quantity'], result['containerScu'], result['profit']), (12, 4, 600))
        self.assertEqual((result['shipFit'], result['originBuild'], result['destinationBuild']), ('reported', '4.10', None))
        self.assertEqual(rank_routes(rows, 16, 2000, now=NOW, grids=((16, 2),)), [])
        self.assertEqual(rank_routes(rows, 16, 2000, now=NOW, destination_id='3'), [])

    def test_incomplete_grid_or_terminal_reports_do_not_claim_full_fit(self):
        small, medium = container_sizes('4, 8'), container_sizes('16')
        self.assertEqual(pack_cargo(8, ((8, 4),), small, medium), (0, None, 'incompatible'))
        self.assertEqual(pack_cargo(8, ((8, None),), small, small), (8, None, 'unverified'))
        self.assertEqual(pack_cargo(8, ((6, 4),), small, frozenset()), (4, 4, 'partial'))

    def test_capacity_budget_and_demand(self):
        rows=[market(1,price_buy=100,scu_buy=600),market(2,price_sell=150,scu_sell=320)]
        x=rank_routes(rows,512,20000,now=NOW,cost=1000)[0]
        self.assertEqual(x['quantity'],190)
        self.assertEqual(x['profit'],8500)
    def test_capacity(self):
        rows=[market(1,price_buy=100,scu_buy=600),market(2,price_sell=150,scu_sell=700)]
        self.assertEqual(rank_routes(rows,512,100000,now=NOW)[0]['quantity'],512)
    def test_unknown_and_stale(self):
        rows=[market(1,price_buy=100,scu_buy=600),market(2,price_sell=150)]
        self.assertEqual(rank_routes(rows,512,100000,now=NOW),[])
        rows[1]['scu_sell']=600
        rows[1]['date_modified']=NOW-49*3600
        self.assertEqual(rank_routes(rows,512,100000,now=NOW),[])
    def test_same_terminal(self):
        rows=[market(1,price_buy=100,scu_buy=600,price_sell=150,scu_sell=600)]
        self.assertEqual(rank_routes(rows,512,100000,now=NOW),[])
    def test_invalid_inputs(self):
        for capacity in ('NaN','Infinity','-1','0'):
            with self.assertRaises(ValueError):
                rank_routes([],capacity,100000,now=NOW)
        with self.assertRaises(ValueError):
            rank_routes([],512,100000,objective='hour',now=NOW)
    def test_hourly(self):
        rows=[market(1,price_buy=100,scu_buy=600),market(2,price_sell=150,scu_sell=700)]
        self.assertEqual(rank_routes(rows,512,100000,objective='hour',minutes=30,now=NOW)[0]['hourly'],51200)
    def test_filters_terminal_names_and_out_of_stock_reports(self):
        rows = [
            market('Shubin', price_buy=100, scu_buy=100, status_buy=1),
            market('Shubin East', price_buy=110, scu_buy=100, status_buy=2),
            market('New Babbage', price_sell=150, scu_sell=70),
            market('Lorville', price_sell=200, scu_sell=100),
        ]
        routes = rank_routes(rows, 512, 100000, origin=' SHUBIN ', destination='babbage', now=NOW)
        self.assertEqual([(row['origin'], row['destination'], row['quantity']) for row in routes],
                         [('Shubin East', 'New Babbage', 70)])
    def test_future_report_and_stock_without_demand_do_not_qualify(self):
        rows = [market(1, price_buy=100, scu_buy=600), market(2, price_sell=150, scu_sell_stock=700)]
        self.assertEqual(rank_routes(rows, 512, 100000, now=NOW), [])
        rows[1].update(scu_sell=700, date_modified=NOW+60)
        self.assertEqual(rank_routes(rows, 512, 100000, now=NOW), [])
