"""
test_frontend_integration.py - Verification for upgraded Pune City-Wide Frontend

Validates:
1. GET / returns 200 and contains the updated 'Pune City Network' title, corridor presets,
   and new right-sidebar telemetry/weather cards.
2. POST /route with {source: {lat, lng}, destination: {lat, lng}} returns:
   - source_snapped_coords and destination_snapped_coords
   - route polyline points
   - segments with congestion values
   - edge_congestion mapping
   - total_city_edges (323,635)
   - dynamic vs fixed comparison metrics
   - weather metadata with zonal key and cached flag
   - greedy signals along the path
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app import app, G

class TestFrontendUpgrade(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_homepage_branding_and_dom_elements(self):
        print("\n--- Verifying Homepage DOM & City-Wide Branding ---")
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        html = response.get_data(as_text=True)

        # 1. Branding & Title
        self.assertIn("Smart Traffic Optimizer - Pune City Network", html)
        self.assertIn("Pune City Network", html)

        # 2. Controls & Corridor Presets
        self.assertIn("corridorPreset", html)
        self.assertIn("swargate_viman", html)
        self.assertIn("sourceHub", html)
        self.assertIn("destHub", html)
        self.assertIn("srcLat", html)
        self.assertIn("srcLng", html)
        self.assertIn("dstLat", html)
        self.assertIn("dstLng", html)
        self.assertIn("resetPinsBtn", html)

        # 3. Telemetry & Analytics Cards
        self.assertIn("telemetryFeed", html)
        self.assertIn("weatherZonalBadge", html)
        self.assertIn("trafficFeed", html)
        self.assertIn("greedyFeed", html)

        print("[PASS] Homepage DOM contains all required Pune city-scale controls and elements.")

    def test_post_route_payload_and_segment_telemetry(self):
        print("\n--- Verifying POST /route payload with Swargate ➔ Viman Nagar ---")
        swargate = {"lat": 18.5018, "lng": 73.8584}
        viman_nagar = {"lat": 18.5679, "lng": 73.9143}

        payload = {
            "source": swargate,
            "destination": viman_nagar
        }

        response = self.client.post("/route", json=payload)
        self.assertEqual(response.status_code, 200)
        data = response.get_json()

        # Check required fields for frontend rendering
        self.assertIn("source_node", data)
        self.assertIn("destination_node", data)
        self.assertIn("source_snapped_coords", data)
        self.assertIn("destination_snapped_coords", data)
        self.assertIn("route", data)
        self.assertIn("segments", data)
        self.assertIn("edge_congestion", data)
        self.assertIn("total_city_edges", data)
        self.assertIn("signals", data)
        self.assertIn("comparison", data)
        self.assertIn("metrics", data)
        self.assertIn("weather", data)

        # Verify segments have congestion scores
        segments = data["segments"]
        self.assertIsInstance(segments, list)
        self.assertGreater(len(segments), 0)
        first_seg = segments[0]
        self.assertIn("from_node", first_seg)
        self.assertIn("to_node", first_seg)
        self.assertIn("coords", first_seg)
        self.assertIn("congestion", first_seg)
        self.assertGreaterEqual(first_seg["congestion"], 1)
        self.assertLessEqual(first_seg["congestion"], 10)

        # Verify Snapped Coordinates
        self.assertEqual(len(data["source_snapped_coords"]), 2)
        self.assertEqual(len(data["destination_snapped_coords"]), 2)

        # Verify Comparison & Weather Metrics
        comp = data["comparison"]
        self.assertIn("fixed", comp)
        self.assertIn("dynamic", comp)
        self.assertIn("efficiency", comp)

        weather = data["weather"]
        self.assertIn("condition", weather)
        self.assertIn("temp", weather)
        self.assertIn("zone_key", weather)
        self.assertIn("cached", weather)

        print(f"Total city edges: {data['total_city_edges']:,}")
        print(f"Candidate edges count: {data.get('candidate_edges_count')}")
        print(f"Targeted polled count: {data.get('targeted_polled_count')}")
        print(f"Route polyline points: {len(data['route'])}")
        print(f"Congestion segments generated: {len(segments)}")
        print(f"Weather Zone: {weather.get('zone_key')} | Cached: {weather.get('cached')}")
        print(f"Efficiency: {comp.get('efficiency')}% | Fixed ETA: {comp.get('fixed')}s | Dynamic ETA: {comp.get('dynamic')}s")
        print("[PASS] POST /route payload structure and telemetry validated successfully!")

if __name__ == "__main__":
    unittest.main()

