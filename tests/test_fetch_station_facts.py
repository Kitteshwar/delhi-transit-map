"""Offline tests for fetch_station_facts.py. Run: python3 -m unittest discover -s tests"""
import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_station_facts import depth_m, field, platform_kind, platforms  # noqa: E402

LINES = {"LN2": ("yellow",), "LN3": ("blue",), "LN10": ("airport", "orange")}


class InfoboxTest(unittest.TestCase):
    def test_fields_and_depths(self):
        text = "{{Infobox station\n| structure = Underground\n| depth                 = {{cvt|29|m}}\n| levels = \n| tracks = 4\n}}"
        self.assertEqual(field(text, "structure"), "Underground")
        self.assertEqual(depth_m(field(text, "depth")), 29)
        self.assertEqual(field(text, "levels"), "")  # empty: not the next line's field
        self.assertEqual(depth_m("18 m (59 ft)"), 18)
        self.assertIsNone(depth_m("3"))
        self.assertIsNone(depth_m("{{cvt|250|m}}"))  # not a station depth

    def test_platform_types_per_line_or_for_all(self):
        rck = ("{{ubl|[[Island platform]] (Yellow Line)|Platform-1 \u2192 x|[[Side platform]] (Blue Line)|Platform-3 \u2192 y}}")
        self.assertEqual(platforms(rck, LINES), {"LN2": "island", "LN3": "side"})
        self.assertEqual(platforms("[[Side platform]]<br />Platform-1 \u2192 Train Terminates Here", LINES), {"*": "side"})
        self.assertEqual(platforms("[[Island platform|Island]] (Airport Express)", LINES), {"LN10": "island"})
        self.assertEqual(platforms("[[Island platform]] and [[Side platform]]", LINES), {})  # which is which is not said
        self.assertEqual(platforms("2", LINES), {})


class PlatformKindTest(unittest.TestCase):
    # A track running north from (28.6, 77.2); the other direction's track `east` metres east of it.
    K = 6371008.8 * math.pi / 180

    def at(self, east, north):
        return 28.6 + north / self.K, 77.2 + east / (self.K * math.cos(math.radians(28.6)))

    def line(self, east):
        return [self.at(east, -80), self.at(east, 80)]

    def kind(self, east, plats):
        return platform_kind([self.at(0, -500), self.at(0, 500)], [0.0, 1000.0], 500, self.at(east, 0), plats)

    def test_between_the_tracks_is_an_island(self):
        self.assertEqual(self.kind(6, [self.line(3)]), "island")
        self.assertEqual(self.kind(-6, [self.line(-3)]), "island")

    def test_one_beside_each_track_is_side_platforms(self):
        self.assertEqual(self.kind(6, [self.line(-3.5), self.line(9.5)]), "side")
        self.assertEqual(self.kind(0, [self.line(-4), self.line(4)]), "side")  # both tracks drawn as one line

    def test_what_does_not_fit_the_tracks_says_nothing(self):
        self.assertIsNone(self.kind(6, [self.line(-3.5)]))  # the other track's may be an island's far side
        self.assertIsNone(self.kind(6, [self.line(-3.5), self.line(9.5), self.line(20)]))  # schematic, or another line's
        box = [self.at(-4, -80), self.at(10, -80), self.at(10, 80), self.at(-4, 80), self.at(-4, -80)]
        self.assertIsNone(self.kind(6, [box]))  # over both tracks
        self.assertIsNone(self.kind(6, [[self.at(3, 300), self.at(3, 400)]]))  # another station's
        self.assertIsNone(self.kind(0, [self.line(4)]))


if __name__ == "__main__":
    unittest.main()
