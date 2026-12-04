/*  API URLs and initial settings */

// API for searching cities
const GEOCODING_URL =
    "https://geocoding-api.open-meteo.com/v1/search";

// API for getting weather information
const FORECAST_URL =
    "https://api.open-meteo.com/v1/forecast";

// Local sample data for offline testing
const SAMPLE_SEARCH_URL = "./data/search.json";
const SAMPLE_FORECAST_URL = "./data/forecast.json";
// Cache duration: thirty minutes
const CACHE_DURATION = 30 * 60 * 1000;


/* 2. selecting HTML elements */

// search form
const searchForm = document.querySelector("#search-form");

// city name input
const cityInput = document.querySelector("#city-input");

// search button
const searchButton = document.querySelector("#search-button");

// search results area
const searchResults = document.querySelector("#search-results");

// message area
const messageArea = document.querySelector("#message-area");

// main weather section
const weatherSection = document.querySelector("#weather-section");

// recent cities section
const recentSection = document.querySelector("#recent-section");

// container for recent cities
const recentCitiesContainer =
    document.querySelector("#recent-cities");

// current weather card
const currentCard = document.querySelector("#current-card");

// temperature unit button
const unitButton = document.querySelector("#unit-button");


/* application state variables */

// city selected by the user
let selectedCity = null;

// weather data for the selected city
let currentWeatherData = null;

// check the selected temperature unit
let isFahrenheit =
    localStorage.getItem("weather-unit") === "fahrenheit";


/* temperature conversion */

// convert Celsius to Fahrenheit
function toFahrenheit(celsius) {

    return (celsius * 9 / 5) + 32;

}


// display temperature with the selected unit
function formatTemperature(value) {

    if (
        value === null ||
        value === undefined ||
        Number.isNaN(Number(value))
    ) {
        return "—";
    }

    let temperature = Number(value);

    // convert the temperature if Fahrenheit is selected
    if (isFahrenheit) {

        temperature = toFahrenheit(temperature);

    }

    let unit = isFahrenheit ? "°F" : "°C";

    return `${Math.round(temperature)}${unit}`;

}


/*  displaying messages */

// display a message on the page
function showMessage(message, type = "info") {

    // clear the previous message
    messageArea.innerHTML = "";

    // create a new element
    const paragraph = document.createElement("p");

    // set the message class
    paragraph.className = type;

    // set the message text
    paragraph.textContent = message;

    // add the message to the page
    messageArea.appendChild(paragraph);

}


// clear messages
function clearMessage() {

    messageArea.innerHTML = "";

}


/* creating the city search URL */

// create the URL for the city search API
function createGeocodingUrl(cityName) {

    const parameters = new URLSearchParams({

        name: cityName,

        count: "5",

        language: "fa",

        format: "json"

    });

    return `${GEOCODING_URL}?${parameters.toString()}`;

}


/*  getting cities from the API */


// search for a city by name
async function searchCities(cityName) {

    try {

        const url = createGeocodingUrl(cityName);

        // Try the real API first
        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("خطا در دریافت اطلاعات شهرها");
        }

        const data = await response.json();

        return data.results || [];

    } catch (error) {

        // Use local sample data if the API is unavailable
        const sampleResponse = await fetch(SAMPLE_SEARCH_URL);

        if (!sampleResponse.ok) {
            throw new Error("سرویس جستجو و فایل نمونه در دسترس نیست");
        }

        const sampleData = await sampleResponse.json();

        const normalizedCity = cityName.trim().toLowerCase();

        // The sample data is for New York only
        const isNewYork =
            normalizedCity.includes("new york") ||
            normalizedCity.includes("نیویورک");

            if (!isNewYork) {
                throw new Error("در حالت آفلاین فقط اطلاعات نمونه نیویورک موجود است");
}

        // Mark the result as sample data
        return (sampleData.results || []).map(city => ({
            ...city,
            isSample: true
        }));

    }

}



/*  creating the cache key */

// create a cache key based on the city coordinates
function createCacheKey(city) {

    return `weather-cache-${city.latitude}-${city.longitude}`;

}


/* reading data from LocalStorage */

// get the saved data
function readWeatherCache(city) {

    const cacheKey = createCacheKey(city);

    const savedValue = localStorage.getItem(cacheKey);

    // return null if no data is saved
    if (!savedValue) {

        return null;

    }

    try {

        return JSON.parse(savedValue);

    } catch (error) {

        // remove invalid saved data
        localStorage.removeItem(cacheKey);

        return null;

    }

}


/*  saving weather data */

// save the data with the time it was received
function saveWeatherCache(city, weatherData) {

    const cacheKey = createCacheKey(city);

    const cacheObject = {

        fetchedAt: Date.now(),

        data: weatherData

    };

    localStorage.setItem(

        cacheKey,

        JSON.stringify(cacheObject)

    );

}


/* checking cache validity */

// check if the data is less than thirty minutes old
function isCacheFresh(cacheObject) {

    if (
        !cacheObject ||
        !cacheObject.fetchedAt ||
        !cacheObject.data
    ) {

        return false;

    }

    const currentTime = Date.now();

    const dataAge = currentTime - cacheObject.fetchedAt;

    return dataAge < CACHE_DURATION;

}

/*  creating the weather API URL */

// create the URL for the weather API
function createForecastUrl(city) {

    const parameters = new URLSearchParams({

        latitude: city.latitude,

        longitude: city.longitude,

        current: [
            "temperature_2m",
            "apparent_temperature",
            "relative_humidity_2m",
            "wind_speed_10m",
            "weather_code",
            "is_day"
        ].join(","),

        daily: [
            "weather_code",
            "temperature_2m_max",
            "temperature_2m_min",
            "precipitation_probability_max"
        ].join(","),

        timezone: "auto",

        forecast_days: "7"

    });

    return `${FORECAST_URL}?${parameters.toString()}`;

}


/* getting weather data */

// get weather data from the cache or API
async function getWeather(city) {

    // check the cache first
    const savedCache = readWeatherCache(city);

    // use the data if it is less than thirty minutes old
    if (isCacheFresh(savedCache)) {

        return {

            data: savedCache.data,

            fromCache: true,

            isStale: false,

            fetchedAt: savedCache.fetchedAt

        };

    }

    try {

        // create the request URL
        const url = createForecastUrl(city);

        // send a request to the API
        const response = await fetch(url);

        // check if the request was successful
        if (!response.ok) {

            throw new Error("خطا در دریافت وضعیت هوا");

        }

        // convert the response to JSON
        const data = await response.json();

        // check if the required data is available
        if (!data.current || !data.daily) {

            throw new Error("اطلاعات آب و هوا ناقص است");

        }

        // save the new data
        saveWeatherCache(city, data);

        return {

            data: data,

            fromCache: false,

            isStale: false,

            fetchedAt: Date.now()

        };

    } catch (error) {

        // use old data if the request fails and cached data is available
        if (savedCache && savedCache.data) {

            return {

                data: savedCache.data,

                fromCache: true,

                isStale: true,

                fetchedAt: savedCache.fetchedAt

            };

        }

        // throw the error if no data is available
        throw error;

    }

}


/* converting weather codes to descriptions and icons */

// weather code information
function getWeatherInfo(code) {

    const weatherMap = {

        0: {
            description: "صاف",
            icon: "☀️"
        },

        1: {
            description: "کمی ابری",
            icon: "🌤️"
        },

        2: {
            description: "کمی ابری",
            icon: "⛅"
        },

        3: {
            description: "ابری",
            icon: "☁️"
        },

        45: {
            description: "مه",
            icon: "🌫️"
        },

        48: {
            description: "مه",
            icon: "🌫️"
        },

        51: {
            description: "نم‌نم باران",
            icon: "🌦️"
        },

        53: {
            description: "نم‌نم باران",
            icon: "🌦️"
        },

        55: {
            description: "نم‌نم باران",
            icon: "🌦️"
        },

        56: {
            description: "نم‌نم باران",
            icon: "🌦️"
        },

        57: {
            description: "نم‌نم باران",
            icon: "🌦️"
        },

        61: {
            description: "باران",
            icon: "🌧️"
        },

        63: {
            description: "باران",
            icon: "🌧️"
        },

        65: {
            description: "باران",
            icon: "🌧️"
        },

        66: {
            description: "باران",
            icon: "🌧️"
        },

        67: {
            description: "باران",
            icon: "🌧️"
        },

        71: {
            description: "برف",
            icon: "🌨️"
        },

        73: {
            description: "برف",
            icon: "🌨️"
        },

        75: {
            description: "برف",
            icon: "❄️"
        },

        77: {
            description: "برف",
            icon: "❄️"
        },

        80: {
            description: "رگبار باران",
            icon: "🌦️"
        },

        81: {
            description: "رگبار باران",
            icon: "🌧️"
        },

        82: {
            description: "رگبار باران",
            icon: "⛈️"
        },

        85: {
            description: "رگبار برف",
            icon: "🌨️"
        },

        86: {
            description: "رگبار برف",
            icon: "🌨️"
        },

        95: {
            description: "رعد و برق",
            icon: "⛈️"
        },

        96: {
            description: "رعد و برق",
            icon: "⛈️"
        },

        99: {
            description: "رعد و برق",
            icon: "⛈️"
        }

    };

    // return a default value if the code is not found
    return weatherMap[code] || {

        description: "نامشخص",

        icon: "❔"

    };

}


/*  formatting the update time */

// format the time using the Persian locale
function formatReceivedTime(timestamp) {

    return new Date(timestamp).toLocaleTimeString(

        "fa-IR",

        {

            hour: "2-digit",

            minute: "2-digit"

        }

    );

}


/*  displaying the current weather */

// display the current weather for the city
function renderCurrentWeather(city, weatherData) {

    const current = weatherData.current;

    // get the weather description and icon
    const info = getWeatherInfo(current.weather_code);

    // display the city and country names
    document.querySelector("#location-title").textContent =
        `${city.name}، ${city.country}`;

    // display the city location
    document.querySelector("#current-location").textContent =
        `${city.admin1 || ""} ${city.country || ""}`;

    // display the weather description
    document.querySelector("#current-description").textContent =
        info.description;

    // display the weather icon
    document.querySelector("#current-icon").textContent =
        info.icon;

    // display the current temperature
    document.querySelector("#current-temperature").textContent =
        formatTemperature(current.temperature_2m);

    // display the feels-like temperature
    document.querySelector("#apparent-temperature").textContent =
        formatTemperature(current.apparent_temperature);

    // display humidity
    document.querySelector("#humidity").textContent =
        `${current.relative_humidity_2m}%`;

    // display wind speed using the unit from the API
    document.querySelector("#wind-speed").textContent =
        `${current.wind_speed_10m} ${weatherData.current_units.wind_speed_10m}`;

    // change the card class based on day or night
    currentCard.classList.toggle(
        "day-theme",
        current.is_day === 1
    );

    currentCard.classList.toggle(
        "night-theme",
        current.is_day === 0
    );

}

/*  displaying the seven-day forecast */

// create and display the seven-day forecast cards
function renderForecast(weatherData) {

    const daily = weatherData.daily;

    const forecastList =
        document.querySelector("#forecast-list");

    // clear the previous cards
    forecastList.innerHTML = "";

    // loop through the seven-day data
    for (let i = 0; i < daily.time.length; i++) {

        // get the weather information
        const info = getWeatherInfo(daily.weather_code[i]);

        // get the day name
        const dayName = i === 0

            ? "امروز"

            : new Date(
                `${daily.time[i]}T12:00:00`
            ).toLocaleDateString(

                "fa-IR",

                {
                    weekday: "long"
                }

            );


        // create a forecast card
        const card = document.createElement("article");

        card.className = "forecast-card";


        // create the day title
        const dayTitle = document.createElement("h3");

        dayTitle.textContent = dayName;


        // create the weather icon
        const icon = document.createElement("div");

        icon.className = "forecast-icon";

        icon.textContent = info.icon;


        // create the weather description
        const description = document.createElement("p");

        description.className = "forecast-description";

        description.textContent = info.description;


        // create the temperature section
        const temperatures = document.createElement("div");

        temperatures.className = "forecast-temperatures";


        // create the maximum temperature
        const maxTemperature = document.createElement("span");

        maxTemperature.textContent =
            formatTemperature(daily.temperature_2m_max[i]);


        // create the minimum temperature
        const minTemperature = document.createElement("span");

        minTemperature.className = "forecast-low";

        minTemperature.textContent =
            formatTemperature(daily.temperature_2m_min[i]);


        // place both temperatures together
        temperatures.append(
            maxTemperature,
            minTemperature
        );


        // create the precipitation information
        const precipitation = document.createElement("p");

        precipitation.className = "precipitation";

        precipitation.textContent =
            `احتمال بارش: ${daily.precipitation_probability_max[i] ?? "—"}٪`;


        // add the elements to the card
        card.append(

            dayTitle,

            icon,

            description,

            temperatures,

            precipitation

        );


        // add the card to the page
        forecastList.appendChild(card);

    }

}


/* displaying all city weather information */

// display all received weather information
function renderWeather(city, result) {

    // save the selected city
    selectedCity = city;

    // save the weather data
    currentWeatherData = result.data;

    // display the current weather
    renderCurrentWeather(city, result.data);

    // display the seven-day forecast
    renderForecast(result.data);

    // display the data update time
    document.querySelector("#updated-time").textContent =
        `زمان دریافت اطلاعات: ${formatReceivedTime(result.fetchedAt)}`;

    // show the weather section
    weatherSection.classList.remove("hidden");


    // show a warning if the data comes from an old cache
    if (result.isStale) {

        showMessage(

            `ارتباط با سرویس برقرار نشد؛ اطلاعات قدیمی این شهر نمایش داده شده است. زمان دریافت: ${formatReceivedTime(result.fetchedAt)}`,

            "warning"

        );

    }

    // show a message if the data comes from a valid cache
    else if (result.fromCache) {

        showMessage(

            `اطلاعات از حافظه موقت نمایش داده شد. زمان دریافت: ${formatReceivedTime(result.fetchedAt)}`,

            "success"

        );

    }

    // show a message if fresh data comes from the API
    else {

        showMessage(

            "اطلاعات آب و هوا با موفقیت دریافت شد.",

            "success"

        );

    }

    // add the city to recent cities
    addRecentCity(city);

}


/*  saving the five most recent cities */

// add a city to the recent cities list
function addRecentCity(city) {

    // get the saved cities
    let recentCities = JSON.parse(

        localStorage.getItem("recent-cities") || "[]"

    );

    // remove duplicate cities based on coordinates
    recentCities = recentCities.filter(item =>

        !(
            item.latitude === city.latitude &&
            item.longitude === city.longitude
        )

    );

    // add the new city to the beginning of the array
    recentCities.unshift(city);

    // keep only the five most recent cities
    recentCities = recentCities.slice(0, 5);

    // save the cities in LocalStorage
    localStorage.setItem(

        "recent-cities",

        JSON.stringify(recentCities)

    );

    // update the recent cities display
    renderRecentCities();

}


/* displaying recent cities */

// display the recent city buttons
function renderRecentCities() {

    const recentCities = JSON.parse(

        localStorage.getItem("recent-cities") || "[]"

    );

    // clear the previous buttons
    recentCitiesContainer.innerHTML = "";

    // show or hide the recent cities section
    recentSection.classList.toggle(

        "hidden",

        recentCities.length === 0

    );

    // create a button for each city
    recentCities.forEach(city => {

        const button = document.createElement("button");

        button.type = "button";

        button.className = "city-button";

        button.textContent =
            `${city.name}، ${city.country}`;

        // select the city without searching again
        button.addEventListener("click", function() {

            selectCity(city);

        });

        recentCitiesContainer.appendChild(button);

    });

}


/* displaying city search results */

// display the cities returned by the API
function renderSearchResults(cities) {

    // clear the previous results
    searchResults.innerHTML = "";

    // show the results section
    searchResults.classList.remove("hidden");

    // create the results title
    const title = document.createElement("p");

    title.textContent = "شهر موردنظر را انتخاب کنید:";

    searchResults.appendChild(title);


    // create a container for the buttons
    const list = document.createElement("div");

    list.className = "search-results-list";


    // loop through the found cities
    cities.forEach(city => {

        const button = document.createElement("button");

        button.type = "button";

        button.className = "city-button";

        // display the city, region, and country
        button.textContent =

            `${city.name}، ${city.admin1 || "—"}، ${city.country || "—"}`;


        // select the city when clicked
        button.addEventListener("click", function() {

            selectCity(city);

        });


        list.appendChild(button);

    });


    searchResults.appendChild(list);

}
/* selecting a city and getting its weather */

// get the weather data for the selected city
async function selectCity(city) {

    // hide the search results
    searchResults.classList.add("hidden");

    // disable the search button
    searchButton.disabled = true;

    showMessage(

        "در حال دریافت اطلاعات آب و هوا...",

        "info"

    );

    try {

        // get the weather data
        const result = await getWeather(city);

        // display the weather data
        renderWeather(city, result);

    } catch (error) {

        // display an error message
        showMessage(

            "دریافت اطلاعات آب و هوا ممکن نشد. اتصال اینترنت را بررسی کنید.",

            "error"

        );

    } finally {

        // enable the search button again
        searchButton.disabled = false;

    }

}


/* handling the search form */

// run the code when the form is submitted
searchForm.addEventListener("submit", async function(event) {

    // prevent the page from reloading
    event.preventDefault();

    // get the city name and remove extra spaces
    const cityName = cityInput.value.trim();


    // check that the input is not empty
    if (!cityName) {

        showMessage(

            "لطفاً نام شهر را وارد کنید.",

            "error"

        );

        cityInput.focus();

        return;

    }


    // disable the search button
    searchButton.disabled = true;

    // hide the previous results
    searchResults.classList.add("hidden");

    showMessage(

        "در حال جستجوی شهر...",

        "info"

    );


    try {

        // search for cities
        const cities = await searchCities(cityName);


        // handle the case when no city is found
        if (cities.length === 0) {

            showMessage(

                "شهری با این نام پیدا نشد.",

                "error"

            );

            return;

        }


        // handle the case when only one city is found
        if (cities.length === 1) {

            await selectCity(cities[0]);

        }

        // handle the case when multiple cities are found
        else {

            renderSearchResults(cities);

            showMessage(

                "چند شهر با این نام پیدا شد. لطفاً یکی را انتخاب کنید.",

                "info"

            );

        }

    } catch (error) {

        // handle city search errors
        showMessage(

            "جستجوی شهر با مشکل روبه‌رو شد. اتصال اینترنت را بررسی کنید.",

            "error"

        );

    } finally {

        // enable the search button
        searchButton.disabled = false;

    }

});


/* changing the temperature unit */

// run the code when the unit button is clicked
unitButton.addEventListener("click", function() {

    // toggle the temperature unit
    isFahrenheit = !isFahrenheit;


    // save the user's selection
    localStorage.setItem(

        "weather-unit",

        isFahrenheit ? "fahrenheit" : "celsius"

    );


    // update the button text
    unitButton.textContent = isFahrenheit

        ? "نمایش با °C"

        : "نمایش با °F";


    // display the data again using the new unit
    // no new API request is sent
    if (selectedCity && currentWeatherData) {

        renderCurrentWeather(

            selectedCity,

            currentWeatherData

        );

        renderForecast(currentWeatherData);

    }

});


/*  initializing the application */

// set up the page when the website loads
function initializeApp() {

    // set the button text based on the saved unit
    unitButton.textContent = isFahrenheit

        ? "نمایش با °C"

        : "نمایش با °F";


    // display the recent cities
    renderRecentCities();

}


// run the initialization function
initializeApp();