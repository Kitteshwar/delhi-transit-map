"""Offline tests for fetch_station_facts.py. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_station_facts import depth_m, field, platforms  # noqa: E402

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


if __name__ == "__main__":
    unittest.main()
