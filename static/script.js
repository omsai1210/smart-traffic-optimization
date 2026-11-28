// =====================================================
// SMART TRAFFIC OPTIMIZER - PUNE CITY-WIDE SCALE
// Leaflet.js Interactive Controller & Telemetry Engine
// =====================================================

// =====================================================
// 1. PUNE HUBS & CORRIDOR PRESETS
// =====================================================

const PUNE_HUBS = {
    swargate: { name: "Swargate", coords: [18.5018, 73.8584] },
    viman: { name: "Viman Nagar", coords: [18.5679, 73.9143] },
    shivaji: { name: "Shivajinagar", coords: [18.5314, 73.8446] },
    kothrud: { name: "Kothrud", coords: [18.5074, 73.8077] },
    hinjawadi: { name: "Hinjawadi", coords: [18.5913, 73.7389] },
    hadapsar: { name: "Hadapsar", coords: [18.5088, 73.9250] },
    magarpatta: { name: "Magarpatta", coords: [18.5164, 73.9320] },
    katraj: { name: "Katraj", coords: [18.4575, 73.8677] }
};

const PRESET_CORRIDORS = {
    swargate_viman: { source: "swargate", dest: "viman" },
    kothrud_hadapsar: { source: "kothrud", dest: "hadapsar" },
    hinjawadi_shivaji: { source: "hinjawadi", dest: "shivaji" },
    magarpatta_swargate: { source: "magarpatta", dest: "swargate" },
    katraj_viman: { source: "katraj", dest: "viman" },
    shivaji_hadapsar: { source: "shivaji", dest: "hadapsar" },
    hadapsar_magarpatta: { source: "hadapsar", dest: "magarpatta" }
};

// =====================================================
// 2. MAP INITIALIZATION (PUNE CENTER)
// =====================================================

const PUNE_CENTER = [18.5204, 73.8567];

const map = L.map('map', { zoomControl: false }).setView(PUNE_CENTER, 12);
L.control.zoom({ position: 'bottomright' }).addTo(map);

// Mapbox Bright Street tiles if MAPBOX_TOKEN available, fallback to OpenStreetMap light
if (typeof MAPBOX_TOKEN !== "undefined" && MAPBOX_TOKEN && MAPBOX_TOKEN.trim().startsWith("pk.")) {
    L.tileLayer(
        `https://api.mapbox.com/styles/v1/mapbox/streets-v12/tiles/{z}/{x}/{y}?access_token=${MAPBOX_TOKEN.trim()}`,
        {
            attribution: '© Mapbox © OpenStreetMap',
            tileSize: 512,
            zoomOffset: -1,
            maxZoom: 19
        }
    ).addTo(map);
} else {
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
    }).addTo(map);
}

// =====================================================
// 3. APPLICATION STATE & GLOBALS
// =====================================================

let simulationMode = "dynamic"; // "dynamic" | "fixed"
let backendData = null;
let loadedRoute = [];
let routePolylineLayers = [];
let snappedMarkers = [];
let connectorLines = [];
let signalMarkers = [];
let trafficVehicles = [];
let car = null;
let simulationRunning = false;

// User Selected Markers
let sourceMarker = null;
let destMarker = null;
let clickStep = 0; // 0: set source, 1: set dest

// =====================================================
// 4. MAP CLICK & PIN MANAGEMENT
// =====================================================

function createPinIcon(type) {
    const isSource = type === "source";
    const symbol = isSource ? "A" : "B";

    return L.divIcon({
        className: 'custom-pin-container',
        html: `
            <div class="custom-pin ${isSource ? 'source-pin' : 'dest-pin'}" title="${isSource ? 'Source' : 'Destination'}">
                <span style="font-weight:700;font-size:12px;">${symbol}</span>
            </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
    });
}

function updateMarker(type, lat, lng, options = {}) {
    const isSource = type === "source";
    const latNum = parseFloat(lat);
    const lngNum = parseFloat(lng);

    if (isNaN(latNum) || isNaN(lngNum)) return;

    if (isSource) {
        if (!sourceMarker) {
            sourceMarker = L.marker([latNum, lngNum], {
                icon: createPinIcon("source"),
                draggable: true
            }).addTo(map);

            sourceMarker.on('dragend', function (e) {
                const pos = e.target.getLatLng();
                setSourceCoords(pos.lat, pos.lng, true);
            });
        } else {
            sourceMarker.setLatLng([latNum, lngNum]);
        }
        sourceMarker.bindPopup(`<b>🟢 Source (Origin)</b><br>GPS: ${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`);
        document.getElementById("srcLat").value = latNum.toFixed(4);
        document.getElementById("srcLng").value = lngNum.toFixed(4);
        document.getElementById("srcPinState").innerText = "Placed";
        document.getElementById("srcPinState").style.color = "#28994f";
        document.getElementById("srcPinState").style.background = "#e6f4ea";
    } else {
        if (!destMarker) {
            destMarker = L.marker([latNum, lngNum], {
                icon: createPinIcon("dest"),
                draggable: true
            }).addTo(map);

            destMarker.on('dragend', function (e) {
                const pos = e.target.getLatLng();
                setDestCoords(pos.lat, pos.lng, true);
            });
        } else {
            destMarker.setLatLng([latNum, lngNum]);
        }
        destMarker.bindPopup(`<b>🔴 Destination (Target)</b><br>GPS: ${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`);
        document.getElementById("dstLat").value = latNum.toFixed(4);
        document.getElementById("dstLng").value = lngNum.toFixed(4);
        document.getElementById("dstPinState").innerText = "Placed";
        document.getElementById("dstPinState").style.color = "#d32f28";
        document.getElementById("dstPinState").style.background = "#fce8e6";
    }
}

function setSourceCoords(lat, lng, isCustom = false) {
    document.getElementById("srcLat").value = parseFloat(lat).toFixed(4);
    document.getElementById("srcLng").value = parseFloat(lng).toFixed(4);
    if (isCustom) {
        document.getElementById("sourceHub").value = "custom";
        document.getElementById("corridorPreset").value = "";
    }
    updateMarker("source", lat, lng);
}

function setDestCoords(lat, lng, isCustom = false) {
    document.getElementById("dstLat").value = parseFloat(lat).toFixed(4);
    document.getElementById("dstLng").value = parseFloat(lng).toFixed(4);
    if (isCustom) {
        document.getElementById("destHub").value = "custom";
        document.getElementById("corridorPreset").value = "";
    }
    updateMarker("dest", lat, lng);
}

// Map Click Listener
map.on('click', function (e) {
    const lat = e.latlng.lat;
    const lng = e.latlng.lng;

    if (!sourceMarker || clickStep === 0) {
        setSourceCoords(lat, lng, true);
        clickStep = 1;
        updateStatus(`Source set to (${lat.toFixed(4)}, ${lng.toFixed(4)}). Click map again to set Destination.`);
    } else {
        setDestCoords(lat, lng, true);
        clickStep = 0;
        updateStatus(`Destination set to (${lat.toFixed(4)}, ${lng.toFixed(4)}). Ready to load route.`);
    }
});

// Dropdown Hub Select Handlers
function onHubSelectChange(type) {
    const isSource = type === "source";
    const selectEl = document.getElementById(isSource ? "sourceHub" : "destHub");
    const hubKey = selectEl.value;

    if (hubKey && PUNE_HUBS[hubKey]) {
        const hub = PUNE_HUBS[hubKey];
        if (isSource) {
            setSourceCoords(hub.coords[0], hub.coords[1], false);
        } else {
            setDestCoords(hub.coords[0], hub.coords[1], false);
        }
        document.getElementById("corridorPreset").value = "";
    }
}

function applyCorridorPreset() {
    const presetKey = document.getElementById("corridorPreset").value;
    if (!presetKey || !PRESET_CORRIDORS[presetKey]) return;

    const preset = PRESET_CORRIDORS[presetKey];
    document.getElementById("sourceHub").value = preset.source;
    document.getElementById("destHub").value = preset.dest;

    const srcHub = PUNE_HUBS[preset.source];
    const dstHub = PUNE_HUBS[preset.dest];

    if (srcHub && dstHub) {
        setSourceCoords(srcHub.coords[0], srcHub.coords[1], false);
        setDestCoords(dstHub.coords[0], dstHub.coords[1], false);
        updateStatus(`Applied corridor preset: ${srcHub.name} ➔ ${dstHub.name}`);
    }
}

function onManualCoordChange() {
    const sLat = parseFloat(document.getElementById("srcLat").value);
    const sLng = parseFloat(document.getElementById("srcLng").value);
    const dLat = parseFloat(document.getElementById("dstLat").value);
    const dLng = parseFloat(document.getElementById("dstLng").value);

    if (!isNaN(sLat) && !isNaN(sLng)) updateMarker("source", sLat, sLng);
    if (!isNaN(dLat) && !isNaN(dLng)) updateMarker("dest", dLat, dLng);

    document.getElementById("sourceHub").value = "custom";
    document.getElementById("destHub").value = "custom";
    document.getElementById("corridorPreset").value = "";
}

function resetPins() {
    clearMap();
    if (sourceMarker) {
        map.removeLayer(sourceMarker);
        sourceMarker = null;
    }
    if (destMarker) {
        map.removeLayer(destMarker);
        destMarker = null;
    }
    clickStep = 0;
    backendData = null;

    document.getElementById("corridorPreset").value = "swargate_viman";
    applyCorridorPreset();

    document.getElementById("routeInfo").style.display = "none";
    document.getElementById("simulateBtn").disabled = true;
    document.getElementById("eta").innerText = "-";
    document.getElementById("saved").innerText = "-";
    document.getElementById("efficiency").innerText = "-";
    document.getElementById("signalsCount").innerText = "-";
    document.getElementById("congestionIndex").innerText = "-";
    document.getElementById("weatherIndex").innerText = "-";
    document.getElementById("weatherZonalBadge").innerText = "Zone -- • --";
    const pillWeather = document.getElementById("pillWeatherText");
    const pillZone = document.getElementById("pillZoneBadge");
    if (pillWeather) pillWeather.innerText = "Pune Weather";
    if (pillZone) pillZone.innerText = "Zone -- • Ready";
    document.getElementById("telemetryStats").innerText = "Waiting for route calculation to poll corridor edges...";
    document.getElementById("polledBadge").innerText = "Ready";
    document.getElementById("rerouteAlert").style.display = "none";
    document.getElementById("trafficFeed").innerHTML = '<div class="feed-item low">Waiting for route...</div>';
    document.getElementById("greedyFeed").innerHTML = '<div class="feed-item medium">Waiting for optimization...</div>';
    updateStatus("Pins reset to default Swargate ➔ Viman Nagar.");
}

function toggleDirectionsCard() {
    const card = document.getElementById("sidebar");
    if (card) card.classList.toggle("collapsed");
}

function toggleAnalyticsDrawer() {
    const drawer = document.getElementById("stats");
    const chevron = document.getElementById("drawerChevron");
    if (!drawer) return;
    drawer.classList.toggle("drawer-hidden");
    if (chevron) {
        chevron.innerText = drawer.classList.contains("drawer-hidden") ? "chevron_left" : "chevron_right";
    }
}

function swapEndpoints() {
    const srcHubEl = document.getElementById("sourceHub");
    const dstHubEl = document.getElementById("destHub");
    const sLat = document.getElementById("srcLat").value;
    const sLng = document.getElementById("srcLng").value;
    const dLat = document.getElementById("dstLat").value;
    const dLng = document.getElementById("dstLng").value;

    const tmpHub = srcHubEl.value;
    srcHubEl.value = dstHubEl.value;
    dstHubEl.value = tmpHub;

    document.getElementById("corridorPreset").value = "";
    setSourceCoords(dLat, dLng, false);
    setDestCoords(sLat, sLng, false);
    updateStatus("Swapped origin and destination coordinates.");
}

// =====================================================
// 5. MAP LAYERS & ROUTE CLEANUP
// =====================================================

function stopSimulation() {
    simulationRunning = false;
    const simBtn = document.getElementById("simulateBtn");
    const loadBtn = document.getElementById("loadBtn");
    if (simBtn) simBtn.disabled = false;
    if (loadBtn) loadBtn.disabled = false;
}

function clearMap() {
    stopSimulation();
    routePolylineLayers.forEach(layer => map.removeLayer(layer));
    routePolylineLayers = [];

    snappedMarkers.forEach(marker => map.removeLayer(marker));
    snappedMarkers = [];

    connectorLines.forEach(line => map.removeLayer(line));
    connectorLines = [];

    signalMarkers.forEach(signal => map.removeLayer(signal.marker));
    signalMarkers = [];

    if (car) {
        map.removeLayer(car);
        car = null;
    }

    loadedRoute = [];
    trafficVehicles = [];
    simulationRunning = false;
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function updateStatus(message) {
    const el = document.getElementById("statusBox");
    if (el) el.innerText = message;
}

function formatTime(seconds) {
    if (isNaN(seconds) || seconds === null) return "-";
    const s = Math.round(seconds);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}m ${rem}s`;
}

// =====================================================
// 6. LOAD ROUTE (TWO-TIER TARGETED A*)
// =====================================================

async function loadRoute() {
    clearMap();
    updateStatus("Ingesting coordinates & snapping via OSMnx KD-Tree...");

    const srcLat = parseFloat(document.getElementById("srcLat").value);
    const srcLng = parseFloat(document.getElementById("srcLng").value);
    const dstLat = parseFloat(document.getElementById("dstLat").value);
    const dstLng = parseFloat(document.getElementById("dstLng").value);

    if (isNaN(srcLat) || isNaN(srcLng) || isNaN(dstLat) || isNaN(dstLng)) {
        updateStatus("Error: Invalid GPS coordinates. Please select or click on the map.");
        return;
    }

    const payload = {
        source: { lat: srcLat, lng: srcLng },
        destination: { lat: dstLat, lng: dstLng }
    };

    const loadBtn = document.getElementById("loadBtn");
    loadBtn.disabled = true;
    loadBtn.innerHTML = '<span class="material-symbols-outlined">hourglass_top</span> Computing A*...';
    document.getElementById("simulateBtn").disabled = true;

    try {
        const response = await fetch('/route', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await response.json();
        loadBtn.disabled = false;
        loadBtn.innerHTML = '<span class="material-symbols-outlined">directions</span> Load Route';

        if (!response.ok || data.error) {
            updateStatus(`Routing Error: ${data.error || 'No route found'}`);
            return;
        }

        backendData = data;

        // 1. Process Route Polyline Points
        loadedRoute = data.route.map(pt => L.latLng(pt[0], pt[1]));

        // 2. Render KD-Tree Snapped Markers
        renderSnappedMarkers(data, [srcLat, srcLng], [dstLat, dstLng]);

        // 3. Render Congestion-Colored Road Segments
        renderCongestionSegments(data);

        // 4. Render Active Adaptive Signals
        renderSignals(data);

        // 5. Update Telemetry, Analytics & Feeds
        updateAnalyticsUI();
        updateTelemetryFeed(data);
        updateTrafficAndGreedyFeeds(data);

        // Fit Map Bounds
        if (loadedRoute.length > 0) {
            const bounds = L.latLngBounds(loadedRoute);
            map.fitBounds(bounds, { padding: [50, 50] });
        }

        // Enable Simulation
        document.getElementById("simulateBtn").disabled = false;

        // Display Route Info
        const srcHubName = document.getElementById("sourceHub").options[document.getElementById("sourceHub").selectedIndex].text;
        const dstHubName = document.getElementById("destHub").options[document.getElementById("destHub").selectedIndex].text;
        document.getElementById("routeInfo").style.display = "block";
        document.getElementById("routePath").innerText = `${srcHubName} ➔ ${dstHubName}`;
        document.getElementById("routeDetails").innerHTML = `
            <b>A* Path Nodes:</b> ${data.path ? data.path.length : 0} intersections<br>
            <b>Polled Corridor Edges:</b> ${data.targeted_polled_count || 0} segments<br>
            <b>Rerouted:</b> ${data.rerouted ? '<span style="color:#d32f28;font-weight:500;">Yes (Detour)</span>' : '<span style="color:#28994f;font-weight:500;">No (Optimal)</span>'}
        `;

        updateStatus(`City-wide route calculated via A*! Snapped nodes: ${data.source_node} ➔ ${data.destination_node}`);

    } catch (err) {
        console.error(err);
        loadBtn.disabled = false;
        loadBtn.innerHTML = '<span class="material-symbols-outlined">directions</span> Load Route';
        updateStatus(`Failed to load route: ${err.message}`);
    }
}

// =====================================================
// 7. SNAPPED NODES & CONNECTOR RENDERING
// =====================================================

function renderSnappedMarkers(data, userSrc, userDst) {
    const srcSnapped = data.source_snapped_coords;
    const dstSnapped = data.destination_snapped_coords;

    if (srcSnapped && srcSnapped.length === 2) {
        const srcIcon = L.divIcon({
            className: '',
            html: '<div class="snapped-node-marker" title="Snapped Origin Node"></div>',
            iconSize: [14, 14],
            iconAnchor: [7, 7]
        });

        const sm = L.marker([srcSnapped[0], srcSnapped[1]], { icon: srcIcon }).addTo(map);
        sm.bindPopup(`
            <div class="popup-title">📍 KD-Tree Snapped Origin</div>
            <div class="popup-metric"><b>Node ID:</b> ${data.source_node}</div>
            <div class="popup-metric"><b>GPS:</b> ${srcSnapped[0].toFixed(5)}, ${srcSnapped[1].toFixed(5)}</div>
            <div class="popup-metric"><b>Spatial Index:</b> OSMnx KD-Tree</div>
        `);
        snappedMarkers.push(sm);

        // Dashed connector line from clicked pin to snapped road node
        const conn = L.polyline([[userSrc[0], userSrc[1]], [srcSnapped[0], srcSnapped[1]]], {
            color: '#0b57d0',
            weight: 2,
            dashArray: '4, 4',
            opacity: 0.85
        }).addTo(map);
        connectorLines.push(conn);
    }

    if (dstSnapped && dstSnapped.length === 2) {
        const dstIcon = L.divIcon({
            className: '',
            html: '<div class="snapped-node-marker" title="Snapped Destination Node"></div>',
            iconSize: [14, 14],
            iconAnchor: [7, 7]
        });

        const dm = L.marker([dstSnapped[0], dstSnapped[1]], { icon: dstIcon }).addTo(map);
        dm.bindPopup(`
            <div class="popup-title">🏁 KD-Tree Snapped Destination</div>
            <div class="popup-metric"><b>Node ID:</b> ${data.destination_node}</div>
            <div class="popup-metric"><b>GPS:</b> ${dstSnapped[0].toFixed(5)}, ${dstSnapped[1].toFixed(5)}</div>
            <div class="popup-metric"><b>Spatial Index:</b> OSMnx KD-Tree</div>
        `);
        snappedMarkers.push(dm);

        const conn2 = L.polyline([[userDst[0], userDst[1]], [dstSnapped[0], dstSnapped[1]]], {
            color: '#0b57d0',
            weight: 2,
            dashArray: '4, 4',
            opacity: 0.85
        }).addTo(map);
        connectorLines.push(conn2);
    }
}

// =====================================================
// 8. CONGESTION-COLORED ROUTE POLYLINE
// =====================================================

function getCongestionColor(c) {
    if (c <= 3) return "#28994f"; // Smooth Traffic (Google Green)
    if (c <= 7) return "#f9ab00"; // Moderate Traffic (Google Amber)
    return "#d32f28";             // Heavy Congestion (Google Red)
}

function renderCongestionSegments(data) {
    routePolylineLayers.forEach(l => map.removeLayer(l));
    routePolylineLayers = [];

    // Outer Google Maps route casing stroke for crisp contrast on bright tiles
    const basePolyline = L.polyline(loadedRoute, {
        color: '#0b57d0',
        weight: 10,
        opacity: 0.85,
        lineCap: 'round',
        lineJoin: 'round'
    }).addTo(map);
    routePolylineLayers.push(basePolyline);

    // If segments are returned by backend, color each according to live TomTom flow
    if (data.segments && data.segments.length > 0) {
        data.segments.forEach(seg => {
            const color = getCongestionColor(seg.congestion);
            const line = L.polyline(seg.coords, {
                color: color,
                weight: 6,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round'
            }).addTo(map);

            line.bindTooltip(`Segment ${seg.from_node} ➔ ${seg.to_node}<br>Congestion: <b>${seg.congestion}/10</b>`, {
                sticky: true
            });

            routePolylineLayers.push(line);
        });
    } else {
        // Fallback: render uniformly with average traffic color
        const avgC = data.metrics?.traffic_load || 4;
        const line = L.polyline(loadedRoute, {
            color: getCongestionColor(avgC),
            weight: 6,
            opacity: 0.95,
            lineCap: 'round',
            lineJoin: 'round'
        }).addTo(map);
        routePolylineLayers.push(line);
    }
}

// =====================================================
// 9. SIGNALS & CLICKABLE INTERSECTIONS
// =====================================================

function renderSignals(data) {
    signalMarkers.forEach(s => map.removeLayer(s.marker));
    signalMarkers = [];

    if (!data.signals || !data.coords) return;

    const signalKeys = Object.keys(data.signals);
    const step = Math.max(1, Math.floor(signalKeys.length / 15)); // sample up to 15 key signals along the path

    signalKeys.forEach((nodeId, idx) => {
        if (idx % step !== 0 && idx !== signalKeys.length - 1) return;

        const sigData = data.signals[nodeId];
        const coord = data.coords[nodeId];
        if (!coord) return;

        const time = sigData.time || 5;
        const traffic = sigData.traffic || 1;

        const html = `
            <div class="signal-wrapper" title="Click for Signal Details">
                <div class="signal-light red active"></div>
                <div class="signal-light yellow"></div>
                <div class="signal-light green"></div>
            </div>
        `;

        const icon = L.divIcon({
            className: '',
            html: html,
            iconSize: [22, 52],
            iconAnchor: [11, 26]
        });

        const marker = L.marker([coord[0], coord[1]], { icon: icon }).addTo(map);

        marker.bindPopup(`
            <div class="signal-popup">
                <h4>🚦 Adaptive Traffic Signal</h4>
                <p><b>Intersection Node:</b> ${nodeId}</p>
                <p><b>Allocated Green Time:</b> <span class="badge-green">${time}s</span></p>
                <p><b>Incident Congestion:</b> ${traffic} / 10</p>
                <p><b>Heuristic:</b> T_base (5s) + 2 × ${traffic}</p>
            </div>
        `);

        signalMarkers.push({
            marker: marker,
            nodeId: nodeId,
            time: time,
            traffic: traffic,
            triggered: false,
            latLng: L.latLng(coord[0], coord[1])
        });
    });

    document.getElementById("signalsCount").innerText = `${signalMarkers.length} (Adaptive)`;
}

// =====================================================
// 10. TELEMETRY, ANALYTICS & FEEDS
// =====================================================

function updateAnalyticsUI() {
    if (!backendData || !backendData.comparison) {
        document.getElementById("eta").innerText = "-";
        document.getElementById("saved").innerText = "-";
        document.getElementById("efficiency").innerText = "-";
        return;
    }

    const comp = backendData.comparison;
    const fixedEta = Math.round(comp.fixed);
    const dynEta = Math.round(comp.dynamic);
    const savedSec = Math.max(0, fixedEta - dynEta);
    const eff = comp.efficiency;

    const etaEl = document.getElementById("eta");
    const etaSubEl = document.getElementById("etaSub");
    const savedEl = document.getElementById("saved");
    const savedSubEl = document.getElementById("savedSub");
    const effEl = document.getElementById("efficiency");
    const effBadge = document.getElementById("efficiencyBadge");
    const signalsCountEl = document.getElementById("signalsCount");
    const signalsSubEl = document.getElementById("signalsSub");

    if (simulationMode === "dynamic") {
        if (etaEl) etaEl.innerText = formatTime(dynEta);
        if (etaSubEl) etaSubEl.innerText = "Adaptive A* Route";

        if (savedEl) savedEl.innerText = `${savedSec}s saved`;
        if (savedSubEl) savedSubEl.innerText = "vs. 20s Fixed Cycle";

        if (effEl) effEl.innerText = `+${eff}%`;
        if (effBadge) {
            effBadge.innerText = backendData.rerouted ? "Detour Applied" : "A* Optimized";
            effBadge.className = backendData.rerouted ? "card-badge rerouted" : "card-badge";
        }
        if (signalsCountEl) signalsCountEl.innerText = `${signalMarkers.length}`;
        if (signalsSubEl) signalsSubEl.innerText = "Adaptive Green Allocation";
    } else {
        if (etaEl) etaEl.innerText = formatTime(fixedEta);
        if (etaSubEl) etaSubEl.innerText = "Unoptimized Fixed Cycle";

        if (savedEl) savedEl.innerText = "0s (Baseline)";
        if (savedSubEl) savedSubEl.innerText = "No delay reduction";

        if (effEl) effEl.innerText = "0%";
        if (effBadge) {
            effBadge.innerText = "Baseline";
            effBadge.className = "card-badge";
        }
        if (signalsCountEl) signalsCountEl.innerText = `${signalMarkers.length}`;
        if (signalsSubEl) signalsSubEl.innerText = "Static 20s Fixed Timer";
    }

    // Congestion Index
    const congEl = document.getElementById("congestionIndex");
    if (congEl && backendData.metrics) {
        congEl.innerText = `${backendData.metrics.traffic_load} / 10`;
    }

    // Weather Card & Top-Right Floating Pill
    const weatherEl = document.getElementById("weatherIndex");
    const weatherBadge = document.getElementById("weatherZonalBadge");
    const pillWeather = document.getElementById("pillWeatherText");
    const pillZone = document.getElementById("pillZoneBadge");
    if (weatherEl && backendData.metrics) {
        const m = backendData.metrics;
        const wDesc = m.weather || "Clear";
        const wTemp = m.weather_temp ? ` (${m.weather_temp}°C)` : "";
        const wText = `${wDesc}${wTemp}`;
        weatherEl.innerText = wText;
        if (pillWeather) pillWeather.innerText = wText;

        const zone = m.weather_zone ? `Zone [${m.weather_zone[0]}, ${m.weather_zone[1]}]` : "Zone Pune";
        const cachedText = m.weather_cached ? "🟢 Cached (15m)" : "🔴 Live API";
        const badgeText = `${zone} • ${cachedText}`;
        if (weatherBadge) weatherBadge.innerText = badgeText;
        if (pillZone) pillZone.innerText = badgeText;
    }
}

function updateTelemetryFeed(data) {
    const totalEdges = data.total_city_edges || 323635;
    const polledCount = data.targeted_polled_count || data.candidate_edges_count || 131;
    const savingsPct = ((1 - (polledCount / totalEdges)) * 100).toFixed(2);

    const statsEl = document.getElementById("telemetryStats");
    const badgeEl = document.getElementById("polledBadge");
    const alertEl = document.getElementById("rerouteAlert");

    if (statsEl) {
        statsEl.innerHTML = `
            Polled <b>${polledCount}</b> corridor segments out of <b>${totalEdges.toLocaleString()}</b> Pune grid edges.<br>
            <span style="color:#28994f;font-weight:500;">⚡ ${savingsPct}% TomTom API calls saved</span> via Two-Tier Targeting!
        `;
    }

    if (badgeEl) {
        badgeEl.innerText = `${polledCount} Polled`;
    }

    if (alertEl) {
        if (data.rerouted) {
            alertEl.style.display = "block";
            alertEl.innerHTML = `⚠️ <b>Dynamic Reroute Active:</b> Heavy congestion (c ≥ 6) detected. Localized dynamic A* generated an alternate detour avoiding bottlenecks!`;
        } else {
            alertEl.style.display = "none";
        }
    }
}

function updateTrafficAndGreedyFeeds(data) {
    // 1. Traffic Feed: top congested corridor segments
    const trafficFeed = document.getElementById("trafficFeed");
    if (trafficFeed) {
        trafficFeed.innerHTML = "";

        // Weather banner in feed
        const weatherFeedItem = document.createElement("div");
        weatherFeedItem.className = "feed-item low";
        const wDesc = data.metrics?.weather || "Clear";
        const wImpact = data.metrics?.weather_impact > 1.0 ? ` (${data.metrics.weather_impact}x Adverse Impact)` : "";
        weatherFeedItem.innerHTML = `🌤️ <b>Microclimate:</b> ${wDesc}${wImpact} | Corridor Load: <b>${data.metrics?.traffic_load || "-"} / 10</b>`;
        trafficFeed.appendChild(weatherFeedItem);

        // Sort segments by congestion
        if (data.segments && data.segments.length > 0) {
            const sorted = [...data.segments].sort((a, b) => b.congestion - a.congestion);
            const topSegments = sorted.slice(0, 4);

            topSegments.forEach(seg => {
                const item = document.createElement("div");
                const cssClass = seg.congestion >= 8 ? "high" : (seg.congestion >= 4 ? "medium" : "low");
                const statusTxt = seg.congestion >= 8 ? "Heavy Bottleneck" : (seg.congestion >= 4 ? "Moderate Flow" : "Clear Corridor");
                item.className = `feed-item ${cssClass}`;
                item.innerHTML = `🛣️ <b>Segment ${seg.from_node} ➔ ${seg.to_node}</b><br>Congestion: <b>${seg.congestion} / 10</b> (${statusTxt})`;
                trafficFeed.appendChild(item);
            });
        }
    }

    // 2. Greedy Decisions Feed
    const greedyFeed = document.getElementById("greedyFeed");
    if (greedyFeed && data.signals) {
        greedyFeed.innerHTML = "";

        const signalsList = Object.keys(data.signals).map(nodeId => ({
            nodeId: nodeId,
            ...data.signals[nodeId]
        }));

        // Sort by traffic / allocated green time
        signalsList.sort((a, b) => (b.time || 0) - (a.time || 0));
        const topSignals = signalsList.slice(0, 4);

        topSignals.forEach((sig, rank) => {
            const item = document.createElement("div");
            const isHigh = (sig.traffic || 1) >= 6;
            item.className = `feed-item ${isHigh ? 'high' : 'medium'}`;
            item.innerHTML = `
                <b>🚦 Priority #${rank + 1}: Junction ${sig.nodeId}</b><br>
                Allocated Green: <b>${sig.time || 5}s</b> (T_base 5s + 2 × ${sig.traffic || 1})<br>
                Queue Load: <b>${sig.traffic || 1} / 10</b>
            `;
            greedyFeed.appendChild(item);
        });
    }
}

// Mode toggle button click
function setMode(mode) {
    simulationMode = mode;

    document.getElementById("dynamicBtn").classList.remove("active-mode");
    document.getElementById("fixedBtn").classList.remove("active-mode");

    if (mode === "dynamic") {
        document.getElementById("dynamicBtn").classList.add("active-mode");
    } else {
        document.getElementById("fixedBtn").classList.add("active-mode");
    }

    updateAnalyticsUI();
    updateStatus(`Switched mode to ${mode.toUpperCase()} analytics.`);
}

// =====================================================
// 11. INTERACTIVE VEHICLE SIMULATION
// =====================================================

function createCar(start) {
    if (car) map.removeLayer(car);

    car = L.marker(start, {
        icon: L.icon({
            iconUrl: 'https://cdn-icons-png.flaticon.com/512/744/744465.png',
            iconSize: [28, 28],
            iconAnchor: [14, 14]
        })
    }).addTo(map);
}

function updateSignalLights(signalObj, activeColor) {
    const el = signalObj.marker.getElement();
    if (!el) return;

    const red = el.querySelector('.red');
    const yellow = el.querySelector('.yellow');
    const green = el.querySelector('.green');

    if (red) red.classList.remove('active');
    if (yellow) yellow.classList.remove('active');
    if (green) green.classList.remove('active');

    if (activeColor === 'red' && red) red.classList.add('active');
    if (activeColor === 'yellow' && yellow) yellow.classList.add('active');
    if (activeColor === 'green' && green) green.classList.add('active');
}

async function startSimulation() {
    if (simulationRunning || loadedRoute.length === 0) return;

    simulationRunning = true;
    document.getElementById("simulateBtn").disabled = true;
    document.getElementById("loadBtn").disabled = true;

    createCar(loadedRoute[0]);
    updateStatus(`Simulation started (${simulationMode.toUpperCase()} mode). Vehicle traversing corridor...`);

    // Reset signal triggers
    signalMarkers.forEach(s => {
        s.triggered = false;
        updateSignalLights(s, 'red');
    });

    const totalSteps = loadedRoute.length;
    const stepInterval = Math.max(1, Math.floor(totalSteps / 120)); // smooth progress

    for (let i = 0; i < totalSteps; i += stepInterval) {
        if (!simulationRunning) break;

        const currentPos = loadedRoute[i];
        if (car) car.setLatLng(currentPos);

        // Check proximity to upcoming signals
        for (let s = 0; s < signalMarkers.length; s++) {
            const sig = signalMarkers[s];
            if (sig.triggered) continue;

            const dist = map.distance(currentPos, sig.latLng);
            if (dist < 40) { // within 40m
                sig.triggered = true;

                // Approaching signal: Yellow phase
                updateSignalLights(sig, 'yellow');
                await sleep(350);

                // Stop phase: Fixed vs Dynamic delay
                updateSignalLights(sig, 'red');
                const waitMs = simulationMode === "fixed" ? 1800 : Math.max(400, 1400 - (sig.time * 40));

                updateStatus(`🚦 Signal at node ${sig.nodeId}: Waiting for clearance (${(waitMs / 1000).toFixed(1)}s)...`);
                await sleep(waitMs);

                // Green clearance phase
                updateSignalLights(sig, 'green');
                updateStatus(`🟢 Signal at node ${sig.nodeId}: Green phase active (${sig.time}s allocated). Dispersing queue...`);
                await sleep(500);

                // Return to default
                updateSignalLights(sig, 'red');
                break;
            }
        }

        const driveSpeed = simulationMode === "fixed" ? 35 : 22;
        await sleep(driveSpeed);
    }

    if (car && loadedRoute.length > 0) {
        car.setLatLng(loadedRoute[loadedRoute.length - 1]);
    }

    updateStatus(`Simulation completed! Arrived at destination in ${simulationMode.toUpperCase()} mode.`);
    simulationRunning = false;
    document.getElementById("simulateBtn").disabled = false;
    document.getElementById("loadBtn").disabled = false;
}

// =====================================================
// 12. INITIALIZATION ON PAGE LOAD
// =====================================================

window.addEventListener('DOMContentLoaded', () => {
    // Initialize default preset Swargate ➔ Viman Nagar
    applyCorridorPreset();
    updateStatus("System initialized. Map centered on Pune City Network. Click 'Load Route' or click anywhere on the map.");
});
