"""Offline tests for fetch_osm_walks.py. Run: python3 -m unittest discover -s tests"""
import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_osm_walks import off_street, shortest  # noqa: E402

K = 6371008.8 * math.pi / 180
at = lambda east, north: (28.6 + north / K, 77.2 + east / (K * math.cos(math.radians(28.6))))
way = lambda wid, *nodes: {"id": wid, "nodes": [n for n, _ in nodes], "geometry": [{"lat": p[0], "lon": p[1]} for _, p in nodes]}


class WalkTest(unittest.TestCase):
    def test_only_ways_off_the_street(self):
        self.assertTrue(off_street({"highway": "footway", "bridge": "yes"}))
        self.assertTrue(off_street({"highway": "steps"}))
        self.assertTrue(off_street({"highway": "footway", "public_transport": "platform"}))
        self.assertFalse(off_street({"highway": "footway", "footway": "sidewalk"}))
        self.assertFalse(off_street({"highway": "footway", "covered": "no"}))

    def test_the_shortest_way_over_joined_ways_from_near_one_station_to_near_the_other(self):
        a, b = at(0, 0), at(600, 0)
        bridge = [way(1, (1, at(50, 10)), (2, at(300, 40))), way(2, (2, at(300, 40)), (3, at(550, 10)))]
        detour = [way(3, (1, at(50, 10)), (4, at(300, 400))), way(4, (4, at(300, 400)), (3, at(550, 10)))]
        metres, path, ids = shortest(bridge + detour, a, b)
        self.assertEqual(ids, [1, 2])
        self.assertEqual(len(path), 3)
        self.assertAlmostEqual(path[0][0], at(50, 10)[0])
        self.assertAlmostEqual(metres, 2 * math.hypot(50, 10) + 2 * math.hypot(250, 30), delta=1)
        self.assertIsNone(shortest(bridge[:1], a, b))  # does not reach the other station
        self.assertIsNone(shortest(bridge, a, at(2000, 0)))


if __name__ == "__main__":
    unittest.main()
