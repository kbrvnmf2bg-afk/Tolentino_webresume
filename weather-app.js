// OpenWeatherMap API Configuration
const API_KEY = 'YOUR_OPENWEATHERMAP_API_KEY'; // Get free key from https://openweathermap.org/api
const BASE_URL = 'https://api.openweathermap.org/data/2.5';

// DOM Elements
const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const geoBtn = document.getElementById('geoBtn');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const weatherContainer = document.getElementById('weatherContainer');
const suggestionsDiv = document.getElementById('suggestions');

// Event Listeners
searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') searchWeather();
});

searchInput.addEventListener('input', debounce(handleSearch, 300));

// Search weather by city name or coordinates
async function searchWeather() {
    const query = searchInput.value.trim();
    
    if (!query) {
        showError('Please enter a city name or coordinates');
        return;
    }

    if (!API_KEY || API_KEY === 'YOUR_OPENWEATHERMAP_API_KEY') {
        showError('API key not configured. Please add your OpenWeatherMap API key to weather-app.js');
        return;
    }

    showLoading();
    clearError();
    suggestionsDiv.classList.remove('show');

    try {
        // Check if query is coordinates (lat,lon)
        const coordMatch = query.match(/^(-?\d+\.?\d*)\s*,\s*(-?\d+\.?\d*)$/);
        
        let weatherData;
        if (coordMatch) {
            const [, lat, lon] = coordMatch;
            weatherData = await fetchWeatherByCoordinates(lat, lon);
        } else {
            weatherData = await fetchWeatherByCity(query);
        }

        if (weatherData) {
            displayWeather(weatherData);
            searchInput.value = '';
        }
    } catch (err) {
        showError(err.message);
    } finally {
        hideLoading();
    }
}

// Fetch weather by city name
async function fetchWeatherByCity(city) {
    const url = `${BASE_URL}/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`;
    const response = await fetch(url);
    
    if (!response.ok) {
        if (response.status === 404) {
            throw new Error('City not found');
        }
        throw new Error('Failed to fetch weather data');
    }

    const data = await response.json();
    return data;
}

// Fetch weather by coordinates
async function fetchWeatherByCoordinates(lat, lon) {
    const url = `${BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
    const response = await fetch(url);
    
    if (!response.ok) {
        throw new Error('Failed to fetch weather data');
    }

    return await response.json();
}

// Get current location
function getCurrentLocation() {
    if (!navigator.geolocation) {
        showError('Geolocation is not supported by your browser');
        return;
    }

    showLoading();
    clearError();

    navigator.geolocation.getCurrentPosition(
        async (position) => {
            try {
                const { latitude, longitude } = position.coords;
                const weatherData = await fetchWeatherByCoordinates(latitude, longitude);
                displayWeather(weatherData);
            } catch (err) {
                showError(err.message);
            } finally {
                hideLoading();
            }
        },
        (err) => {
            hideLoading();
            showError(`Geolocation error: ${err.message}`);
        }
    );
}

// Handle search input with suggestions
async function handleSearch(e) {
    const query = e.target.value.trim();
    
    if (query.length < 2) {
        suggestionsDiv.classList.remove('show');
        return;
    }

    if (!API_KEY || API_KEY === 'YOUR_OPENWEATHERMAP_API_KEY') {
        return;
    }

    try {
        // Limit search to direct geocoding for suggestions
        const url = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(query)}&limit=5&appid=${API_KEY}`;
        const response = await fetch(url);
        const cities = await response.json();

        if (cities.length > 0) {
            displaySuggestions(cities);
        } else {
            suggestionsDiv.classList.remove('show');
        }
    } catch (err) {
        console.error('Suggestion error:', err);
    }
}

// Display city suggestions
function displaySuggestions(cities) {
    suggestionsDiv.innerHTML = cities.map((city, index) => `
        <div class="suggestion-item" onclick="selectSuggestion('${city.name}', '${city.country}', ${city.lat}, ${city.lon})">
            <strong>${city.name}</strong>, ${city.country} ${city.state ? `(${city.state})` : ''}
        </div>
    `).join('');
    suggestionsDiv.classList.add('show');
}

// Select a suggestion
async function selectSuggestion(name, country, lat, lon) {
    showLoading();
    clearError();
    suggestionsDiv.classList.remove('show');

    try {
        const weatherData = await fetchWeatherByCoordinates(lat, lon);
        displayWeather(weatherData);
        searchInput.value = '';
    } catch (err) {
        showError(err.message);
    } finally {
        hideLoading();
    }
}

// Display weather data
function displayWeather(data) {
    const { name, sys, main, weather, wind, visibility, clouds, dt, timezone } = data;

    // Current weather
    document.getElementById('cityName').textContent = `${name}, ${sys.country}`;
    document.getElementById('dateTime').textContent = formatDateTime(dt, timezone);
    document.getElementById('temperature').textContent = `${Math.round(main.temp)}°C`;
    document.getElementById('feelsLike').textContent = `${Math.round(main.feels_like)}°C`;
    document.getElementById('humidity').textContent = `${main.humidity}%`;
    document.getElementById('windSpeed').textContent = `${(wind.speed * 3.6).toFixed(1)} km/h`;
    document.getElementById('pressure').textContent = `${main.pressure} mb`;
    document.getElementById('visibility').textContent = `${(visibility / 1000).toFixed(1)} km`;
    document.getElementById('weatherDesc').textContent = weather[0].description;
    document.getElementById('weatherIcon').textContent = getWeatherEmoji(weather[0].main);
    document.getElementById('uvIndex').textContent = getUVIndex(weather[0].main);

    // Fetch 5-day forecast and hourly data
    fetchForecast(data.coord.lat, data.coord.lon, name);

    weatherContainer.classList.remove('hidden');
}

// Fetch 5-day forecast
async function fetchForecast(lat, lon, cityName) {
    try {
        const url = `${BASE_URL}/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`;
        const response = await fetch(url);
        const data = await response.json();

        displayForecast(data.list);
        displayHourly(data.list);
    } catch (err) {
        console.error('Forecast error:', err);
    }
}

// Display 5-day forecast
function displayForecast(forecastData) {
    const dailyForecasts = {};
    
    // Group forecasts by day
    forecastData.forEach(item => {
        const date = new Date(item.dt * 1000);
        const day = date.toDateString();
        
        if (!dailyForecasts[day]) {
            dailyForecasts[day] = [];
        }
        dailyForecasts[day].push(item);
    });

    // Get one forecast per day (midday)
    const forecastCards = Object.values(dailyForecasts).slice(0, 5).map(dayData => {
        const midday = dayData.reduce((closest, item) => {
            const hour = new Date(item.dt * 1000).getHours();
            const closestHour = new Date(closest.dt * 1000).getHours();
            return Math.abs(hour - 12) < Math.abs(closestHour - 12) ? item : closest;
        });

        const date = new Date(midday.dt * 1000);
        const temps = dayData.map(d => d.main.temp);
        const minTemp = Math.round(Math.min(...temps));
        const maxTemp = Math.round(Math.max(...temps));

        return `
            <div class="forecast-card">
                <div class="date">${date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</div>
                <div class="icon">${getWeatherEmoji(midday.weather[0].main)}</div>
                <div class="temp-range">${minTemp}° - ${maxTemp}°C</div>
                <div class="description">${midday.weather[0].main}</div>
            </div>
        `;
    });

    document.getElementById('forecast').innerHTML = forecastCards.join('');
}

// Display hourly forecast
function displayHourly(forecastData) {
    const hourlyCards = forecastData.slice(0, 8).map(item => {
        const date = new Date(item.dt * 1000);
        const hour = date.getHours();
        const temp = Math.round(item.main.temp);

        return `
            <div class="hourly-card">
                <div class="time">${String(hour).padStart(2, '0')}:00</div>
                <div class="icon">${getWeatherEmoji(item.weather[0].main)}</div>
                <div class="temp">${temp}°C</div>
                <div class="condition">${item.weather[0].main}</div>
            </div>
        `;
    });

    document.getElementById('hourly').innerHTML = hourlyCards.join('');
}

// Utility Functions

function getWeatherEmoji(weatherMain) {
    const emojiMap = {
        'Clear': '☀️',
        'Clouds': '☁️',
        'Rain': '🌧️',
        'Drizzle': '🌦️',
        'Thunderstorm': '⛈️',
        'Snow': '❄️',
        'Mist': '🌫️',
        'Smoke': '💨',
        'Haze': '🌫️',
        'Dust': '🌪️',
        'Fog': '🌫️',
        'Sand': '🌪️',
        'Ash': '🌋',
        'Squall': '💨',
        'Tornado': '🌪️'
    };
    return emojiMap[weatherMain] || '🌤️';
}

function getUVIndex(weatherMain) {
    // Simplified UV index based on weather
    const uvMap = {
        'Clear': 'High',
        'Clouds': 'Low',
        'Rain': 'Low',
        'Thunderstorm': 'Low',
        'Snow': 'Low',
        'Mist': 'Low'
    };
    return uvMap[weatherMain] || 'Moderate';
}

function formatDateTime(timestamp, timezone) {
    const date = new Date(timestamp * 1000);
    const options = {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    };
    return date.toLocaleDateString('en-US', options);
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

function showLoading() {
    loading.classList.remove('hidden');
    weatherContainer.classList.add('hidden');
}

function hideLoading() {
    loading.classList.add('hidden');
}

function showError(message) {
    error.textContent = message;
    error.classList.add('show');
}

function clearError() {
    error.classList.remove('show');
}
