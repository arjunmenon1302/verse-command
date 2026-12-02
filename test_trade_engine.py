import unittest
from trade_engine import rank_routes

NOW = 2000000000
def market(terminal, **kw):
    return dict(id_commodity=1,id_terminal=terminal,commodity_name='Fixture',terminal_name=str(terminal),date_modified=NOW-60,**kw)

class TradeTests(unittest.TestCase):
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
