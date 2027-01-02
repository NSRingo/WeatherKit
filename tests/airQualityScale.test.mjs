import assert from "node:assert/strict";
import test from "node:test";
import { ByteBuffer } from "flatbuffers";

globalThis.$environment = { "surge-version": "test" };
globalThis.$persistentStore = { read: () => null, write: () => true };
globalThis.$argument = { LogLevel: "OFF", Storage: "database" };

const [{ default: AirQuality }, { default: QWeather }, { default: WAQI }, { default: WeatherKit }, { Console }] = await Promise.all([import("../src/class/AirQuality.mjs"), import("../src/class/QWeather.mjs"), import("../src/class/WAQI.mjs"), import("../src/class/WeatherKit.mjs"), import("@nsnanocat/util")]);
const WeatherKit2 = WeatherKit.getProcessor("v2");
Console.logLevel = "OFF";

test("all built-in AQ algorithms use Apple versionless scale aliases", () => {
    const expectedScales = {
        UBA: "UBA",
        EU_EAQI: "EU.EAQI",
        HJ6332012: "HJ6332012",
        HJ6332025_DRAFT: "HJ6332012",
        EPA_NowCast: "EPA_NowCast",
        WAQI_InstantCast_US: "EPA_NowCast",
        WAQI_InstantCast_CN: "HJ6332012",
        WAQI_InstantCast_CN_25_DRAFT: "HJ6332012",
        HK_AQHI: "HK.AQHI",
        CA_AQHI: "CA.AQHI",
        CN_DEATH_AQHI: "CN.AQHI",
        CN_DEATH_HK_AQHI: "CN.AQHI",
        AQHI_Multi_CN: "CA.AQHI",
        AQHI_Multi_CN_HK: "CA.AQHI",
    };

    for (const [algorithm, expectedScale] of Object.entries(expectedScales)) {
        assert.equal(AirQuality.ToWeatherKitScale(AirQuality.Config.Scales[algorithm].weatherKitScale), expectedScale, algorithm);
    }
});

test("scale helpers match dotted aliases without rewriting them", () => {
    assert.equal(AirQuality.ScaleMatches("EU.EAQI", "EU.EAQI"), true);
    assert.equal(AirQuality.ScaleMatches("EU.EAQI.2414", "EU.EAQI"), true);
    assert.equal(AirQuality.ScaleMatches("EU.EAQI.beta", "EU.EAQI"), false);
    assert.equal(AirQuality.ToWeatherKitScale({ name: "HK.AQHI", version: "2414" }), "HK.AQHI.2414");
});

test("response processing does not rewrite scale identifiers", () => {
    assert.equal(AirQuality.NormalizeScaleIdentifier, undefined);
});

test("calculated EU AQI keeps its numeric fields and current scale through FlatBuffer encoding", () => {
    const airQuality = AirQuality.Pollutants2AQI(
        {
            metadata: { providerName: "test" },
            pollutants: [{ pollutantType: "PM2_5", amount: 25, units: "MICROGRAMS_PER_CUBIC_METER" }],
        },
        {},
        { algorithm: "EU_EAQI" },
    );

    assert.equal(Number.isFinite(airQuality.index), true);
    assert.equal(Number.isFinite(airQuality.categoryIndex), true);
    assert.equal(airQuality.scale, "EU.EAQI");

    const rawBody = WeatherKit2.encode(undefined, { airQuality });
    const decoded = WeatherKit2.decode(new ByteBuffer(rawBody), ["airQuality"]).airQuality;

    assert.equal(decoded.index, airQuality.index);
    assert.equal(decoded.categoryIndex, airQuality.categoryIndex);
    assert.equal(decoded.scale, "EU.EAQI");
});

test("WAQI normalizes category and stable scale alias before WeatherKit encoding", async () => {
    globalThis.$httpClient = {
        get(request, callback) {
            assert.match(request.url, /api2\.waqi\.info\/feed\/geo:/);
            callback(
                null,
                { headers: {}, status: 200 },
                JSON.stringify({
                    status: "ok",
                    data: {
                        aqi: "42",
                        city: { geo: [22.5, 113.9], name: "test", url: "https://example.com" },
                        dominentpol: "pm25",
                        idx: "1",
                        time: { v: 1_784_271_600 },
                    },
                }),
            );
        },
    };

    const airQuality = await new WAQI({ country: "CN", language: "zh-Hans", latitude: 22.5, longitude: 113.9, version: "v2" }, "test-token").AQI2();

    assert.equal(airQuality.index, 42);
    assert.equal(airQuality.categoryIndex, 1);
    assert.equal(airQuality.isSignificant, false);
    assert.equal(airQuality.primaryPollutant, "PM2_5");
    assert.equal(airQuality.scale, "EPA_NowCast");
});

test("QWeather derives a valid category when its index level is null", async () => {
    globalThis.$httpClient = {
        get(request, callback) {
            assert.match(request.url, /airquality\/v1\/current/);
            callback(
                null,
                { headers: {}, status: 200 },
                JSON.stringify({
                    indexes: [{ aqi: "46", code: "us-epa", level: null, primaryPollutant: { code: "pm25" } }],
                    pollutants: [
                        {
                            code: "pm25",
                            concentration: { unit: "μg/m3", value: 12 },
                            subIndexes: [{ aqi: 46, code: "us-epa" }],
                        },
                    ],
                }),
            );
        },
    };

    const airQuality = await new QWeather({ country: "US", language: "en", latitude: 40.7, longitude: -74, version: "v2" }, "test-token").CurrentAirQuality();

    assert.equal(airQuality.index, 46);
    assert.equal(airQuality.categoryIndex, 1);
    assert.equal(airQuality.scale, "EPA_NowCast");
});

async function qWeatherPollutants(pollutants) {
    const original = globalThis.$httpClient;
    const body = JSON.stringify({ indexes: [{ code: "tw-me", aqi: 106, level: "3" }], pollutants });
    globalThis.$httpClient = { get: (_, callback) => callback(null, { status: 200, headers: {} }, body) };
    try {
        return await new QWeather({ country: "TW", language: "zh-Hant", latitude: 25, longitude: 121.5, version: "v3" }, "test-token").CurrentAirQuality();
    } finally {
        globalThis.$httpClient = original;
    }
}

test("QWeather preserves particulate concentrations for both micro symbols and cubic metre spellings", async () => {
    const { ugm3 } = AirQuality.Config.Units.WeatherKit;
    for (const unit of ["μg/m3", "μg/m³", "µg/m3", "µg/m³"]) {
        const { pollutants } = await qWeatherPollutants([
            { code: "pm2p5", concentration: { unit, value: 41 } },
            { code: "pm10", concentration: { unit, value: 51 } },
        ]);
        const [pm25, pm10] = pollutants;
        assert.deepEqual([pm25.amount, pm25.units], [41, ugm3], unit);
        assert.deepEqual([pm10.amount, pm10.units], [51, ugm3], unit);
    }
});

test("QWeather converts both milligram spellings once and preserves gas conversions", async () => {
    const { ugm3, ppb } = AirQuality.Config.Units.WeatherKit;
    for (const unit of ["mg/m3", "mg/m³"]) {
        const result = await qWeatherPollutants([{ code: "co", concentration: { unit, value: 0.5 } }]);
        assert.equal(result.pollutants[0].units, ugm3, unit);
        assert.equal(result.pollutants[0].amount, 500, unit);
        assert.deepEqual(AirQuality.FixPollutantsUnits(result).pollutants, result.pollutants);
    }
    const { pollutants } = await qWeatherPollutants([
        { code: "co", concentration: { unit: "ppm", value: 0.44 } },
        { code: "o3", concentration: { unit: "ppb", value: 48 } },
    ]);
    const [co, ozone] = pollutants;
    assert.deepEqual([co.amount, co.units], [440, ppb]);
    assert.deepEqual([ozone.amount, ozone.units], [48, ppb]);
});

test("QWeather uses the exact historical air endpoint", async () => {
    let historicalAirRequest;
    globalThis.$httpClient = {
        get(request, callback) {
            historicalAirRequest = request;
            callback(null, { headers: {}, status: 200 }, JSON.stringify({ code: "204" }));
        },
    };

    const provider = new QWeather({ country: "CN", language: "zh-Hans", latitude: 39.9, longitude: 116.4, version: "v2" }, "test-token", "abc.qweatherapi.com");
    await provider.YesterdayAirQuality({ id: "101010100", iso: "CN" });

    const url = new URL(historicalAirRequest.url);
    assert.equal(url.origin, "https://abc.qweatherapi.com");
    assert.equal(url.pathname, "/v7/historical/air");
    assert.equal(url.searchParams.get("location"), "101010100");
    assert.match(url.searchParams.get("date"), /^\d{8}$/);
    assert.equal(historicalAirRequest.headers["X-QW-Api-Key"], "test-token");
    assert.equal(provider.Version, "5.3.1");
});

test("air-quality comparison rejects unavailable category sentinels", () => {
    const { UNKNOWN } = AirQuality.Config.CompareCategoryIndexes;
    for (const pair of [
        [-1, 2],
        [0, 2],
        [null, 2],
        [2, -1],
        [2, undefined],
    ]) {
        assert.equal(AirQuality.CompareCategoryIndexes(...pair), UNKNOWN, JSON.stringify(pair));
    }
});
