"""Offline tests for fetch_dmrc_timetable.py. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_dmrc_timetable import merge, next_train, walk  # noqa: E402

leg = lambda at, line="Yellow Line": {"route": [{"line": line, "new_start_time": at}]}


class TimetableTest(unittest.TestCase):
    def test_the_next_train_is_a_one_leg_trip_on_the_line(self):
        self.assertEqual(next_train(leg("05:00:03"), "Yellow Line"), 18003)
        self.assertEqual(next_train(leg("06:12:32.500000"), "Yellow Line"), 22352)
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


if __name__ == "__main__":
    unittest.main()
