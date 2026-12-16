from control import decide
import unittest

class Safety(unittest.TestCase):
    def run_gate(self,**kw):
        args=dict(stage=5,hours=168,samples=1000,windows=[(0,1,0),(900,1,0)],regression=False,complete=True,ux=True,saving=True)
        return decide(**{**args,**kw})
    def test_advance(self):
        self.assertEqual(self.run_gate(),'advance')
        self.assertEqual(self.run_gate(stage=50,hours=24),'advance')
    def test_hold(self):
        for kw in [dict(complete=False),dict(samples=999),dict(hours=167),dict(ux=False),dict(saving=False),dict(stage=100),dict(stage=25,hours=23)]:
            self.assertEqual(self.run_gate(**kw),'hold')
    def test_regression(self):
        self.assertEqual(self.run_gate(regression=True,hours=0),'rollback')
        self.assertEqual(self.run_gate(windows=[(0,1.06,0),(900,1.06,0)]),'rollback')
        self.assertEqual(self.run_gate(windows=[(0,1,.001),(900,1,.001)]),'rollback')
        self.assertNotEqual(self.run_gate(windows=[(0,1.06,0),(1800,1.06,0)]),'rollback')
