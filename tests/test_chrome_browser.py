"""
test_chrome_browser.py - Automated End-to-End Chrome Testing Script

Drives a real Chrome browser instance to test all UI components, backend routing,
and algorithmic visualizations on http://127.0.0.1:5000/
"""

import os
import sys
import time
import json
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait, Select
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.chrome.options import Options

def run_tests():
    print("=" * 70)
    print("STARTING CHROME BROWSER AUTOMATED TEST SUITE (http://127.0.0.1:5000/)")
    print("=" * 70)

    screenshot_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "screenshots")
    os.makedirs(screenshot_dir, exist_ok=True)

    chrome_options = Options()
    chrome_options.add_argument("--headless=new")
    chrome_options.add_argument("--window-size=1600,1050")
    chrome_options.add_argument("--disable-gpu")
    chrome_options.add_argument("--no-sandbox")
    chrome_options.add_argument("--disable-dev-shm-usage")
    chrome_options.set_capability("goog:loggingPrefs", {"browser": "ALL"})

    driver = webdriver.Chrome(options=chrome_options)
    wait = WebDriverWait(driver, 20)

    test_results = []

    def record_pass(step_name, details=""):
        print(f"  [PASS] {step_name} {details}")
        test_results.append((step_name, True, details))

    def record_fail(step_name, details=""):
        print(f"  [FAIL] {step_name} {details}")
        test_results.append((step_name, False, details))

    try:
        # STEP 1: Navigate to app
        print("\n--- STEP 1: Navigating to http://127.0.0.1:5000/ ---")
        driver.get("http://127.0.0.1:5000/")
        wait.until(EC.presence_of_element_located((By.ID, "map")))
        time.sleep(1)

        # Verify page title and header
        title = driver.title
        h2_text = driver.find_element(By.TAG_NAME, "h2").text
        subtitle = driver.find_element(By.CLASS_NAME, "subtitle").text

        print(f"Page Title: '{title}'")
        print(f"Header: '{h2_text}' | Subtitle: '{subtitle}'")

        assert "Smart Traffic Optimizer - Pune City Network" in title, f"Unexpected title: {title}"
        assert "Pune City Network" in subtitle, f"Unexpected subtitle: {subtitle}"
        record_pass("Step 1: Page Load & City-Wide Branding", f"Title: {title}")

        driver.save_screenshot(os.path.join(screenshot_dir, "01_initial_page.png"))

        # STEP 2: Verify Initial Preset & Inputs
        print("\n--- STEP 2: Verifying Default Corridor Inputs & Map Initialization ---")
        preset_dropdown = Select(driver.find_element(By.ID, "corridorPreset"))
        selected_preset = preset_dropdown.first_selected_option.get_attribute("value")

        src_lat = driver.find_element(By.ID, "srcLat").get_attribute("value")
        src_lng = driver.find_element(By.ID, "srcLng").get_attribute("value")
        dst_lat = driver.find_element(By.ID, "dstLat").get_attribute("value")
        dst_lng = driver.find_element(By.ID, "dstLng").get_attribute("value")

        print(f"Preset: '{selected_preset}' | Origin: ({src_lat}, {src_lng}) | Destination: ({dst_lat}, {dst_lng})")
        assert selected_preset == "swargate_viman"
        assert float(src_lat) == 18.5018
        assert float(dst_lat) == 18.5679

        # Verify Leaflet Map in window & Google Maps Light UI overlays
        map_initialized = driver.execute_script("return typeof map !== 'undefined' && map !== null;")
        assert map_initialized, "Leaflet map object not found in window scope"
        ui_checks = driver.execute_script("""
            const sidebarBg = getComputedStyle(document.getElementById('sidebar')).backgroundColor;
            const mapRect = document.getElementById('map').getBoundingClientRect();
            const topPill = document.getElementById('topRightPill');
            const legendPill = document.getElementById('trafficLegendPill');
            return {
                sidebarBg,
                mapFullWidth: mapRect.width >= window.innerWidth - 2,
                mapFullHeight: mapRect.height >= window.innerHeight - 2,
                hasTopPill: topPill !== null && topPill.offsetWidth > 0,
                hasLegendPill: legendPill !== null && legendPill.offsetWidth > 0
            };
        """)
        assert ui_checks["sidebarBg"] == "rgb(255, 255, 255)", f"Expected white card surface, got {ui_checks['sidebarBg']}"
        assert ui_checks["mapFullWidth"] and ui_checks["mapFullHeight"], f"Map should be full-bleed 100vw x 100vh: {ui_checks}"
        assert ui_checks["hasTopPill"] and ui_checks["hasLegendPill"], f"Floating pills missing: {ui_checks}"
        record_pass("Step 2: Default Preset & Google Maps Light UI Initialized", f"Swargate ➔ Viman Nagar ({src_lat}, {src_lng}) ➔ ({dst_lat}, {dst_lng})")

        # STEP 3: Click 'Load Route' and verify A* Pathfinding + Two-Tier Traffic
        print("\n--- STEP 3: Testing 'Load Route' (A* Pathfinding & Two-Tier Polling) ---")
        load_btn = driver.find_element(By.ID, "loadBtn")
        load_btn.click()

        # Wait until route is loaded and simulate button is enabled
        wait.until(lambda d: d.find_element(By.ID, "simulateBtn").is_enabled())
        time.sleep(1.5)

        route_info_display = driver.find_element(By.ID, "routeInfo").is_displayed()
        route_path_text = driver.find_element(By.ID, "routePath").text
        route_details = driver.find_element(By.ID, "routeDetails").text
        status_text = driver.find_element(By.ID, "statusBox").text

        print(f"Route Info: '{route_path_text}'")
        print(f"Route Details: {route_details.replace(chr(10), ' | ')}")
        print(f"Status Box: '{status_text}'")

        assert route_info_display, "Route info box should be visible"
        assert "Swargate" in route_path_text and "Viman Nagar" in route_path_text

        # Verify Right Sidebar Metrics
        eta_val = driver.find_element(By.ID, "eta").text
        saved_val = driver.find_element(By.ID, "saved").text
        eff_val = driver.find_element(By.ID, "efficiency").text
        signals_val = driver.find_element(By.ID, "signalsCount").text
        congestion_val = driver.find_element(By.ID, "congestionIndex").text
        weather_val = driver.find_element(By.ID, "weatherIndex").text
        weather_badge = driver.find_element(By.ID, "weatherZonalBadge").text
        telemetry_stats = driver.find_element(By.ID, "telemetryStats").text

        print("\nMetrics Extracted from Dashboard:")
        print(f"  ETA:          {eta_val}")
        print(f"  Time Saved:   {saved_val}")
        print(f"  Efficiency:   {eff_val}")
        print(f"  Signals:      {signals_val}")
        print(f"  Congestion:   {congestion_val}")
        print(f"  Weather:      {weather_val} [{weather_badge}]")
        print(f"  Telemetry:    {telemetry_stats.replace(chr(10), ' ')}")

        assert eta_val != "-" and "s" in eta_val
        assert saved_val != "-" and "s" in saved_val
        assert "%" in eff_val
        assert "Zone" in weather_badge
        assert "323,635" in telemetry_stats

        # Verify Map Layers via JS
        map_stats = driver.execute_script("""
            return {
                routePoints: loadedRoute.length,
                polylineLayers: routePolylineLayers.length,
                snappedCount: snappedMarkers.length,
                signalCount: signalMarkers.length,
                hasBackendData: backendData !== null,
                segmentsCount: (backendData && backendData.segments) ? backendData.segments.length : 0,
                rerouted: backendData ? backendData.rerouted : false
            };
        """)
        print(f"\nMap Visualization Layers:")
        print(f"  Route Polyline Points: {map_stats['routePoints']}")
        print(f"  Colored Segments:      {map_stats['segmentsCount']}")
        print(f"  Polyline Layers:       {map_stats['polylineLayers']}")
        print(f"  KD-Tree Snapped Pins:  {map_stats['snappedCount']}")
        print(f"  Active Signal Markers: {map_stats['signalCount']}")
        print(f"  Two-Tier Rerouted:     {map_stats['rerouted']}")

        assert map_stats['routePoints'] > 50, "Expected > 50 points along Swargate-Viman Nagar route"
        assert map_stats['snappedCount'] == 2, "Expected 2 snapped road network markers"
        assert map_stats['segmentsCount'] > 0, "Expected congestion-colored segments"
        assert map_stats['signalCount'] > 0, "Expected active signal markers along route"

        record_pass("Step 3: Route Calculation & Visualization", f"Points: {map_stats['routePoints']}, Segments: {map_stats['segmentsCount']}, ETA: {eta_val}, Efficiency: {eff_val}")
        driver.save_screenshot(os.path.join(screenshot_dir, "02_route_loaded.png"))

        # STEP 4: Test Mode Switch (Dynamic vs Fixed)
        print("\n--- STEP 4: Testing Analytics Mode Toggle (Dynamic ➔ Fixed ➔ Dynamic) ---")
        fixed_btn = driver.find_element(By.ID, "fixedBtn")
        dynamic_btn = driver.find_element(By.ID, "dynamicBtn")

        # Click Fixed Mode
        fixed_btn.click()
        time.sleep(0.5)

        fixed_eta = driver.find_element(By.ID, "eta").text
        fixed_saved = driver.find_element(By.ID, "saved").text
        fixed_eff = driver.find_element(By.ID, "efficiency").text
        fixed_badge = driver.find_element(By.ID, "efficiencyBadge").text
        fixed_active = "active-mode" in fixed_btn.get_attribute("class")

        print(f"Fixed Mode -> Active: {fixed_active} | ETA: {fixed_eta} | Saved: {fixed_saved} | Efficiency: {fixed_eff} ({fixed_badge})")
        assert fixed_active, "Fixed button should have active-mode class"
        assert fixed_saved == "0s (Baseline)", f"Expected '0s (Baseline)', got {fixed_saved}"
        assert fixed_eff == "0%", f"Expected '0%', got {fixed_eff}"

        driver.save_screenshot(os.path.join(screenshot_dir, "03_fixed_mode.png"))

        # Click Dynamic Mode
        dynamic_btn.click()
        time.sleep(0.5)

        dyn_eta = driver.find_element(By.ID, "eta").text
        dyn_saved = driver.find_element(By.ID, "saved").text
        dyn_eff = driver.find_element(By.ID, "efficiency").text
        dyn_active = "active-mode" in dynamic_btn.get_attribute("class")

        print(f"Dynamic Mode -> Active: {dyn_active} | ETA: {dyn_eta} | Saved: {dyn_saved} | Efficiency: {dyn_eff}")
        assert dyn_active, "Dynamic button should have active-mode class"
        assert dyn_saved != "0s (Baseline)", "Dynamic saved should restore non-zero savings"
        assert dyn_eff != "0%", "Dynamic efficiency should restore positive improvement"

        record_pass("Step 4: Mode Switch Responsive", f"Fixed ETA: {fixed_eta} -> Dynamic ETA: {dyn_eta} ({dyn_eff} savings)")

        # STEP 5: Test Simulation
        print("\n--- STEP 5: Testing Interactive Vehicle Traversal Simulation ---")
        sim_btn = driver.find_element(By.ID, "simulateBtn")
        sim_btn.click()

        time.sleep(1.5)

        sim_running = driver.execute_script("return simulationRunning;")
        car_present = driver.execute_script("return car !== null;")
        status_sim = driver.find_element(By.ID, "statusBox").text

        print(f"Simulation Running: {sim_running} | Vehicle Marker Placed: {car_present}")
        print(f"Status during simulation: '{status_sim}'")

        assert car_present, "Vehicle car marker should be created on the map"
        driver.save_screenshot(os.path.join(screenshot_dir, "04_simulation_running.png"))

        # Let simulation drive for 4 seconds, then stop simulation cleanly
        time.sleep(4)
        driver.execute_script("stopSimulation();")
        time.sleep(0.5)
        record_pass("Step 5: Simulation Traversal Verified", f"Status: {status_sim}")

        # STEP 6: Test Corridor Preset Switching (Kothrud ➔ Hadapsar)
        print("\n--- STEP 6: Testing Corridor Preset Switching (Kothrud ➔ Hadapsar) ---")
        driver.execute_script("document.getElementById('corridorPreset').value = 'kothrud_hadapsar'; applyCorridorPreset();")
        time.sleep(0.5)

        new_src_lat = driver.find_element(By.ID, "srcLat").get_attribute("value")
        new_dst_lat = driver.find_element(By.ID, "dstLat").get_attribute("value")
        print(f"New Inputs after selecting preset: Origin Lat={new_src_lat}, Dest Lat={new_dst_lat}")
        assert float(new_src_lat) == 18.5074, f"Expected 18.5074 for Kothrud, got {new_src_lat}"
        assert float(new_dst_lat) == 18.5088, f"Expected 18.5088 for Hadapsar, got {new_dst_lat}"

        # Load new route
        load_btn = driver.find_element(By.ID, "loadBtn")
        load_btn.click()
        wait.until(lambda d: d.find_element(By.ID, "loadBtn").is_enabled() and "Load Route" in d.find_element(By.ID, "loadBtn").text)
        time.sleep(2)

        new_route_path = driver.find_element(By.ID, "routePath").text
        new_eta = driver.find_element(By.ID, "eta").text
        new_eff = driver.find_element(By.ID, "efficiency").text
        print(f"New Route: '{new_route_path}' | ETA: {new_eta} | Efficiency: {new_eff}")
        assert "Kothrud" in new_route_path and "Hadapsar" in new_route_path

        driver.save_screenshot(os.path.join(screenshot_dir, "05_kothrud_hadapsar_route.png"))
        record_pass("Step 6: Preset Switching & Secondary Corridor", f"Route: {new_route_path}, ETA: {new_eta}")

        # STEP 7: Test Reset Pins
        print("\n--- STEP 7: Testing 'Reset Pins' Functionality ---")
        reset_btn = driver.find_element(By.ID, "resetPinsBtn")
        reset_btn.click()
        time.sleep(1)

        reset_status = driver.find_element(By.ID, "statusBox").text
        reset_eta = driver.find_element(By.ID, "eta").text
        reset_src_lat = driver.find_element(By.ID, "srcLat").get_attribute("value")

        print(f"After Reset: Status='{reset_status}', ETA='{reset_eta}', Source Lat={reset_src_lat}")
        assert reset_eta == "-"
        assert float(reset_src_lat) == 18.5018

        # Test Swap, Collapse Directions, and Analytics Drawer Toggle
        driver.find_element(By.ID, "swapBtn").click()
        time.sleep(0.2)
        assert float(driver.find_element(By.ID, "srcLat").get_attribute("value")) == 18.5679, "Swap should move Viman Nagar to Source"
        driver.find_element(By.ID, "swapBtn").click()
        time.sleep(0.2)
        driver.find_element(By.ID, "toggleDrawerBtn").click()
        time.sleep(0.3)
        assert "drawer-hidden" in driver.find_element(By.ID, "stats").get_attribute("class")
        driver.find_element(By.ID, "toggleDrawerBtn").click()
        time.sleep(0.3)
        driver.find_element(By.ID, "collapseDirectionsBtn").click()
        time.sleep(0.2)
        assert "collapsed" in driver.find_element(By.ID, "sidebar").get_attribute("class")
        driver.find_element(By.ID, "collapseDirectionsBtn").click()
        time.sleep(0.2)

        record_pass("Step 7: Reset Pins, Swap & Floating Panel Toggles Verified", reset_status)

        # STEP 8: Check Browser Console Logs
        print("\n--- STEP 8: Inspecting Chrome Browser Console Logs ---")
        logs = driver.get_log("browser")
        severe_errors = [log for log in logs if log['level'] == 'SEVERE' and "favicon" not in log['message']]

        print(f"Total Browser Log Entries: {len(logs)}")
        for log in logs:
            print(f"  [{log['level']}] {log['message']}")

        if severe_errors:
            print(f"Severe Errors Found: {len(severe_errors)}")
            record_fail("Step 8: Browser Console Errors", str(severe_errors))
        else:
            record_pass("Step 8: Zero JavaScript / Console Errors", f"{len(logs)} log entries clean")

    finally:
        driver.quit()

    print("\n" + "=" * 70)
    print("CHROME AUTOMATED TEST SUMMARY:")
    all_passed = all(r[1] for r in test_results)
    for name, passed, details in test_results:
        mark = "[PASS]" if passed else "[FAIL]"
        print(f"  {mark}: {name} - {details}")

    print("=" * 70)
    if all_passed:
        print(">>> ALL 8 CHROME AUTOMATED TEST SUITES PASSED FLAWLESSLY! <<<")
        print("=" * 70 + "\n")
        return 0
    else:
        print(">>> SOME TESTS FAILED <<<")
        print("=" * 70 + "\n")
        return 1

if __name__ == "__main__":
    sys.exit(run_tests())
