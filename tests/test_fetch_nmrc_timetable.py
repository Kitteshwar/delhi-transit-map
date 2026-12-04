"""Offline tests for fetch_nmrc_timetable.py. Run: python3 -m unittest discover -s tests"""
import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_nmrc_timetable import clock, hindi_label, hop_seconds, in_order, parse, starts, station_key, timetable  # noqa: E402

ROW = lambda name, *t: "<tr><td class='x'>" + name + "</td>" + "".join(f"<td>{c}</td>" for c in t) + "</tr>"
# Four stations as NMRC's page lays them out (its real first rows, a train starting at C, and the last train past midnight)
PAGE = ("<table><caption>First &amp; Last</caption><thead><tr><th>First Train (Monday - Saturday)</th></tr></thead><tbody>"
        "<!--<tr><td>a</td><td>b</td><td>c</td><td>d</td><td>e</td><td>f</td><td>g</td></tr>-->"
        + ROW("Noida Sector 51", "6:00", "-", "8:00", "-", "23:55:00", "-")
        + ROW("Noida Sector 50", "6:02", "6:25", "8:02", "8:25", "23:56:55", "22:51:08")
        + ROW("C", "6:00", "6:23", "8:04", "8:23", "23:58:45", "22:49:20")
        + ROW("Depot Station", "-", "6:00", "-", "8:00", "-", "22:47:30")
        + "</tbody></table><table><thead><tr><th>No. of Stations Travelled</th></tr></thead><tbody>"
        "<tr><th>For 01 Station</th><td><i></i>10</td><td><i></i>10</td></tr>"
        "<tr><th>From 03 Stations to 06 Stations</th><td>20</td><td>15</td></tr>"
        "<tr><th>For 17 Stations or Above</th><td>50</td><td>40</td></tr></tbody></table>")


class NmrcTest(unittest.TestCase):
    def test_the_page_gives_stations_in_order_and_fare_slabs(self):
        rows, slabs = parse(PAGE)
        self.assertEqual([n for n, _ in rows], ["Noida Sector 51", "Noida Sector 50", "C", "Depot Station"])
        self.assertEqual(rows[1][1], [6 * 3600 + 120, 6 * 3600 + 1500, 8 * 3600 + 120, 8 * 3600 + 1500, clock("23:56:55"), clock("22:51:08")])
        self.assertEqual(rows[3][1][0], None)
        self.assertEqual(slabs, [[1, 10, 10], [6, 20, 15], [math.inf, 50, 40]])
        with self.assertRaises(ValueError):
            parse("<table>First Train<tbody></tbody></table><table>Stations Travelled<tbody></tbody></table>")

    def test_times_past_midnight_come_after(self):
        self.assertEqual(in_order([clock("23:59:42"), None, clock("00:02:07")]), [86382, None, 86400 + 127])

    def test_hops_are_the_last_trains_gaps_averaged_where_both_ways_are_given(self):
        rows, _ = parse(PAGE)
        down, up = [t[4] for _, t in rows], [t[5] for _, t in rows]
        # 51->50 only towards the Depot (115 s), 50->C both (110 and 108), C->Depot only towards 51 (110)
        self.assertEqual(hop_seconds(down, up), [115, 109, 110])

    def test_a_first_train_too_early_to_have_come_from_the_end_starts_there(self):
        self.assertEqual(starts([21600, 21720, 21600, None], [0, 115, 224, 334]), [(2, 21600)])
        self.assertEqual(starts([21600, 21720, 21830], [0, 115, 224]), [])

    def test_the_timetable_runs_each_way_at_the_headways_with_its_part_way_starts(self):
        rows, _ = parse(PAGE)
        off = [0, 115, 224, 334]
        e = timetable(rows, off)
        self.assertEqual(e["run_seconds"], 334)
        wk = e["weekday"]
        self.assertEqual(wk["forward"][:3], ["05:56:16", "06:00:00", "06:10:00"])  # C's own 06:00 train, run back to the first stop
        self.assertEqual(wk["forward_stops"][:2], [[2, 3], [0, 3]])
        self.assertEqual(wk["forward"][-1], "23:55:00")
        self.assertEqual(wk["reverse"][0], "06:00:00")
        self.assertNotIn("reverse_stops", wk)
        self.assertEqual(e["sunday"]["forward"][:2], ["08:00:00", "08:15:00"])  # C's 08:04 is the 08:00 from Sector 51; 15 min at weekends
        self.assertNotIn("forward_stops", e["sunday"])
        self.assertEqual(wk["forward"][wk["forward"].index("08:00:00") + 1], "08:06:35")  # the peak
        self.assertEqual(wk["forward"][wk["forward"].index("20:02:05") + 1], "20:12:05")  # off peak from 20:00


    def test_wikidata_names_match_nmrcs_and_lose_their_metro_station(self):
        self.assertEqual(station_key("Noida Sector 51 metro station"), station_key("Noida Sector 51"))
        self.assertEqual(station_key("Rainbow metro station"), station_key("Noida Sector 50"))
        self.assertEqual(station_key("Depot metro station"), station_key("Depot Station"))
        self.assertEqual(station_key("DELTA 1 metro station"), station_key("DELTA 1"))
        self.assertEqual(hindi_label("परी चौक मेट्रो स्टेशन"), "परी चौक")
        self.assertEqual(hindi_label("डिपो स्टेशन मेट्रो स्टेशन (नोएडा)"), "डिपो")
        self.assertEqual(hindi_label("नोएडा सेक्टर ५१"), "नोएडा सेक्टर 51")


if __name__ == "__main__":
    unittest.main()
