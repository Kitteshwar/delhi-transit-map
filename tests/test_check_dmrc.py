"""Offline tests for check_dmrc.py. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from check_dmrc import day_type, model_next, network_changes, probes  # noqa: E402

NET = {"lines": [{"code": "LN8", "dmrc_termini": ["BOTANICAL GARDEN", "KRISHNA PARK EXTENSION"], "patterns": [["BCGN", "KPEN"]]},
                 {"code": "AQUA", "operator": "NMRC", "dmrc_termini": [], "patterns": [["AQ01", "AQ02"]]}],
       "stations": {"BCGN": {"name": "BOTANICAL GARDEN"}, "KPEN": {"name": "KRISHNA PARK EXTENSION"},
                    "AQ01": {"name": "Noida Sector 51"}, "AQ02": {"name": "Noida Sector 50"}}}
LINE = lambda code, a, b, shown=True: {"line_code": code, "name": code, "start_station": a, "end_station": b, "show_in_frontend": shown}
STATION = lambda code: {"station_code": code, "station_name": code.title()}


class NetworkTest(unittest.TestCase):
    def test_nothing_changed(self):
        self.assertEqual(network_changes(NET, [LINE("LN8", "BOTANICAL GARDEN", "KRISHNA PARK EXTENSION"), LINE("LN12", "A", "B", False)],
                                         [STATION("BCGN"), STATION("KPEN")], lambda c: True), [])

    def test_a_section_opening_moves_a_terminus_and_adds_stations(self):
        out = network_changes(NET, [LINE("LN8", "BOTANICAL GARDEN", "R.K. ASHRAM MARG")],
                              [STATION("BCGN"), STATION("KPEN"), STATION("RKAM"), STATION("DEPOT")], lambda c: c != "DEPOT")
        self.assertEqual(out, ["LN8 now runs BOTANICAL GARDEN to R.K. ASHRAM MARG (was BOTANICAL GARDEN to KRISHNA PARK EXTENSION)",
                               "new station RKAM (Rkam)"])

    def test_new_and_gone_lines_and_stations_but_not_another_operators(self):
        out = network_changes(NET, [LINE("LN13", "AEROCITY", "TUGHLAKABAD")], [STATION("BCGN")], lambda c: True)
        self.assertEqual(out, ["new line LN13 (LN13): AEROCITY to TUGHLAKABAD", "line LN8 is no longer on DMRC's list",
                               "station KPEN (KRISHNA PARK EXTENSION) is no longer on DMRC's list"])


class DriftTest(unittest.TestCase):
    def test_probes_spread_from_the_first_stop_to_the_last_but_one(self):
        self.assertEqual(probes(21), [0, 5, 10, 14, 19])
        self.assertEqual(probes(3), [0, 1])

    def test_the_next_train_leaves_after_t_and_calls_there(self):
        off = [0, 100, 200, 300]
        self.assertEqual(model_next([1000, 1600], None, off, 1, 1100), 1700)  # 1100 itself has left, as the planner answers
        self.assertEqual(model_next([1000, 1600], [[2, 3], [0, 3]], off, 1, 1000), 1700)  # the first starts part way, past stop 1
        self.assertIsNone(model_next([1000], None, off, 2, 1300))

    def test_day_types(self):
        self.assertEqual([day_type(date(2026, 12, d)) for d in (4, 5, 6)], ["weekday", "saturday", "sunday"])


if __name__ == "__main__":
    unittest.main()
