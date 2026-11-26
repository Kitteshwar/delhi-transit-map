"""Offline tests for fetch_osm_entrances.py. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_osm_entrances import RADIUS_M, assign  # noqa: E402

DEG = 1 / 111195  # degrees of latitude per metre


class AssignTest(unittest.TestCase):
    def test_each_entrance_goes_to_the_nearest_station_within_reach(self):
        stops = [{"code": "A", "at": [77.0, 28.6]}, {"code": "A", "at": [77.0, 28.6 + 5 * DEG]},
                 {"code": "B", "at": [77.0, 28.6 + 400 * DEG]}]
        node = lambda north, **tags: {"lat": 28.6 + north * DEG, "lon": 77.0, "tags": tags}
        out = assign([node(150, ref="2"), node(260), node(-RADIUS_M - 10), node(390, ref="1")], stops)
        self.assertEqual(sorted(out), ["A", "B"])
        self.assertEqual([e["ref"] for e in out["A"]], ["2"])
        self.assertEqual([e["ref"] for e in out["B"]], [None, "1"])  # 140 m from B, 255 from A
        self.assertAlmostEqual(out["A"][0]["at"][1], 28.6 + 150 * DEG)


if __name__ == "__main__":
    unittest.main()
