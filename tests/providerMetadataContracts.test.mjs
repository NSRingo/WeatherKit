import assert from "node:assert/strict";
import test from "node:test";
import { WK2, WK3 } from "@nsringo/weatherkit";
import { Builder, ByteBuffer } from "flatbuffers";

globalThis.$environment = { "surge-version": "test" };
globalThis.$persistentStore = { read: () => null, write: () => true };
globalThis.$argument = { LogLevel: "OFF", Storage: "database" };
const colorfulCloudsRequestUrls = [];
globalThis.$httpClient = {
    get(request, callback) {
        let body;
        if (request.url.includes("api.caiyunapp.com")) {
            colorfulCloudsRequestUrls.push(request.url);
            if (request.url.includes("/realtime")) body = colorfulRealtime;
            else if (request.url.includes("/minutely")) body = colorfulMinutely;
            else if (request.url.includes("/hourly")) body = colorfulHourly;
            else if (request.url.includes("/daily")) body = colorfulDaily;
        } else if (request.url.includes("/v7/weather/now")) body = qWeatherNow;
        else if (request.url.includes("/v7/minutely/5m")) body = qWeatherMinutely;
        else if (request.url.includes("/v7/weather/24h")) body = qWeatherHourly;
        else if (request.url.includes("/v7/weather/10d")) body = qWeatherDaily;

        if (!body) throw new Error(`unexpected request: ${request.url}`);
        callback(null, { headers: {}, status: 200 }, JSON.stringify(body));
    },
};

const [{ default: ColorfulClouds }, { default: QWeather }, { default: WeatherKit }, { default: parseWeatherKitURL }, { default: providerNameToLogo }, { Console }] = await Promise.all([
    import("../src/class/ColorfulClouds.mjs"),
    import("../src/class/QWeather.mjs"),
    import("../src/class/WeatherKit.mjs"),
    import("../src/function/parseWeatherKitURL.mjs"),
    import("../src/function/providerNameToLogo.mjs"),
    import("@nsnanocat/util"),
]);
const WeatherKit2 = WeatherKit.getProcessor("v2");
Console.logLevel = "OFF";

const parameters = {
    country: "CN",
    language: "zh-Hans",
    latitude: 22.537,
    longitude: 113.899,
    version: "v2",
    format: "flatbuffer",
};

test("providerNameToLogo owns empty, Apple, and default-version handling", () => {
    assert.equal(providerNameToLogo(), undefined);
    assert.equal(providerNameToLogo("Apple"), undefined);
    assert.equal(providerNameToLogo("Apple Weather"), undefined);
    assert.equal(providerNameToLogo("WeatherKit"), undefined);
    assert.equal(providerNameToLogo("QWeather"), "https://weatherkit.apple.com/assets/v2/QWeather.png");
    assert.equal(providerNameToLogo("WAQI", "v2"), "https://raw.githubusercontent.com/NSRingo/WeatherKit/main/images/icon/v2/WAQI.png");
    assert.equal(providerNameToLogo("WAQI", "v3"), "https://raw.githubusercontent.com/NSRingo/WeatherKit/main/images/icon/v3/WAQI.png");
});

test("ColorfulClouds maps the API latitude-longitude response order in every weather product", async () => {
    colorfulCloudsRequestUrls.length = 0;
    const provider = new ColorfulClouds(parameters, "token");
    const products = [await provider.CurrentWeather(), await provider.ForecastHourly(1), await provider.Daily(1), await provider.Minutely()];

    for (const product of products) {
        assert.equal(product.metadata.latitude, parameters.latitude);
        assert.equal(product.metadata.longitude, parameters.longitude);
    }
    assert.ok(colorfulCloudsRequestUrls.length > 0);
    for (const requestUrl of colorfulCloudsRequestUrls) {
        assert.equal(new URL(requestUrl).searchParams.get("lang"), "zh_CN");
    }
});

test("ColorfulClouds shares a pending realtime request across weather, air quality and alerts", async t => {
    const payload = structuredClone(colorfulRealtime);
    payload.result.realtime.air_quality = { aqi: { usa: 25, chn: 40 }, pm25: 20 };
    payload.result.alert = { status: "ok", content: [{ alertId: "wind", code: "0501", pubtimestamp: serverTime }] };
    const get = t.mock.method(globalThis.$httpClient, "get", (_, callback) => {
        queueMicrotask(() => callback(null, { status: 200, headers: {} }, JSON.stringify(payload)));
    });
    const provider = new ColorfulClouds(parameters, "token");
    const [weather, air, alerts] = await Promise.all([provider.CurrentWeather(), provider.CurrentAirQuality(true), provider.WeatherAlert()]);
    assert.equal(get.mock.callCount(), 1);
    assert.equal(weather.temperature, 26);
    assert.equal(air.index, 25);
    assert.equal(alerts.alerts[0].identifier, "wind");
    await provider.CurrentWeather();
    assert.equal(get.mock.callCount(), 1);
});

test("ColorfulClouds shares a realtime failure but allows a later retry", async t => {
    const get = t.mock.method(globalThis.$httpClient, "get", (_, callback) => callback(null, { status: 200, headers: {} }, JSON.stringify(colorfulRealtime)));
    get.mock.mockImplementationOnce((_, callback) => callback("offline", { status: 503, headers: {} }, ""));
    const provider = new ColorfulClouds(parameters, "token");
    const [weather, air] = await Promise.all([provider.CurrentWeather(), provider.CurrentAirQuality()]);
    assert.equal(get.mock.callCount(), 1);
    assert.equal(weather.metadata.temporarilyUnavailable, true);
    assert.equal(air.metadata.temporarilyUnavailable, true);
    assert.equal((await provider.CurrentWeather()).temperature, 26);
    assert.equal(get.mock.callCount(), 2);
});

test("ColorfulClouds isolates concurrent realtime requests by provider instance", async t => {
    const get = t.mock.method(globalThis.$httpClient, "get");
    const first = new ColorfulClouds(parameters, "token");
    const second = new ColorfulClouds({ ...parameters, longitude: 120 }, "token");
    await Promise.all([first.CurrentWeather(), second.CurrentWeather()]);
    assert.equal(get.mock.callCount(), 2);
    assert.notEqual(get.mock.calls[0].arguments[0].url, get.mock.calls[1].arguments[0].url);
});

test("ColorfulClouds uses the selected AQI when the description is absent", async t => {
    const payload = structuredClone(colorfulRealtime);
    t.mock.method(globalThis.$httpClient, "get", (_, callback) => callback(null, { status: 200, headers: {} }, JSON.stringify(payload)));
    const realtime = payload.result.realtime;
    realtime.air_quality = { aqi: { usa: 0, chn: 60 }, pm25: 30, pm25_iaqi_chn: 60 };
    const provider = new ColorfulClouds(parameters, "token");
    const usAirQuality = await provider.CurrentAirQuality(true);
    const cnAirQuality = await provider.CurrentAirQuality(false);
    assert.equal(usAirQuality.index, 0);
    assert.equal(usAirQuality.pollutants[0].amount, 30);
    assert.equal(usAirQuality.primaryPollutant, "NOT_AVAILABLE");
    assert.equal(cnAirQuality.index, 60);
    assert.equal(cnAirQuality.primaryPollutant, "PM2_5");

    // 无可用数据或彩云明确返回空描述时，沿用暂不可用的处理。
    for (const airQuality of [undefined, {}, { aqi: { chn: 60 } }, { description: { usa: "" }, aqi: { usa: 0 } }]) {
        realtime.air_quality = airQuality;
        const result = await new ColorfulClouds(parameters, "token").CurrentAirQuality(true);
        assert.equal(result.metadata.temporarilyUnavailable, true);
    }
});

test("ColorfulClouds keeps pollutant concentrations without a US AQI", async t => {
    const payload = structuredClone(colorfulRealtime);
    t.mock.method(globalThis.$httpClient, "get", (_, callback) => callback(null, { status: 200, headers: {} }, JSON.stringify(payload)));
    for (const aqi of [{ chn: 60 }, undefined]) {
        payload.result.realtime.air_quality = { description: { usa: "Moderate" }, aqi, pm25: 30, pm25_iaqi_chn: 60 };
        const airQuality = await new ColorfulClouds(parameters, "token").CurrentAirQuality();
        assert.equal(airQuality.metadata.temporarilyUnavailable, false);
        assert.equal(airQuality.pollutants[0].pollutantType, "PM2_5");
        assert.equal(airQuality.pollutants[0].amount, 30);
    }
});

test("ColorfulClouds generates target-version weather fields before WK3 encoding", async () => {
    const v2 = new ColorfulClouds(parameters, "token");
    const v3 = new ColorfulClouds({ ...parameters, version: "v3" }, "token");
    const currentV2 = await v2.CurrentWeather();
    const currentV3 = await v3.CurrentWeather();
    assert.equal(currentV2.conditionCode, "RAIN");
    assert.deepEqual(currentV3.conditionCode, ["RAIN"]);
    assert.equal(currentV2.windDirection, 135);
    assert.equal(currentV3.windDirection, 135);

    const dailyV2 = await v2.Daily(1);
    const dailyV3 = await v3.Daily(1);
    assert.equal(dailyV2.days[0].conditionCode, "RAIN");
    assert.deepEqual(dailyV3.days[0].conditionCode, ["RAIN"]);
    assert.deepEqual(dailyV3.days[0].daytimeForecast.conditionCode, ["RAIN"]);
    assert.deepEqual(dailyV3.days[0].overnightForecast.conditionCode, ["CLOUDY"]);
    assert.equal(dailyV3.days[0].daytimeForecast.windDirection, 135);
    assert.equal(dailyV3.days[0].overnightForecast.windDirection, 201);

    const hourlyV2 = await v2.ForecastHourly(1);
    const hourlyV3 = await v3.ForecastHourly(1);
    assert.equal(hourlyV2.hours[0].conditionCode, "RAIN");
    assert.deepEqual(hourlyV3.hours[0].conditionCode, ["RAIN"]);
    assert.equal(hourlyV2.hours[0].precipitationAmount, 1);
    assert.deepEqual(hourlyV3.hours[0].precipitationAmount, { expected: 1, minimum: 1, maximum: 1 });
    assert.equal(hourlyV3.hours[0].windDirection, 135);

    assert.deepEqual(roundTripWK3("CurrentWeatherData", currentV3).conditionCode, ["RAIN"]);
    const dailyRoundTrip = roundTripWK3("DailyForecastData", dailyV3).days[0];
    assert.deepEqual(dailyRoundTrip.conditionCode, ["RAIN"]);
    assert.deepEqual(dailyRoundTrip.daytimeForecast.conditionCode, ["RAIN"]);
    assert.deepEqual(dailyRoundTrip.overnightForecast.conditionCode, ["CLOUDY"]);
    assert.deepEqual(roundTripWK3("HourlyForecastData", hourlyV3).hours[0].precipitationAmount, { expected: 1, minimum: 1, maximum: 1 });

    const precipitation = colorfulHourly.result.hourly.precipitation[0];
    const originalAmount = precipitation.value;
    try {
        precipitation.value = 0;
        const zeroV2 = await v2.ForecastHourly(1);
        const zeroV3 = await v3.ForecastHourly(1);
        assert.equal(zeroV2.hours[0].precipitationAmount, 0);
        assert.deepEqual(zeroV3.hours[0].precipitationAmount, { expected: 0, minimum: 0, maximum: 0 });
        assert.deepEqual(roundTripWK3("HourlyForecastData", zeroV3).hours[0].precipitationAmount, { expected: 0, minimum: 0, maximum: 0 });
    } finally {
        precipitation.value = originalAmount;
    }
});

test("WK2 and WK3 omit open end times and preserve the time when rain stops", async t => {
    const payload = structuredClone(colorfulMinutely);
    const rain = Array(85).fill(3.9193);
    payload.result.minutely.precipitation_2h = rain;
    t.mock.method(globalThis.$httpClient, "get", (_, callback) => callback(null, { status: 200, headers: {} }, JSON.stringify(payload)));
    const provider = new ColorfulClouds({ ...parameters, version: "v3" }, "token");

    const ongoing = roundTripWK3("NextHourForecastData", await provider.Minutely());
    assert.equal(ongoing.minutes.length, 85);
    assert.equal(ongoing.condition[0].forecastToken, "CONSTANT");
    assert.deepEqual(ongoing.summary[0].condition, ["RAIN"]);
    assert.equal(ongoing.summary[0].endTime, undefined);
    assert.equal(ongoing.condition[0].endTime, undefined);

    const wk2Provider = new ColorfulClouds(parameters, "token");
    const forecastNextHour = await wk2Provider.Minutely();
    const buffer = new ByteBuffer(WeatherKit2.encode(undefined, { forecastNextHour }));
    const wk2 = WK2.Weather.getRootAsWeather(buffer).forecastNextHour();
    for (const segment of [wk2.summary(0), wk2.condition(0)]) {
        assert.equal(buffer.__offset(segment.bb_pos, 6), 0);
        assert.equal(segment.endTime(), null);
    }

    rain.fill(0, 30);
    const stopping = roundTripWK3("NextHourForecastData", await provider.Minutely());
    const stop = stopping.minutes[30].startTime;
    assert.equal(stopping.condition[0].forecastToken, "STOP");
    assert.deepEqual(stopping.summary.map(segment => segment.endTime), [stop, undefined]);
    assert.deepEqual(stopping.condition.map(segment => segment.endTime), [stop, undefined]);
    const wk2Stopping = roundTrip("forecastNextHour", await wk2Provider.Minutely());
    assert.deepEqual(wk2Stopping.summary.map(segment => segment.endTime), [stop, undefined]);
    assert.deepEqual(wk2Stopping.condition.map(segment => segment.endTime), [stop, undefined]);
});

test("WK2 and WK3 providers preserve FLURRIES and HAIL with version-specific summary types", async t => {
    const snow = structuredClone(colorfulMinutely);
    snow.result.minutely.description = "小雪";
    snow.result.minutely.precipitation_2h = [1, 1, 1];
    const hail = { ...qWeatherMinutely, summary: "冰雹" };
    t.mock.method(globalThis.$httpClient, "get", (request, callback) => {
        const payload = request.url.includes("api.caiyunapp.com") ? snow : hail;
        callback(null, { status: 200, headers: {} }, JSON.stringify(payload));
    });
    for (const [Provider, type, condition] of [[ColorfulClouds, "SNOW", "FLURRIES"], [QWeather, "HAIL", "HAIL"]]) {
        const wk2 = roundTrip("forecastNextHour", await new Provider(parameters, "token").Minutely());
        assert.equal(wk2.summary[0].condition, type);
        assert.equal(wk2.condition.length, 1);
        assert.equal(wk2.condition[0].beginCondition, condition);
        assert.equal(wk2.condition[0].endCondition, condition);
        assert.equal(wk2.condition[0].endTime, undefined);

        const provider = new Provider({ ...parameters, version: "v3" }, "token");
        const forecast = roundTripWK3("NextHourForecastData", await provider.Minutely());
        assert.deepEqual(forecast.summary[0].condition, [type]);
        assert.equal(forecast.condition.length, 1);
        assert.equal(forecast.condition[0].beginCondition, condition);
        assert.equal(forecast.condition[0].endCondition, condition);
        assert.equal(forecast.condition[0].endTime, undefined);
    }
});

test("QWeather serializes provider updateTime as reportedTime in every forecast product", async () => {
    const provider = new QWeather(parameters, "token");
    const expected = Math.trunc(Date.parse(qWeatherHourly.updateTime) / 1000);
    const expectedMinutely = Math.trunc(Date.parse(qWeatherMinutely.updateTime) / 1000);
    const hourly = await provider.Hourly(24);
    const daily = await provider.Daily(10);
    const nextHour = await provider.Minutely();

    assert.equal(hourly.metadata.reportedTime, expected);
    assert.equal(daily.metadata.reportedTime, expected);
    assert.equal(nextHour.metadata.reportedTime, expectedMinutely);
    assert.equal(roundTrip("forecastHourly", hourly).metadata.reportedTime, expected);
    assert.equal(roundTrip("forecastNextHour", nextHour).metadata.reportedTime, expectedMinutely);
});

test("QWeather coordinates from a WK3 weather URL survive forecast encoding", async () => {
    const parsed = parseWeatherKitURL(new URL("https://weatherkit.apple.com/api/v3/weather/zh-Hans/-30.75/119.25?country=CN"));
    const provider = new QWeather({ ...parsed, format: "flatbuffer" }, "token");
    const products = [
        ["CurrentWeatherData", await provider.WeatherNow()],
        ["DailyForecastData", await provider.Daily(10)],
        ["HourlyForecastData", await provider.Hourly(24)],
        ["NextHourForecastData", await provider.Minutely()],
    ];
    for (const [type, product] of products) {
        const { metadata } = roundTripWK3(type, product);
        assert.equal(metadata.latitude, -30.75, type);
        assert.equal(metadata.longitude, 119.25, type);
    }
});

test("QWeather generates target-version weather fields before WK3 encoding", async () => {
    const v2 = new QWeather(parameters, "token");
    const v3 = new QWeather({ ...parameters, version: "v3" }, "token");
    const currentV2 = await v2.WeatherNow();
    const currentV3 = await v3.WeatherNow();
    assert.equal(currentV2.conditionCode, "RAIN");
    assert.deepEqual(currentV3.conditionCode, ["RAIN"]);
    assert.equal(currentV3.windDirection, 180);

    const dailyV2 = await v2.Daily(10);
    const dailyV3 = await v3.Daily(10);
    assert.equal(dailyV2.days[0].daytimeForecast.conditionCode, "RAIN");
    assert.equal(dailyV2.days[0].overnightForecast.conditionCode, "CLOUDY");
    assert.deepEqual(dailyV3.days[0].daytimeForecast.conditionCode, ["RAIN"]);
    assert.deepEqual(dailyV3.days[0].overnightForecast.conditionCode, ["CLOUDY"]);

    const hourlyV2 = await v2.Hourly(24);
    const hourlyV3 = await v3.Hourly(24);
    assert.equal(hourlyV2.hours[0].conditionCode, "RAIN");
    assert.deepEqual(hourlyV3.hours[0].conditionCode, ["RAIN"]);
    assert.equal(hourlyV2.hours[0].precipitationAmount, 1);
    assert.deepEqual(hourlyV3.hours[0].precipitationAmount, { expected: 1, minimum: 1, maximum: 1 });

    assert.deepEqual(roundTripWK3("CurrentWeatherData", currentV3).conditionCode, ["RAIN"]);
    const dailyRoundTrip = roundTripWK3("DailyForecastData", dailyV3).days[0];
    assert.deepEqual(dailyRoundTrip.daytimeForecast.conditionCode, ["RAIN"]);
    assert.deepEqual(dailyRoundTrip.overnightForecast.conditionCode, ["CLOUDY"]);
    assert.deepEqual(roundTripWK3("HourlyForecastData", hourlyV3).hours[0].precipitationAmount, { expected: 1, minimum: 1, maximum: 1 });

    const originalAmount = qWeatherHourly.hourly[0].precip;
    try {
        qWeatherHourly.hourly[0].precip = "0";
        const zeroV2 = await v2.Hourly(24);
        const zeroV3 = await v3.Hourly(24);
        assert.equal(zeroV2.hours[0].precipitationAmount, 0);
        assert.deepEqual(zeroV3.hours[0].precipitationAmount, { expected: 0, minimum: 0, maximum: 0 });
        assert.deepEqual(roundTripWK3("HourlyForecastData", zeroV3).hours[0].precipitationAmount, { expected: 0, minimum: 0, maximum: 0 });
    } finally {
        qWeatherHourly.hourly[0].precip = originalAmount;
    }
});

test("WK2 保留小时降雪强度和降雪量、可空字段及新增子表", () => {
    const hour = roundTrip("forecastHourly", { hours: [{ forecastStart: serverTime, snowfallAmount: 3.25, snowfallIntensity: 7.5, reserved0: 0 }] }).hours[0];
    assert.equal(hour.snowfallAmount, 3.25);
    assert.equal(hour.snowfallIntensity, 7.5);
    assert.equal(hour.reserved0, 0);
    const cta = { label: "更多", url: "https://example.org" };
    const news = roundTrip("news", { placements: [{ priority: 200, placement: "WIND_DETAILS", articles: [{ id: "1", alertIds: [], supportedStorefronts: [], phenomena: [], cta }] }] });
    assert.deepEqual(news.placements[0].articles[0].cta, cta);
    assert.equal(news.placements[0].priority, 200);
    assert.equal(roundTrip("locationInfo", { secondaryName: "区县" }).secondaryName, "区县");
    const eventTexts = [{ language: "zh-CN", message: "预警" }];
    const alert = roundTrip("weatherAlerts", { alerts: [{ area: "地区", eventTexts, responses: ["NONE", "ASSESS", "ALL_CLEAR"], eventOnsetTime: 0, eventEndTime: null }] }).alerts[0];
    assert.equal(alert.area, "地区");
    assert.deepEqual(alert.eventTexts, eventTexts);
    assert.deepEqual(alert.responses, ["NONE", "ASSESS", "ALL_CLEAR"]);
    assert.equal(alert.eventOnsetTime, 0);
    assert.equal("eventEndTime" in alert, false);
    const comparison = roundTrip("historicalComparisons", { comparisons: [{ condition: "UVI", baselineType: "MEAN" }] }).comparisons[0];
    assert.equal(comparison.condition, "UVI");
    assert.equal(comparison.baselineType, "MEAN");
});

function roundTrip(dataSet, data) {
    const rawBody = WeatherKit2.encode(undefined, { [dataSet]: data });
    return WeatherKit2.decode(new ByteBuffer(rawBody), [dataSet])[dataSet];
}

function roundTripWK3(type, data) {
    const builder = new Builder();
    builder.finish(WK3.Codec.encode(type, builder, data));
    return WK3.Codec.decode(type, WK3[type][`getRootAs${type}`](new ByteBuffer(builder.asUint8Array())));
}

const location = [parameters.latitude, parameters.longitude];
const serverTime = 1_784_160_000;

const colorfulRealtime = {
    location,
    result: {
        realtime: {
            apparent_temperature: 30,
            cloudrate: 0.5,
            humidity: 0.8,
            precipitation: { local: { intensity: 1 } },
            pressure: 100_000,
            skycon: "MODERATE_RAIN",
            status: "ok",
            temperature: 26,
            visibility: 10,
            wind: { direction: 135.4, speed: 3 },
        },
        server_time: serverTime,
    },
    server_time: serverTime,
    status: "ok",
};

const colorfulHourly = {
    location,
    result: {
        hourly: {
            apparent_temperature: [{ value: 30 }],
            cloudrate: [{ value: 0.5 }],
            humidity: [{ value: 0.8 }],
            precipitation: [{ probability: 80, value: 1 }],
            pressure: [{ value: 100_000 }],
            skycon: [{ datetime: "2026-07-16T09:00:00+08:00", value: "MODERATE_RAIN" }],
            status: "ok",
            temperature: [{ value: 26 }],
            visibility: [{ value: 10 }],
            wind: [{ direction: 135.4, speed: 3 }],
        },
        server_time: serverTime,
    },
    status: "ok",
};

const colorfulDaily = {
    location,
    result: {
        daily: {
            cloudrate: [{ avg: 0.8 }],
            humidity: [{ max: 0.9, min: 0.7 }],
            precipitation: [{ avg: 1, probability: 80 }],
            precipitation_08h_20h: [{ avg: 2, probability: 70 }],
            precipitation_20h_32h: [{ avg: 3, probability: 60 }],
            skycon: [{ date: "2026-07-16T00:00:00+08:00", value: "MODERATE_RAIN" }],
            skycon_08h_20h: [{ value: "MODERATE_RAIN" }],
            skycon_20h_32h: [{ value: "CLOUDY" }],
            status: "ok",
            temperature: [{ max: 30, min: 25 }],
            temperature_08h_20h: [{ max: 30, min: 27 }],
            temperature_20h_32h: [{ max: 28, min: 25 }],
            visibility: [{ max: 20, min: 5 }],
            wind: [{ avg: { speed: 3 }, max: { speed: 5 } }],
            wind_08h_20h: [{ avg: { direction: 135.4, speed: 3 }, max: { speed: 5 } }],
            wind_20h_32h: [{ avg: { direction: 200.6, speed: 2 }, max: { speed: 4 } }],
        },
    },
    server_time: serverTime,
    status: "ok",
};

const colorfulMinutely = {
    location,
    result: {
        minutely: {
            description: "未来一小时有雨",
            precipitation_2h: [0.2, 0.3],
            probability: [0.8, 0.8, 0.8, 0.8],
            status: "ok",
        },
    },
    server_time: serverTime,
    status: "ok",
};

const qWeatherNow = {
    code: "200",
    fxLink: "https://www.qweather.com/",
    now: {
        cloud: "50",
        dew: "24",
        feelsLike: "28",
        humidity: "80",
        precip: "1.0",
        pressure: "1000",
        pubTime: "2026-07-16T08:00:00+08:00",
        temp: "26",
        text: "中雨",
        vis: "10",
        wind360: "180",
        windSpeed: "3",
    },
};

const qWeatherHourly = {
    code: "200",
    fxLink: "https://www.qweather.com/",
    hourly: [
        {
            cloud: "50",
            dew: "24",
            fxTime: "2026-07-16T09:00:00+08:00",
            humidity: "80",
            pop: "80",
            precip: "1.0",
            pressure: "1000",
            temp: "26",
            text: "中雨",
            wind360: "180",
            windSpeed: "3",
        },
    ],
    updateTime: "2026-07-16T08:00:00+08:00",
};

const qWeatherDaily = {
    code: "200",
    daily: [
        {
            fxDate: "2026-07-16",
            moonPhase: "满月",
            moonrise: "20:00",
            moonset: "06:00",
            sunrise: "05:48",
            sunset: "19:10",
            tempMax: "30",
            tempMin: "25",
            textDay: "中雨",
            textNight: "阴",
            uvIndex: "5",
            wind360Day: "180",
            wind360Night: "200",
            windSpeedDay: "3",
            windSpeedNight: "2",
        },
    ],
    fxLink: "https://www.qweather.com/",
    updateTime: qWeatherHourly.updateTime,
};

const qWeatherMinutely = {
    code: "200",
    fxLink: "https://www.qweather.com/",
    minutely: [
        {
            fxTime: "2026-07-16T08:05:00+08:00",
            precip: "0.2",
        },
    ],
    summary: "未来一小时有小雨",
    updateTime: "2026-07-16T08:00:37+08:00",
};

test("WK3 JSON uses scalar values and the v3 logo for both providers", async () => {
    for (const Provider of [ColorfulClouds, QWeather]) {
        const provider = new Provider({ ...parameters, version: "v3", format: "json" }, "token");
        const nextHour = await provider.Minutely();
        assert.equal(typeof nextHour.summary[0].condition, "string");
        assert.match(nextHour.metadata.providerLogo, /\/v3\//);
        const hourly = Provider === QWeather ? await provider.Hourly(24) : await provider.ForecastHourly(1);
        assert.equal(typeof hourly.hours[0].conditionCode, "string");
        assert.equal(typeof hourly.hours[0].precipitationAmount, "number");
    }
});
