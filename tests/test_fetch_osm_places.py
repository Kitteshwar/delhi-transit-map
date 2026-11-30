"""Offline tests for fetch_osm_places.py. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_osm_places import RADIUS_M, assign  # noqa: E402

DEG = 1 / 111195  # degrees of latitude per metre


class AssignTest(unittest.TestCase):
    def test_places_go_to_the_nearest_station_within_reach(self):
        stops = [{"code": "RCK", "name": "RAJIV CHOWK", "osm_name": "Rajiv Chowk", "at": [77.0, 28.6]},
                 {"code": "BKR", "name": "BARAKHAMBA ROAD", "at": [77.0, 28.6 + 1000 * DEG]}]
        node = lambda north, **tags: {"lat": 28.6 + north * DEG, "lon": 77.0, "tags": tags}
        way = lambda north, **tags: {"center": {"lat": 28.6 + north * DEG, "lon": 77.0}, "tags": tags}
        out = assign([
            way(300, name="Connaught Place", alt_name="CP;Rajiv Chowk Market"),
            node(700, name="Somewhere"),                        # 300 m from Barakhamba Road
            node(-RADIUS_M - 10, name="Too far"),
            node(20, name="Rajiv Chowk"),                       # a station's name
            node(30, name="Barakhamba Road"),                   # another station's name, nearest Rajiv Chowk
            node(10, name="Metro gate", network="Delhi Metro"),
            node(-600, name="Connaught Place"),                 # same name, further from its station: dropped
            node(310, **{"name": "\u0915", "name:en": "Hindi named"}),
            node(5),                                            # no name
        ], stops)
        self.assertEqual([(p["name"], p["code"]) for p in out],
                         [("Connaught Place", "RCK"), ("Hindi named", "RCK"), ("Somewhere", "BKR")])
        cp = out[0]
        self.assertEqual(cp["alt"], ["CP", "Rajiv Chowk Market"])
        self.assertEqual(cp["m"], 300)
        self.assertAlmostEqual(cp["at"][1], 28.6 + 300 * DEG, places=5)


if __name__ == "__main__":
    unittest.main()
