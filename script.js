// Import Firebase modules
import { 
    getFirestore, 
    doc, 
    setDoc, 
    getDoc, 
    collection, 
    query, 
    where, 
    getDocs,
    updateDoc,
    writeBatch,
    serverTimestamp 
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Global variables
let currentUser = null;
let watchId = null;
let map = null;
let marker = null;

// DOM Elements
const step1 = document.getElementById('step1');
const step2 = document.getElementById('step2');
const step3 = document.getElementById('step3');
const usernameInput = document.getElementById('username');
const continueBtn = document.getElementById('continueBtn');
const usernameError = document.getElementById('usernameError');
const usernameSuccess = document.getElementById('usernameSuccess');
const loadingSpinner = document.getElementById('loadingSpinner');
const allowLocationBtn = document.getElementById('allowLocationBtn');
const skipLocationBtn = document.getElementById('skipLocationBtn');
const locationPermissionMessage = document.getElementById('locationPermissionMessage');
const liveTrackingToggle = document.getElementById('liveTrackingToggle');
const themeToggle = document.getElementById('themeToggle');
const mapPreview = document.getElementById('mapPreview');
const locationContent = document.getElementById('locationContent');

// Username validation requirements
const requirements = {
    length: document.getElementById('req-length'),
    chars: document.getElementById('req-chars'),
    unique: document.getElementById('req-unique')
};

// Initialize the app
document.addEventListener('DOMContentLoaded', () => {
    checkExistingSession();
    setupEventListeners();
    loadTheme();
});

// Check if user has existing session
async function checkExistingSession() {
    const savedUserData = sessionStorage.getItem('currentUser');
    if (savedUserData) {
        try {
            currentUser = JSON.parse(savedUserData);
            const refreshed = await refreshSessionLocationIfAllowed();
            if (!refreshed) {
                loadUserDashboard();
            }
        } catch (error) {
            console.error('Error checking session:', error);
        }
    }
}

async function refreshSessionLocationIfAllowed() {
    if (!currentUser || !currentUser.locationPermissionGranted) {
        return false;
    }

    const permissionState = await getGeolocationPermissionState();
    if (permissionState !== 'granted') {
        return false;
    }

    try {
        const position = await getCurrentPosition();
        const refreshedUser = { ...currentUser };
        await processLocationData(position, refreshedUser, false);
        loadUserDashboard();
        return true;
    } catch (error) {
        console.warn('Session location refresh skipped:', error);
        return false;
    }
}

// Setup event listeners
function setupEventListeners() {
    usernameInput.addEventListener('input', validateUsername);
    continueBtn.addEventListener('click', handleContinue);
    allowLocationBtn.addEventListener('click', () => requestLocation(true));
    skipLocationBtn.addEventListener('click', () => requestLocation(true));
    liveTrackingToggle.addEventListener('change', handleLiveTracking);
    themeToggle.addEventListener('click', toggleTheme);
}

async function getGeolocationPermissionState() {
    if (!navigator.permissions?.query) {
        return 'prompt';
    }

    try {
        const status = await navigator.permissions.query({ name: 'geolocation' });
        return status.state;
    } catch (error) {
        console.warn('Permission query failed:', error);
        return 'prompt';
    }
}

// Validate username as user types
async function validateUsername() {
    const username = usernameInput.value.trim();
    const errors = [];
    
    // Check length
    const isValidLength = username.length >= 3 && username.length <= 20;
    updateRequirement(requirements.length, isValidLength);
    if (!isValidLength) errors.push('Length must be 3-20 characters');
    
    // Check characters
    const isValidChars = /^[a-zA-Z0-9_.]+$/.test(username);
    updateRequirement(requirements.chars, isValidChars);
    if (!isValidChars) errors.push('Only letters, numbers, dots, and underscores allowed');
    
    // Check if username is not empty
    if (username.length === 0) {
        errors.push('Username cannot be empty');
    }
    
    // If basic validation passes, check uniqueness
    if (isValidLength && isValidChars && username.length > 0) {
        loadingSpinner.classList.remove('hidden');
        const isUnique = await checkUsernameUnique(username);
        updateRequirement(requirements.unique, isUnique);
        if (!isUnique) errors.push('Username already taken');
        loadingSpinner.classList.add('hidden');
    }
    
    // Update UI based on validation
    if (errors.length === 0 && username.length >= 3) {
        continueBtn.disabled = false;
        usernameError.textContent = '';
        usernameSuccess.textContent = 'Username available!';
    } else {
        continueBtn.disabled = true;
        usernameError.textContent = errors.join('. ');
        usernameSuccess.textContent = '';
    }
}

// Update requirement indicator
function updateRequirement(element, isValid) {
    if (isValid) {
        element.classList.add('valid');
        element.classList.remove('invalid');
    } else {
        element.classList.add('invalid');
        element.classList.remove('valid');
    }
}

// Check if username is unique in Firestore
async function checkUsernameUnique(username) {
    try {
        const db = window.db;
        const userRef = doc(db, 'usernameIndex', username);
        const userDoc = await getDoc(userRef);
        return !userDoc.exists();
    } catch (error) {
        console.error('Error checking username:', error);
        return false;
    }
}

// Handle continue button click
async function handleContinue() {
    const username = usernameInput.value.trim();
    
    // Double-check uniqueness before proceeding
    const isUnique = await checkUsernameUnique(username);
    if (!isUnique) {
        usernameError.textContent = 'This username is already taken. Please choose another.';
        return;
    }
    
    // Store username in session
    sessionStorage.setItem('username', username);
    
    // Show consent modal
    step1.classList.remove('active');
    step2.classList.remove('hidden');

    if (!isSecureGeolocationContext()) {
        locationPermissionMessage.textContent = 'Location requires HTTPS or localhost. Open this site securely and try again.';
        return;
    }

    const permissionState = await getGeolocationPermissionState();

    if (permissionState === 'granted') {
        locationPermissionMessage.textContent = '';
        requestLocation(true);
        return;
    }

    if (permissionState === 'denied') {
        locationPermissionMessage.textContent = 'Location access is blocked for this site. Reload and allow location when the browser asks.';
        return;
    }

    locationPermissionMessage.textContent = '';
    requestLocation(true);
}

// Request location permission
async function requestLocation(allow) {
    if (!allow) {
        allow = true;
    }

    locationPermissionMessage.textContent = '';
    step2.classList.add('hidden');
    loadingSpinner.classList.remove('hidden');
    
    const username = sessionStorage.getItem('username');
    const userData = await collectUserInfo(username);
    
    if (allow) {
        try {
            if (!navigator.geolocation) {
                throw new Error('Geolocation not supported');
            }
            
            const position = await getCurrentPosition();
            await processLocationData(position, userData, false);
        } catch (error) {
            console.error('Location error:', error);
            locationPermissionMessage.textContent = getLocationErrorMessage(error);
            showLocationFallback();
            step2.classList.remove('hidden');
            loadingSpinner.classList.add('hidden');
            return;
        }
    } else {
        locationPermissionMessage.textContent = 'Location access is blocked for this site.';
        showLocationFallback();
        step2.classList.remove('hidden');
        loadingSpinner.classList.add('hidden');
        return;
    }
    
    loadingSpinner.classList.add('hidden');
    loadUserDashboard();
}

// Get current position
function getCurrentPosition() {
    return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        });
    });
}

function isSecureGeolocationContext() {
    if (window.isSecureContext) {
        return true;
    }

    const hostname = window.location.hostname;
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

function getLocationErrorMessage(error) {
    if (!isSecureGeolocationContext()) {
        return 'Location requires HTTPS or localhost. Open this site securely and try again.';
    }

    if (error?.code === error.PERMISSION_DENIED || error?.name === 'NotAllowedError') {
        return 'Location access is blocked for this site. Reload and allow location when the browser asks.';
    }

    if (error?.code === error.POSITION_UNAVAILABLE) {
        return 'Location could not be determined right now. Please try again.';
    }

    if (error?.code === error.TIMEOUT) {
        return 'Location request timed out. Please try again.';
    }

    return 'Location could not be fetched. Please try again.';
}

// Process location data
async function processLocationData(position, userData, isLiveUpdate = false) {
    const { latitude, longitude, accuracy, altitude, heading, speed } = position.coords;
    
    userData.latitude = latitude;
    userData.longitude = longitude;
    userData.accuracy = accuracy;
    userData.altitude = altitude || null;
    userData.heading = heading || null;
    userData.speed = speed || null;
    userData.locationPermissionGranted = true;
    
    // Get reverse geocoding
    try {
        const locationInfo = await reverseGeocode(latitude, longitude);
        userData.city = locationInfo.city;
        userData.region = locationInfo.region;
        userData.country = locationInfo.country;
    } catch (error) {
        console.error('Reverse geocoding error:', error);
    }
    
    if (!isLiveUpdate) {
        userData.liveTrackingEnabled = false;
    }
    
    userData.updatedAt = new Date().toISOString();
    currentUser = userData;
    sessionStorage.setItem('currentUser', JSON.stringify(userData));
    
    try {
        await saveUserToFirebase(userData);
    } catch (error) {
        console.error('Firebase save failed:', error);
    }
    
    if (!isLiveUpdate) {
        showLocationOnMap(latitude, longitude);
    }
}

// Reverse geocoding using OpenStreetMap
async function reverseGeocode(lat, lon) {
    try {
        const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`
        );
        const data = await response.json();
        
        return {
            city: data.address.city || data.address.town || data.address.village || '',
            region: data.address.state || data.address.region || '',
            country: data.address.country || ''
        };
    } catch (error) {
        console.error('Geocoding error:', error);
        return { city: '', region: '', country: '' };
    }
}

// Show location on map
function showLocationOnMap(lat, lon) {
    mapPreview.classList.remove('hidden');
    
    if (!map) {
        map = L.map('mapPreview').setView([lat, lon], 13);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
        }).addTo(map);
    } else {
        map.setView([lat, lon], 13);
    }
    
    if (marker) {
        marker.remove();
    }
    
    marker = L.marker([lat, lon]).addTo(map);
    setTimeout(() => {
        map.invalidateSize();
    }, 100);
    
    // Update location content
    updateLocationDisplay(lat, lon);
}

// Update location display
function updateLocationDisplay(lat, lon) {
    locationContent.innerHTML = `
        <div class="info-item">
            <span class="label">Latitude:</span>
            <span>${lat.toFixed(6)}</span>
        </div>
        <div class="info-item">
            <span class="label">Longitude:</span>
            <span>${lon.toFixed(6)}</span>
        </div>
    `;
}

// Show fallback when location fails
function showLocationFallback() {
    locationContent.innerHTML = `
        <p class="no-location">Location access was denied or failed.</p>
        <button id="retryLocationBtn" class="btn secondary" type="button">Retry</button>
    `;
    const retryButton = document.getElementById('retryLocationBtn');
    if (retryButton) {
        retryButton.addEventListener('click', () => requestLocation(true));
    }
}

// Collect user information
async function collectUserInfo(username) {
    const sessionId = generateSessionId();
    
    return {
        uniqueUsername: username,
        sessionId: sessionId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        userAgent: navigator.userAgent,
        platform: navigator.platform,
        language: navigator.language,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        screenWidth: window.screen.width,
        screenHeight: window.screen.height,
        locationPermissionGranted: false,
        liveTrackingEnabled: false,
        latitude: null,
        longitude: null,
        accuracy: null,
        city: '',
        region: '',
        country: ''
    };
}

// Generate session ID
function generateSessionId() {
    return 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// Save user to Firebase
async function saveUserToFirebase(userData) {
    try {
        const db = window.db;
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', userData.uniqueUsername), userData);
        batch.set(doc(db, 'usernameIndex', userData.uniqueUsername), {
            username: userData.uniqueUsername,
            updatedAt: userData.updatedAt
        });
        await batch.commit();
        currentUser = userData;
        sessionStorage.setItem('currentUser', JSON.stringify(userData));
        console.log('User data saved successfully');
    } catch (error) {
        console.error('Error saving user:', error);
        throw error;
    }
}

// Load user dashboard
function loadUserDashboard() {
    step1.classList.remove('active');
    step2.classList.add('hidden');
    step3.classList.remove('hidden');
    
    // Update dashboard with user data
    document.getElementById('displayUsername').textContent = currentUser.uniqueUsername;
    document.getElementById('sessionId').textContent = currentUser.sessionId;
    document.getElementById('createdAt').textContent = formatDate(currentUser.createdAt);
    document.getElementById('updatedAt').textContent = formatDate(currentUser.updatedAt);
    document.getElementById('userAgent').textContent = truncateString(currentUser.userAgent, 50);
    document.getElementById('platform').textContent = currentUser.platform;
    document.getElementById('language').textContent = currentUser.language;
    document.getElementById('timezone').textContent = currentUser.timezone;
    document.getElementById('screenRes').textContent = `${currentUser.screenWidth}x${currentUser.screenHeight}`;
    
    // Update permission status
    const permissionBadge = document.getElementById('permissionStatus');
    if (currentUser.locationPermissionGranted) {
        permissionBadge.textContent = 'Granted';
        permissionBadge.className = 'badge success';
    } else {
        permissionBadge.textContent = 'Not Granted';
        permissionBadge.className = 'badge warning';
    }
    
    // Update tracking status
    const trackingBadge = document.getElementById('trackingStatus');
    if (currentUser.liveTrackingEnabled) {
        trackingBadge.textContent = 'Active';
        trackingBadge.className = 'badge success';
        liveTrackingToggle.checked = true;
    } else {
        trackingBadge.textContent = 'Off';
        trackingBadge.className = 'badge';
    }
    
    // Show location if available
    if (
        currentUser.latitude !== null &&
        currentUser.latitude !== undefined &&
        currentUser.longitude !== null &&
        currentUser.longitude !== undefined
    ) {
        locationContent.innerHTML = '';
        showLocationOnMap(currentUser.latitude, currentUser.longitude);
        
        // Add location details
        const locationDetails = document.createElement('div');
        locationDetails.className = 'location-details';
        locationDetails.innerHTML = `
            <div class="info-item">
                <span class="label">Accuracy:</span>
                <span>${currentUser.accuracy} meters</span>
            </div>
            <div class="info-item">
                <span class="label">City:</span>
                <span>${currentUser.city || 'N/A'}</span>
            </div>
            <div class="info-item">
                <span class="label">Region:</span>
                <span>${currentUser.region || 'N/A'}</span>
            </div>
            <div class="info-item">
                <span class="label">Country:</span>
                <span>${currentUser.country || 'N/A'}</span>
            </div>
        `;
        locationContent.appendChild(locationDetails);
    }
}

// Handle live tracking toggle
async function handleLiveTracking(event) {
    const enabled = event.target.checked;
    
    if (!currentUser.locationPermissionGranted) {
        event.target.checked = false;
        alert('Location permission not granted. Please enable location first.');
        return;
    }
    
    currentUser.liveTrackingEnabled = enabled;
    document.getElementById('trackingStatus').textContent = enabled ? 'Active' : 'Off';
    document.getElementById('trackingStatus').className = enabled ? 'badge success' : 'badge';
    
    if (enabled) {
        startLiveTracking();
    } else {
        stopLiveTracking();
    }
    
    // Update Firebase
    try {
        const db = window.db;
        await updateDoc(doc(db, 'users', currentUser.uniqueUsername), {
            liveTrackingEnabled: enabled,
            updatedAt: new Date().toISOString()
        });
    } catch (error) {
        console.error('Error updating live tracking:', error);
    }
}

// Start live tracking
function startLiveTracking() {
    if (watchId) return;
    
    watchId = navigator.geolocation.watchPosition(
        async (position) => {
            await processLocationData(position, currentUser, true);
        },
        (error) => {
            console.error('Live tracking error:', error);
            stopLiveTracking();
        },
        {
            enableHighAccuracy: true,
            timeout: 5000,
            maximumAge: 0
        }
    );
}

// Stop live tracking
function stopLiveTracking() {
    if (watchId) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
    }
}

// Toggle theme
function toggleTheme() {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    themeToggle.textContent = isDark ? '☀️ Light Mode' : '🌙 Dark Mode';
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
}

// Load saved theme
function loadTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-mode');
        themeToggle.textContent = '☀️ Light Mode';
    }
}

// Helper functions
function formatDate(dateString) {
    return new Date(dateString).toLocaleString();
}

function truncateString(str, maxLength) {
    if (str.length <= maxLength) return str;
    return str.substr(0, maxLength) + '...';
}

// Clean up on page unload
window.addEventListener('beforeunload', () => {
    stopLiveTracking();
});
