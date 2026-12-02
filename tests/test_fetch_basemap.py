"""Offline tests for fetch_basemap.py. Run: python3 -m unittest discover -s tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fetch_basemap import layers  # noqa: E402


class BasemapTest(unittest.TestCase):
    def test_the_openmaptiles_layers_and_the_background_as_the_pages_own(self):
        style = {"layers": [{"id": "background", "type": "background"},
                            {"id": "ne2", "type": "raster", "source": "ne2_shaded"},
                            {"id": "water", "type": "fill", "source": "openmaptiles", "source-layer": "water"}]}
        self.assertEqual(layers(style), [{"id": "base-background", "type": "background"},
                                         {"id": "base-water", "type": "fill", "source": "ofm", "source-layer": "water"}])


if __name__ == "__main__":
    unittest.main()
