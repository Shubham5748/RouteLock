let map;
let userMarker;
let routePath = [];
let isTracking = false;
let isLocked = false;
let isOffline = false;
let isSimulating = false;

// Simulated movement variables
let simIndex = 0;
let simInterval;

// Watch ID for geolocation
let watchId;

// Default start location (e.g., India Gate, New Delhi)
const START_LAT = 28.6129;
const START_LNG = 77.2295;

function initMap() {
    try {
        if (typeof mappls !== 'undefined') {
            // Set the provided Mappls REST SDK token 
            if (mappls.setToken) mappls.setToken('96dHZVzsAuvMb2gP4lTdiZt-1N1_M2WIggVycdivNKws4zE2-pm0_nMWpJJBTJPVcaL5sqMRauPqEKKJGOln15yZDstgK_2r');

            map = new mappls.Map('map', {
                center: [START_LAT, START_LNG],
                zoom: 16,
                backgroundColor: '#121212' // Fits dark theme
            });

            map.addListener('load', () => {
                isTracking = true;
                startTracking();
            });
        } else {
            console.error("Mappls SDK not loaded.");
            showNoMapFallback();
        }
    } catch (e) {
        console.error("Map initialization error:", e);
        showNoMapFallback();
    }
}

function showNoMapFallback() {
    const mapDiv = document.getElementById('map');
    mapDiv.innerHTML = '<div style="color:var(--text-secondary);text-align:center;padding-top:120px;"><h3>Map Failed to Load</h3><p>Please insert your Mappls API Key in index.html to view the live MapmyIndia map.</p></div>';
}

function startTracking() {
    if (isOffline || isLocked || !isTracking) return;

    if (isSimulating) {
        startSimulation();
    } else {
        if (navigator.geolocation) {
            watchId = navigator.geolocation.watchPosition(
                updatePosition,
                handleLocationError,
                { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 }
            );
        } else {
            alert("Geolocation not supported. Falling back to simulation mode.");
            document.getElementById('toggle-simulation').checked = true;
            isSimulating = true;
            startSimulation();
        }
    }
}

function stopTracking() {
    if (watchId) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
    }
    if (simInterval) {
        clearInterval(simInterval);
        simInterval = null;
    }
}

function updatePosition(position) {
    if (!isTracking || isLocked || isOffline) return;

    const lat = position.coords ? position.coords.latitude : position.lat;
    const lng = position.coords ? position.coords.longitude : position.lng;
    
    // Using {lat, lng} array is typical for MapmyIndia / Leaflet / Mapbox
    const newPos = { lat, lng };
    routePath.push(newPos);

    updateMap(newPos);
}

function updateMap(position) {
    if (!map) return;

    // Update marker placement
    if (!userMarker) {
        userMarker = new mappls.Marker({
            map: map,
            position: position,
            title: "Your Location"
        });
        map.setCenter(position);
    } else {
        if (userMarker.setPosition) {
             userMarker.setPosition(position);
        }
        // Pan smoothly to follow the user
        map.panTo(position);
    }

    // Continuously draw polyline for movement tracking
    drawPolyline(routePath, '#3b82f6', 6);
}

let activePolyline;
// Manage polyline drawing safely
function drawPolyline(path, color, weight) {
    if (!map) return;
    
    // Clear previous line
    if (activePolyline) {
        try {
            if (map.removeLayer) map.removeLayer(activePolyline);
            else if (activePolyline.remove) activePolyline.remove();
        } catch(e) {}
    }
    if (path.length < 2) return; // Need at least 2 points to draw
    
    activePolyline = new mappls.Polyline({
        map: map,
        paths: path,
        strokeColor: color,
        strokeOpacity: 0.9,
        strokeWeight: weight || 6,
        fitbounds: false
    });
}

function handleLocationError(error) {
    console.warn("Geolocation error:", error);
    if (!isSimulating && !isOffline) {
        alert("Unable to fetch location. Please turn on 'Simulate Movement' in the bottom panel.");
    }
}

function startSimulation() {
    stopTracking(); // Ensure we don't duplicate
    
    simInterval = setInterval(() => {
        if (!isTracking || isLocked || isOffline) {
            clearInterval(simInterval);
            return;
        }
        
        simIndex++;
        // Create an arced simulated path
        const simulatedLat = START_LAT + (simIndex * 0.0003);
        const simulatedLng = START_LNG + (simIndex * 0.00015 * Math.sin(simIndex * 0.4));
        
        updatePosition({ lat: simulatedLat, lng: simulatedLng });
    }, 1500); // Trigger every 1.5s
}

function lockRoute() {
    if (routePath.length < 2) {
        alert("Not enough movement recorded to lock a route yet.");
        return;
    }
    
    isLocked = true;
    stopTracking();
    
    // Store polyline metadata in local storage for persistence 
    localStorage.setItem('routeLockPath', JSON.stringify(routePath));
    
    // UI Updates
    document.getElementById('status-badge').textContent = 'Locked';
    document.getElementById('status-badge').className = 'badge locked';
    
    const lockBtn = document.getElementById('btn-lock');
    lockBtn.disabled = true;
    lockBtn.innerHTML = '<span class="icon">🔒</span> Route Locked';
    lockBtn.classList.remove('primary');
    lockBtn.classList.add('secondary');
    
    const returnBtn = document.getElementById('btn-return');
    returnBtn.disabled = false;
    returnBtn.classList.remove('secondary');
    returnBtn.classList.add('primary');
    
    // Re-draw in success (locked) color
    drawPolyline(routePath, '#10b981', 6); 
    
    // Flash tooltip
    const tooltip = document.getElementById('tooltip');
    tooltip.innerHTML = '<p>Route Locked successfully! Ready for return.</p><button id="close-tooltip">✕</button>';
    tooltip.classList.remove('hidden');
    setTimeout(() => { tooltip.classList.add('hidden'); }, 3000);
}

function returnViaSameRoute() {
    if (!isLocked) return;
    
    const savedPathStr = localStorage.getItem('routeLockPath');
    if (!savedPathStr) return;
    
    let savedPath = JSON.parse(savedPathStr);
    let reversedPath = [...savedPath].reverse();
    
    const returnBtn = document.getElementById('btn-return');
    returnBtn.disabled = true;
    returnBtn.innerHTML = '<span class="icon">↩</span> Returning...';

    let returnPathProgress = [];
    let index = 0;
    
    const stepInterval = setInterval(() => {
        if (index >= reversedPath.length) {
            clearInterval(stepInterval);
            returnBtn.innerHTML = '<span class="icon">✅</span> Arrived';
            return;
        }
        
        const pos = reversedPath[index];
        returnPathProgress.push(pos);
        
        if (userMarker && userMarker.setPosition) {
             userMarker.setPosition(pos);
             map.panTo(pos);
        }

        // Visualize return step-by-step
        drawPolyline(returnPathProgress, '#f59e0b', 7);
        
        index++;
    }, 800); // Speedy return mapping
}

// Event Listeners for Bottom Controls
document.getElementById('btn-lock').addEventListener('click', lockRoute);
document.getElementById('btn-return').addEventListener('click', returnViaSameRoute);

document.getElementById('toggle-offline').addEventListener('change', (e) => {
    isOffline = e.target.checked;
    const badge = document.getElementById('status-badge');
    
    if (isOffline) {
        stopTracking();
        badge.textContent = 'Offline';
        badge.className = 'badge offline';
    } else {
        if (!isLocked) {
            badge.textContent = 'Online';
            badge.className = 'badge online';
            startTracking();
        } else {
            badge.textContent = 'Locked';
            badge.className = 'badge locked';
        }
    }
});

document.getElementById('toggle-simulation').addEventListener('change', (e) => {
    isSimulating = e.target.checked;
    if (isSimulating) {
        startSimulation();
    } else {
        stopTracking();
        if (!isOffline && !isLocked) startTracking(); // Fallback to real GPS
    }
});

// Toltip Closer
document.body.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'close-tooltip') {
        document.getElementById('tooltip').classList.add('hidden');
    }
});

// Initialization
window.onload = () => {
    initMap();
    
    // Auto timeout on initial tooltip
    setTimeout(() => {
        document.getElementById('tooltip').classList.add('hidden');
    }, 6000);
};
