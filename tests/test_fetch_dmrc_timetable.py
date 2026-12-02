"""Offline tests for fetch_dmrc_timetable.py. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from datetime import date  # noqa: E402

from fetch_dmrc_timetable import day_dates, merge, next_train, next_weekday, probe, trips, walk  # noqa: E402

leg = lambda at, line="Yellow Line": {"route": [{"line": line, "new_start_time": at}]}


class TimetableTest(unittest.TestCase):
    def test_the_next_train_is_a_one_leg_trip_on_the_line(self):
        self.assertEqual(next_train(leg("05:00:03"), "Yellow Line"), 18003)
        self.assertEqual(next_train(leg("06:12:32.500000"), "Yellow Line"), 22352)
        self.assertEqual(next_train(leg("1900-01-01T00:04:10"), "Yellow Line"), 86400 + 250)
        self.assertIsNone(next_train(leg("05:00:03", "Blue Line"), "Yellow Line"))
        self.assertIsNone(next_train(leg(None), "Yellow Line"))
        self.assertIsNone(next_train({"route": [leg("05:00:00")["route"][0]] * 2}, "Yellow Line"))
        self.assertIsNone(next_train(RuntimeError("down"), "Yellow Line"))

    def test_a_day_is_asked_one_second_after_each_train_until_there_are_none(self):
        asked, answers = [], iter(["06:00:00", "06:10:00", "06:20:00", None])
        self.assertEqual(walk(lambda t: asked.append(t) or leg(next(answers)), "Yellow Line"), [21600, 22200, 22800])
        self.assertEqual(asked, [4 * 3600, 21601, 22201, 22801])

    def test_tomorrows_first_train_ends_the_day(self):
        answers = iter(["23:30:00", "05:00:00"])
        self.assertEqual(walk(lambda t: leg(next(answers)), "Yellow Line"), [84600])


    def test_a_train_starting_part_way_is_added_run_back_to_the_terminal(self):
        # terminal trains pass the middle 600 s on; the one there at 1950 started part way
        self.assertEqual(merge([1000, 2000], [1610, 1950, 2580], 600), [1000, 1340, 2000])  # the offset corrected by the median gap, 10 s
        # our hop sums 150 s short of DMRC's: still matched, the part-way train still found
        self.assertEqual(merge([1000, 2000, 3000], [1750, 2100, 2750, 3750], 600), [1000, 1350, 2000, 3000])



class TripsTest(unittest.TestCase):
    """A planner over a made-up line of 9 stops, 100 s apart on the hop times and 110 s in DMRC's
    timetable, with trains every 300 s from the first stop, others from stop 3, and some ending at 6."""
    N, REAL = 9, [110 * i for i in range(9)]
    TRAINS = ([(1000 + 300 * k, 0, 8) for k in range(10)] + [(1150 + 300 * k, 3, 8) for k in range(8)]
              + [(4000, 0, 6), (4150, 3, 6)])

    def planner(self):
        trains, real = self.TRAINS, self.REAL
        dep = lambda T, j: T + real[j]
        clock = lambda x: f"{x // 3600:02d}:{x % 3600 // 60:02d}:{x % 60:02d}"

        def leg(a, b, t):  # the next train at or after t that calls at a and goes on to b
            ok = sorted((dep(T, a), T) for T, s, e in trains if s <= a and b <= e and dep(T, a) >= t)
            return ok and {"new_start_time": clock(ok[0][0]), "new_end_time": clock(dep(ok[0][1], b) - 20)} or None
        departures = lambda j: sorted(dep(T, j) for T, s, e in trains if s <= j < e)
        return departures, leg

    def test_each_train_is_found_with_its_first_and_last_stop(self):
        departures, leg = self.planner()
        found = trips(self.N, [100 * i for i in range(self.N)], departures, leg)
        self.assertEqual(sorted((s, e) for _, s, e in found), sorted((s, e) for _, s, e in self.TRAINS))
        self.assertIn((1000, 0, 8), found)
        # a train first seen at the middle stop (4) leaves it at DMRC's time there
        self.assertIn((1150 + 110 * 4 - 100 * 4, 3, 8), found)


    def test_each_day_type_on_its_own_date(self):
        self.assertEqual(day_dates("2026-12-03"), {"weekday": "2026-12-03", "saturday": "2026-12-05", "sunday": "2026-12-06"})
        with self.assertRaises(ValueError):
            day_dates("2026-12-05")
        self.assertEqual(next_weekday(date(2026, 12, 4)), "2026-12-07")  # Friday: next is Monday
        self.assertEqual(next_weekday(date(2026, 12, 2)), "2026-12-03")

    def test_a_probe_takes_the_first_trains_and_the_next_from_ten_and_six(self):
        times = {14400: "06:50:00", 24601: "07:05:55", 36000: "10:04:13", 36254: "10:17:03", 37024: "10:29:53",
                 64800: "18:02:00", 64921: "18:12:00", 65521: "18:22:00"}
        self.assertEqual(probe(lambda t: leg(times.get(t)), "Yellow Line"),
                         [24600, 25555, 36253, 37023, 37793, 64920, 65520, 66120])


if __name__ == "__main__":
    unittest.main()
