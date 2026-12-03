"""Offline tests for the topology logic; no network. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from extract_dmrc_network import (change_minutes, hms_to_seconds, hop_pairs, interchanges,  # noqa: E402
                                  line_edges, loop_closure, patterns_from_edges, segment_seconds, span_around,
                                  station_details)


def station(code, line_id, prev, nxt, line_name="Line 5"):
    """A station detail record in DMRC's shape, with one prev/next entry."""
    entry = {"line_id": line_id,
             "prev_station": {"station_code": prev} if prev else None,
             "next_station": {"station_code": nxt} if nxt else None}
    return {"station_code": code, "prev_next_stations": [{line_name: [entry]}]}


class TopologyTest(unittest.TestCase):
    def test_linear_line_is_one_pattern_from_the_terminal_without_prev(self):
        stations = {c: station(c, 2, p, n) for c, p, n in [("A", None, "B"), ("B", "A", "C"), ("C", "B", None)]}
        self.assertEqual(patterns_from_edges(line_edges(stations, 2)), [["A", "B", "C"]])

    def test_green_line_branch_gives_two_patterns_and_hops_are_not_duplicated(self):
        # Kirti Nagar -> Satguru Ram Singh Marg -> Ashok Park Main <- Inderlok; trunk continues to Punjabi Bagh.
        edges = {("KNR", "SRSM"), ("SRSM", "APMN"), ("ILOK", "APMN"), ("APMN", "PBGA")}
        patterns = patterns_from_edges(edges)
        self.assertEqual(patterns, [["ILOK", "APMN", "PBGA"], ["KNR", "SRSM", "APMN", "PBGA"]])
        self.assertEqual(hop_pairs(patterns), [("ILOK", "APMN"), ("APMN", "PBGA"), ("KNR", "SRSM"), ("SRSM", "APMN")])

    def test_cycle_without_terminals_is_walked_once_and_ends_where_it_started(self):
        self.assertEqual(patterns_from_edges({("A", "B"), ("B", "C"), ("C", "A")}), [["A", "B", "C", "A"]])

    def test_a_tail_that_runs_into_a_loop_ends_on_the_station_it_returns_to(self):
        edges = {("S55", "SKRP"), ("SKRP", "DL2"), ("DL2", "BEL"), ("BEL", "DL3"), ("DL3", "DL2")}
        patterns = patterns_from_edges(edges)
        self.assertEqual(patterns, [["S55", "SKRP", "DL2", "BEL", "DL3", "DL2"]])
        self.assertEqual(hop_pairs(patterns)[-1], ("DL3", "DL2"))

    def test_edges_come_only_from_the_requested_line_and_skip_null_neighbours(self):
        x = {"station_code": "X", "prev_next_stations": [
            {"Line 1": [{"line_id": 1, "prev_station": None, "next_station": {"station_code": "Y"}}]},
            {"Line 2": [{"line_id": 2, "prev_station": {"station_code": "P"}, "next_station": None}]}]}
        self.assertEqual(line_edges({"X": x}, 1), {("X", "Y")})
        self.assertEqual(line_edges({"X": x}, 2), {("P", "X")})
        self.assertEqual(line_edges({"X": x}, 3), set())

    def test_neighbours_declaring_the_same_edge_collapse_to_one(self):
        stations = {"A": station("A", 7, None, "B"), "B": station("B", 7, "A", None)}
        self.assertEqual(line_edges(stations, 7), {("A", "B")})


class SpanTest(unittest.TestCase):
    def test_span_encloses_an_interior_pair_and_refuses_pairs_at_the_ends(self):
        patterns = [["KKDC", "KKDA", "AVIT", "IPEX", "MDPR"]]
        self.assertEqual(span_around(patterns, "KKDA", "AVIT"), ("KKDC", "IPEX"))
        self.assertIsNone(span_around(patterns, "KKDC", "KKDA"))   # nothing before KKDC
        self.assertIsNone(span_around(patterns, "IPEX", "MDPR"))   # nothing after MDPR
        self.assertIsNone(span_around(patterns, "AVIT", "KKDA"))   # not in this direction
        self.assertIsNone(span_around(patterns, "ZZZ", "AVIT"))


class LoopClosureTest(unittest.TestCase):
    pattern = ["S55", "SKRP", "DL2", "BEL", "MAL", "DL3"]

    def answer(self, *codes, line="RMGL"):
        return {"route": [{"line": line, "map-path": [f"{a}-{b}" for a, b in zip(codes, codes[1:])]}]}

    def test_first_step_to_an_earlier_stop_closes_the_loop_there(self):
        self.assertEqual(loop_closure(self.answer("DL3", "DL2", "SKRP", "S55"), "RMGL", self.pattern), "DL2")

    def test_ring_closing_on_the_first_stop(self):
        self.assertEqual(loop_closure(self.answer("DL3", "S55"), "RMGL", self.pattern), "S55")

    def test_going_back_the_way_it_came_is_not_a_loop(self):
        self.assertIsNone(loop_closure(self.answer("DL3", "MAL", "BEL", "DL2"), "RMGL", self.pattern))

    def test_other_line_or_empty_path_is_not_a_loop(self):
        self.assertIsNone(loop_closure(self.answer("DL3", "DL2", line="Yellow Line"), "RMGL", self.pattern))
        self.assertIsNone(loop_closure({"route": [{"line": "RMGL", "map-path": []}]}, "RMGL", self.pattern))
        self.assertIsNone(loop_closure({"route": []}, "RMGL", self.pattern))


class PlannerParsingTest(unittest.TestCase):
    def test_single_segment_on_the_right_line_with_the_expected_stop_count(self):
        ans = {"total_time": "0:02:13", "route": [{"line": "Yellow Line", "path": [{"name": "A"}, {"name": "B"}]}]}
        self.assertEqual(segment_seconds(ans, "Yellow Line", 2), 133)
        self.assertIsNone(segment_seconds(ans, "Blue Line", 2))
        self.assertIsNone(segment_seconds(ans, "Yellow Line", 3))

    def test_multi_segment_or_multi_stop_answers_are_rejected(self):
        two_segments = {"total_time": "0:10:00", "route": [
            {"line": "Yellow Line", "path": [{}, {}]}, {"line": "Blue Line", "path": [{}, {}]}]}
        three_stops = {"total_time": "0:06:44", "route": [{"line": "RMGL", "path": [{}, {}, {}]}]}
        self.assertIsNone(segment_seconds(two_segments, "Yellow Line", 2))
        self.assertIsNone(segment_seconds(three_stops, "RMGL", 2))
        self.assertIsNone(segment_seconds({"message": "Service Unavailable"}, "RMGL", 2))

    def test_hms(self):
        self.assertEqual(hms_to_seconds("1:23:22"), 5002)
        self.assertEqual(hms_to_seconds("0:00:00"), 0)


def leg(line, path, minutes=0, time="0:02:00"):
    return {"line": line, "map-path": path, "station_interchange_time": minutes, "path_time": time}


class InterchangeTest(unittest.TestCase):
    FOB = {"route": [leg("Orange Line", ["SJSU-DKV"]), leg("FOB", ["DKV-DDSC"], 5.0, "0:15:00"),
                     leg("Pink Line", ["DDSC-SVMB"], 5.0)]}

    def test_the_change_is_the_later_legs_interchange_times_and_any_walk_between(self):
        plain = {"route": [leg("Yellow Line", ["AHNR-AZU"]), leg("Pink Line", ["AZU-MKPR"], 10.0)]}
        self.assertEqual(change_minutes(plain, "AZU", "Yellow Line", "AZU", "Pink Line"), 10)
        self.assertEqual(change_minutes(self.FOB, "DKV", "Orange Line", "DDSC", "Pink Line"), 25)
        self.assertIsNone(change_minutes(plain, "INA", "Yellow Line", "INA", "Pink Line"))   # changed elsewhere
        self.assertIsNone(change_minutes(plain, "AZU", "Blue Line", "AZU", "Pink Line"))
        self.assertIsNone(change_minutes({"route": plain["route"][:1]}, "AZU", "Yellow Line", "AZU", "Pink Line"))

    def test_pairs_at_shared_stations_and_across_hidden_links_but_not_branches(self):
        back = {"route": [leg("Pink Line", ["SVMB-DDSC"]), leg("FOB", ["DDSC-DKV"], 5.0, "0:15:00"),
                          leg("Orange Line", ["DKV-SJSU"], 5.0)]}

        class Api:
            def get_many(self, paths):  # only the last trip tried changes over the bridge
                return [back if "/SVMB/SJSU/" in p else {"route": []} for p in paths]
        lines = [{"code": c, "color_name": n, "patterns": [p]} for c, n, p in [
            ("LN10", "Orange Line", ["SJSU", "DKV", "DACY"]), ("LN7", "Pink Line", ["DLIC", "DDSC", "SVMB"]),
            ("LN3", "Blue Line", ["A", "YB", "B"]), ("LN4", "Blue Line", ["YB", "C"])]]
        stations = {"DKV": {"lines": ["LN10", "LN12"]}, "DDSC": {"lines": ["LN7", "LN12"]}, "YB": {"lines": ["LN3", "LN4"]}}
        out, missing = interchanges(Api(), stations, lines, "2025-01-01")
        self.assertEqual(out, [{"from": "DDSC", "to": "DKV", "lines": ["LN7", "LN10"], "minutes": 25, "via": ["LN12"]}])
        self.assertEqual(missing, [])


class StationRecordTest(unittest.TestCase):
    def test_lifts_and_platforms(self):
        from extract_dmrc_network import station_record
        r = station_record({"station_name": "RAJIV CHOWK", "latitude": "28.63", "longitude": "77.21",
            "lifts": [{"lift_type": "Escalator ", "name": "Escalator 70", "description_location": "Concourse to Gate No. - 06", "status": True},
                      {"lift_type": "Lift", "name": "Lift No. 2", "description_location": "Platform No.2 to Paid concourse", "status": False}],
            "platforms": [{"platform_name": "Platform No. 3", "train_towards": {"station_code": "NECC"}, "train_towards_second": {"station_code": "VASI"}},
                           {"platform_name": "Platform No. 4", "train_towards": {"station_code": "DSTO"}, "train_towards_second": None}]})
        self.assertEqual(r["lifts"], {"Escalator": 1, "Lift": 1})
        self.assertEqual(r["lifts_down"], [{"name": "Lift No. 2", "where": "Platform No.2 to Paid concourse"}])
        self.assertEqual(r["platforms"], {"Platform No. 3": ["NECC", "VASI"], "Platform No. 4": ["DSTO"]})
        self.assertEqual(station_record({"station_name": "X"})["lifts"], {})


class DetailsTest(unittest.TestCase):
    def test_the_station_cards_extras_from_a_dmrc_detail(self):
        st = {  # shortened from DMRC's answer for Rajiv Chowk
            "mobile": "7290013649", "landline": " 8448088763 ",
            "gates": [{"gate_name": "Gate No. 8", "location": "Radial Road-3,  Panchkuian Road , A Block", "divyang_friendly": True, "status": "open"},
                      {"gate_name": "Gate No. 2", "location": " , PVR Plaza", "divyang_friendly": False, "status": "closed"}],
            "parkings": [{"provider": "Other Agencies Parking", "capacity_car": 1500, "capacity_motorcycle": 600, "capacity_cycle": 0,
                           "location": "Inner Circle Connaught Place"}],
            "stations_facilities": [{"kind": "Toilet", "detail_list": [{"facility_name": "Sulabh Toilet", "location_description": "Unpaid Concourse, D Block"}]},
                                     {"kind": "Shop/Office", "detail_list": [{"facility_name": "A shop"}]}],
            "nearby_places": [{"Emergency": {"Hospital": [{"icon-class": "x"}, {"name": "Lady Hardinge Medical College", "distance_from_metro": 1.1,
                                                          "estimated_walking_time_min": 12.0, "nearest_gate_name": ""}]}},
                              {"Shopping": {"Market": [{"name": "Palika Bazar", "distance_from_metro": 0.1, "estimated_walking_time_min": 2.0}]}}],
        }
        d = station_details(st)
        self.assertEqual(d["phones"], ["7290013649", "8448088763"])
        self.assertEqual(d["gates"], [{"name": "Gate No. 8", "where": "Radial Road-3, Panchkuian Road, A Block", "step_free": True, "open": True},
                                      {"name": "Gate No. 2", "where": "PVR Plaza", "step_free": False, "open": False}])
        self.assertEqual(d["parking"], [{"where": "Inner Circle Connaught Place", "by": "Other Agencies Parking", "cars": 1500, "bikes": 600, "cycles": 0}])
        self.assertEqual(d["facilities"], [{"kind": "Toilet", "name": "Sulabh Toilet", "where": "Unpaid Concourse, D Block"}])
        self.assertEqual([p["name"] for p in d["nearby"]], ["Palika Bazar", "Lady Hardinge Medical College"])  # nearest first
        self.assertEqual(station_details({})["nearby"], [])


if __name__ == "__main__":
    unittest.main()
