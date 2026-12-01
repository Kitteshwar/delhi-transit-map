"""Offline tests for fetch_osm_turnbacks.py. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_osm_turnbacks import graph, plan_turn, snap, run  # noqa: E402
from fetch_osm_track import dist_m  # noqa: E402

DEG = 1 / 111195  # degrees of latitude per metre
K = DEG / 0.8778  # degrees of longitude per metre at 28.6 N


def way(*pts, first=1):
    """A way through (east, north) metres, its nodes numbered from `first`."""
    return {"nodes": list(range(first, first + len(pts))),
            "geometry": [{"lat": 28.6 + n * DEG, "lon": 77.0 + e * K} for e, n in pts]}


class PlanTest(unittest.TestCase):
    def setUp(self):
        # Two tracks 4 m apart running north to y = 600; a crossover from the east one at y = 400 back
        # to the west one at y = 350. A train comes north on the east, leaves south on the west.
        east = way((2, 0), (2, 200), (2, 400), (2, 600), first=1)
        west = way((-2, 600), (-2, 350), (-2, 200), (-2, 0), first=10)
        cross = {"nodes": [3, 20, 11], "geometry": east["geometry"][2:3] + [{"lat": 28.6 + 375 * DEG, "lon": 77.0}] + west["geometry"][1:2]}
        self.ways = [east, west, cross]

    def plan(self, ways, clear=180):
        at, adj = graph(ways)
        b = snap(at, adj, (28.6 + 100 * DEG, 77 - 2 * K), (28.6 + 90 * DEG, 77 - 2 * K), "B")
        a = snap(at, adj, (28.6 + 100 * DEG, 77 + 2 * K), (28.6 + 110 * DEG, 77 + 2 * K), "A", avoid=run(adj, "B", at, 300))
        return at, plan_turn(at, adj, (a[0], "A"), (b[0], "B"), clear)

    def test_out_past_the_crossover_a_train_length_clear_then_back_through_it(self):
        at, t = self.plan(self.ways)
        self.assertEqual(t["kind"], "reverse")
        out, back = t["legs"]
        R = out[-1]
        self.assertAlmostEqual((R[0] - 28.6) / DEG, 580, places=3)  # 180 m past the joint at y = 400
        self.assertEqual(back[0], R)
        self.assertEqual(back[-1], at["B"])
        self.assertIn(at[20], back)  # through the crossover
        self.assertEqual(t["skip"], 180)

    def test_no_room_past_the_joint_no_turn(self):
        _, t = self.plan(self.ways, clear=250)  # the tail ends 200 m past the joint
        self.assertIsNone(t)

    def test_a_loop_is_run_straight_round(self):
        # Instead of the crossover, the two track ends joined by a loop.
        import math
        loop = way(*[(2 * math.cos(math.radians(k * 22.5)), 600 + 2 * math.sin(math.radians(k * 22.5))) for k in range(9)], first=30)
        loop["nodes"][0], loop["nodes"][-1] = 4, 10
        at, t = self.plan(self.ways[:2] + [loop])
        self.assertEqual(t["kind"], "loop")
        self.assertEqual(t["legs"][0][:2], [1, "A"])  # from the node behind the train
        self.assertEqual(t["legs"][0][-1], "B")
        self.assertIn(34, t["legs"][0])

    def test_the_arriving_point_goes_on_its_own_track(self):
        at, adj = graph(self.ways)
        snap(at, adj, (28.6 + 100 * DEG, 77 - 2 * K), (28.6 + 90 * DEG, 77 - 2 * K), "B")
        # 1.5 m off the west track, 2.5 m off the east one: without avoid it would land on the west.
        a = snap(at, adj, (28.6 + 120 * DEG, 77 - 0.5 * K), (28.6 + 130 * DEG, 77 - 0.5 * K), "A", avoid=run(adj, "B", at, 300))
        self.assertEqual(a, (1, 2))
        self.assertAlmostEqual((at["A"][1] - 77) / K, 2, places=6)
        self.assertIsNone(snap(at, adj, (28.6 + 120 * DEG, 77 - 9 * K), (28.6 + 130 * DEG, 77), "C"))  # too far off


if __name__ == "__main__":
    unittest.main()
