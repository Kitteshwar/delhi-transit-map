"""Offline tests for fetch_dmrc_fares.py. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_dmrc_fares import table  # noqa: E402


class TableTest(unittest.TestCase):
    def test_one_fare_a_pair_and_none_for_a_zero(self):
        self.assertEqual(table({("NDI", "APOT"): [64, 64], ("S55", "PH1"): [0, 0]}), {"NDI APOT": 64})

    def test_a_fare_that_changes_with_the_day_is_refused(self):
        with self.assertRaises(ValueError):
            table({("A", "B"): [21, 11]})


if __name__ == "__main__":
    unittest.main()
