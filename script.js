var latestSearch = 0;
var notAvailable = "Not Available";

function connect() {
    var searchTerm = document.getElementById("searchBox").value.trim();
    var status = document.getElementById("searchStatus");
    // Ignore an older response if the user searches again.
    latestSearch = latestSearch + 1;
    var searchNumber = latestSearch;
    document.getElementById("displayArea").textContent = "";

    if (!searchTerm) {
        status.textContent = "Enter a country name to search.";
        document.getElementById("searchBox").focus();
        return;
    }

    status.textContent = "Loading countries…";
    var url = "https://restcountries.conventus.de/v3.1/name/" + encodeURIComponent(searchTerm);

    fetch(url, { signal: AbortSignal.timeout(15000) })
        .then(function (res) {
            if (res.status === 404) return [];
            if (!res.ok) throw new Error("Country request failed");
            return res.json();
        })
        .then(function (data) {
            if (!Array.isArray(data)) throw new Error("Invalid country response");
            if (searchNumber === latestSearch) display(data);
        })
        .catch(function (error) {
            if (searchNumber === latestSearch) {
                status.textContent = requestMessage(error, "country data");
            }
        });
}

function display(data) {
    var oldContent = document.getElementById("displayArea");
    oldContent.textContent = "";
    var status = document.getElementById("searchStatus");

    if (data.length === 0) {
        status.textContent = "No country found. Check the spelling and try again.";
        return;
    }

    status.textContent = "Countries found: " + data.length;

    for (var i = 1; i <= data.length; i++) {
        oldContent.appendChild(countryCard(data[i-1], i));
    }
}

function countryCard(country, index) {
    var newDiv = document.createElement("div");
    newDiv.classList.add("innerStyle");
    var name = country.name || {};
    var code = country.cca2 || country.cca3;
    var panelId = "weather-panel-" + index;

    newDiv.innerHTML = `
        <img class="flag" width="90" height="60" hidden>
        <div class="card-heading">
            <h3>${safeText(name.common)}</h3>
            <p>${safeText(name.official)}</p>
        </div>
        <dl class="details-grid">
            ${detail("Capital", listText(country.capital))}
            ${detail("Population", numberText(country.population))}
            ${detail("Region", country.region)}
            ${detail("Subregion", country.subregion)}
            ${detail("Continent", listText(country.continents))}
            ${detail("Area (km²)", numberText(country.area))}
            ${detail("Currency", currencyText(country.currencies))}
            ${detail("Languages", listText(Object.values(country.languages || {})))}
            ${detail("Country code", code)}
            ${detail("Time zone", listText(country.timezones))}
        </dl>
        <button class="details-button" type="button" aria-expanded="false" aria-controls="${panelId}">More Details</button>
        <section class="weather-panel" id="${panelId}" hidden>
            <h4>Capital city weather · ${safeText(country.capital && country.capital[0])}</h4>
            <div role="status"></div>
        </section>
    `;

    var flag = newDiv.querySelector("img");
    var flagUrl = country.flags && (country.flags.png || country.flags.svg);
    if (flagUrl && flagUrl.startsWith("https://")) {
        flag.src = flagUrl;
        flag.alt = "Flag of " + (name.common || "this country");
        flag.hidden = false;
    } else {
        flag.insertAdjacentText("afterend", "Flag: Not Available");
    }

    var button = newDiv.querySelector("button");
    var panel = newDiv.querySelector(".weather-panel");
    var weatherStatus = panel.querySelector('[role="status"]');

    button.onclick = function () {
        panel.hidden = !panel.hidden;
        button.setAttribute("aria-expanded", !panel.hidden);
        if (panel.hidden) {
            button.textContent = "More Details";
            weatherStatus.textContent = "";
        } else {
            button.textContent = "Close Details";
            connectWeather(country, weatherStatus);
        }
    };

    return newDiv;
}

function connectWeather(country, weatherStatus) {
    var coords = country.capitalInfo && country.capitalInfo.latlng;
    if (!country.capital || !country.capital[0] || !coords ||
        !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) {
        weatherStatus.textContent = "Weather is unavailable because capital city coordinates are missing.";
        return;
    }

    // Each opening has its own message element so an older request cannot overwrite a new one.
    var currentStatus = document.createElement("div");
    currentStatus.textContent = "Loading capital city weather…";
    weatherStatus.appendChild(currentStatus);

    var url = `https://api.open-meteo.com/v1/forecast?latitude=${coords[0]}&longitude=${coords[1]}`
        + "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,surface_pressure"
        + "&temperature_unit=celsius&wind_speed_unit=kmh&timezone=auto";

    fetch(url, { signal: AbortSignal.timeout(15000) })
        .then(function (res) {
            if (!res.ok) throw new Error("Weather request failed");
            return res.json();
        })
        .then(function (data) {
            displayWeather(data, currentStatus);
        })
        .catch(function (error) {
            currentStatus.textContent = requestMessage(error, "capital city weather");
        });
}

function displayWeather(data, weatherStatus) {
    if (!data || !data.current || !Object.keys(data.current).length) {
        weatherStatus.textContent = "Current weather information is unavailable.";
        return;
    }

    var current = data.current;
    var time = current.time ? current.time.replace("T", " ") + " (local time)" : notAvailable;
    weatherStatus.innerHTML = `
        <p class="weather-copy">${safeText(weatherCondition(current.weather_code))}</p>
        <dl class="details-grid">
            ${detail("Temperature", weatherValue(current.temperature_2m, "°C"))}
            ${detail("Feels like", weatherValue(current.apparent_temperature, "°C"))}
            ${detail("Humidity", weatherValue(current.relative_humidity_2m, "%"))}
            ${detail("Wind speed", weatherValue(current.wind_speed_10m, "km/h"))}
            ${detail("Surface pressure", weatherValue(current.surface_pressure, "hPa"))}
        </dl>
        <p>Updated ${safeText(time)}</p>
    `;
}

function weatherCondition(code) {
    if (code === 0) return "☀️ Clear sky";
    else if (code === 1) return "🌤️ Mainly clear";
    else if (code === 2) return "⛅ Partly cloudy";
    else if (code === 3) return "☁️ Overcast";
    else if (code === 45 || code === 48) return "🌫️ Fog";
    else if (code === 51 || code === 53 || code === 55) return "🌦️ Drizzle";
    else if (code === 56 || code === 57) return "🌧️ Freezing drizzle";
    else if (code === 61 || code === 63 || code === 65) return "🌧️ Rain";
    else if (code === 66 || code === 67) return "🌧️ Freezing rain";
    else if (code === 71 || code === 73 || code === 75 || code === 77) return "❄️ Snow";
    else if (code === 80 || code === 81 || code === 82) return "🌧️ Rain showers";
    else if (code === 85 || code === 86) return "🌨️ Snow showers";
    else if (code === 95) return "⛈️ Thunderstorm";
    else if (code === 96 || code === 99) return "⛈️ Thunderstorm with hail";
    else return notAvailable;
}

function detail(label, value) {
    return "<div><dt>" + label + "</dt><dd>" + safeText(value) + "</dd></div>";
}

function safeText(value) {
    // Treat API values as text before including them in innerHTML.
    var text = document.createElement("div");
    text.textContent = value || notAvailable;
    return text.innerHTML;
}

function listText(values) {
    return values && values.length ? values.join(", ") : notAvailable;
}

function currencyText(currencies) {
    var codes = Object.keys(currencies || {});
    var labels = [];

    for (var i = 1; i <= codes.length; i++) {
        var code = codes[i-1];
        var currency = currencies[code];
        labels.push(currency && currency.name ? currency.name + " (" + code + ")" : code);
    }

    return listText(labels);
}

function numberText(value) {
    return Number.isFinite(value) ? value.toLocaleString("en-US") : notAvailable;
}

function weatherValue(value, unit) {
    return Number.isFinite(value) ? value + " " + unit : notAvailable;
}

function requestMessage(error, topic) {
    if (error.name === "TimeoutError") {
        return "The request for " + topic + " is taking too long. Please try again.";
    }
    return "Could not load " + topic + ". Check your connection and try again.";
}
