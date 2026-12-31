import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { WK2, WK3 } from "@nsringo/weatherkit";
import { Builder, ByteBuffer } from "flatbuffers";

// 用当前渠道的真实脚本回放天气响应，缺少构建产物时测试必须失败。
// Replay the current channel's scripts and fail when a bundle is missing.
const suffix = process.env.CHANNEL === "dev" ? ".dev" : "";
const responseBundle = new URL(`../dist/response${suffix}.bundle.js`, import.meta.url);
const requestBundle = new URL(`../dist/request${suffix}.bundle.js`, import.meta.url);

const fixture = new Uint8Array(readFileSync(new URL("./fixtures/wk3-aq.synthetic.bin", import.meta.url)));

const wk2Empty = (() => {
    const builder = new Builder();
    WK2.Weather.startWeather(builder);
    builder.finish(WK2.Weather.endWeather(builder));
    return builder.asUint8Array();
})();

const realtimePayload = {
    status: "ok",
    result: {
        realtime: {
            status: "ok",
            air_quality: {
                obs_time: "2026-11-06T08:00:00+08:00",
                description: { usa: "Moderate", chn: "良" },
                aqi: { usa: 87, chn: 60 },
                pm25: 30,
                pm10: 40,
                o3: 50,
                no2: 20,
                so2: 5,
                co: 0.5,
            },
            cloudrate: 0.25,
            skycon: "CLEAR_DAY",
            humidity: 0.65,
            precipitation: { local: { intensity: 0 } },
            pressure: 101300,
            temperature: 27,
            apparent_temperature: 28,
            visibility: 10,
            wind: { direction: 90, speed: 3 },
        },
    },
    location: [31.25, 121.5],
};
const hourlyPayload = { status: "ok", result: { hourly: { status: "ok", air_quality: { aqi: [{ value: { usa: 25, chn: 20 } }] } } } };

function replayGlobals({ url, body, withProviders = false }) {
    globalThis.$environment = { "surge-version": "test" };
    globalThis.$persistentStore = { read: () => null, write: () => true };
    globalThis.$script = { startTime: Date.now() / 1000 };
    globalThis.$request = { method: "GET", headers: {}, url };
    globalThis.$response = { status: 200, headers: { "Content-Type": "application/vnd.apple.flatbuffer" }, body };
    globalThis.$argument = {
        LogLevel: "OFF",
        Storage: "Argument",
        DataSets: ["airQuality", "currentWeather", "forecastNextHour", "weatherAlerts"],
        AirQuality: {
            Current: { Index: { Provider: "ColorfulCloudsUS", Replace: ["EPA_NowCast"] }, Pollutants: { Provider: "ColorfulClouds", Units: { Replace: [] } } },
            Comparison: { ReplaceWhenCurrentChange: true, Yesterday: { IndexProvider: "ColorfulCloudsUS" } },
        },
    };
    globalThis.$httpClient = {
        get: (request, callback) => {
            if (!withProviders) assert.fail(`unexpected provider fetch: ${request.url}`);
            const payload = request.url.includes("realtime") ? realtimePayload : request.url.includes("hourly") ? hourlyPayload : {};
            callback(null, { status: 200, headers: {} }, JSON.stringify(payload));
        },
    };
}

async function replay(bundleUrl, tag) {
    const output = await new Promise((resolve, reject) => {
        globalThis.$done = resolve;
        import(`${bundleUrl.href}?replay=${tag}`).catch(reject);
    });
    assert.ok(output.body instanceof Uint8Array);
    assert.equal(output.response, undefined);
    return output;
}

test("bundle replaces WK3 AQ via canned providers and keeps other roots", async () => {
    replayGlobals({
        url: "https://weatherkit.apple.com/api/v3/weather/en-US/31.25/121.5?country=CN&dataSets=airQuality,currentWeather,forecastNextHour,weatherAlerts",
        body: fixture.slice(),
        withProviders: true,
    });
    const output = await replay(responseBundle, "aq-replace");
    const aq = WK3.Weather.getRootAsWeather(new ByteBuffer(output.body)).airQuality();
    assert.equal(aq.index(), 87);
    assert.equal(aq.categoryIndex(), 2);
    assert.equal(aq.previousDayComparison(), 2);
    assert.match(aq.metadata().providerName(), /彩云天气/, "providerName retains the injected provider attribution");
    assert.equal(output.body.length > fixture.length, true, "replaced AQ child grows the buffer");
});

test("bundle preserves the original package when WK3 AQ decode fails", async () => {
    const bytes = fixture.slice();
    const bb = new ByteBuffer(bytes);
    const aq = WK3.Weather.getRootAsWeather(bb).airQuality();
    new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint16(aq.bb_pos - bb.readInt32(aq.bb_pos), bb.readUint16(aq.bb_pos - bb.readInt32(aq.bb_pos)) + 2, true);
    replayGlobals({
        url: "https://weatherkit.apple.com/api/v3/weather/en-US/31.25/121.5?country=CN&dataSets=airQuality,currentWeather",
        body: bytes,
    });
    const output = await replay(responseBundle, "aq-rejected");
    assert.deepEqual(output.body, bytes);
});

test("bundle passes WK3 through untouched when AQ is not requested", async () => {
    replayGlobals({
        url: "https://weatherkit.apple.com/api/v3/weather/en-US/31.25/121.5?country=CN&dataSets=forecastNextHour",
        body: fixture.slice(),
    });
    const output = await replay(responseBundle, "aq-not-requested");
    assert.deepEqual(output.body, fixture);
});

test("bundle processes WK3 when only AQ and current weather are requested", async () => {
    replayGlobals({
        url: "https://weatherkit.apple.com/api/v3/weather/en-US/31.25/121.5?country=CN&dataSets=airQuality,currentWeather",
        body: fixture.slice(),
        withProviders: true,
    });
    const output = await replay(responseBundle, "release-v3");
    const aq = WK3.Weather.getRootAsWeather(new ByteBuffer(output.body)).airQuality();
    assert.equal(aq.index(), 87);
    assert.match(aq.metadata().providerName(), /彩云天气/);
});

test("bundle keeps the WK2 path byte-identical without injections", async () => {
    replayGlobals({
        url: "https://weatherkit.apple.com/api/v2/weather/en-US/31.25/121.5?dataSets=currentWeather",
        body: wk2Empty.slice(),
    });
    globalThis.$argument.DataSets = [];
    const output = await replay(responseBundle, "release-v2");
    assert.deepEqual(output.body, wk2Empty);
});

test("bundles process a naturally-JSON WK3 response and never negotiate Accept", async () => {
    const original = { currentWeather: { metadata: { providerName: "Apple", temporarilyUnavailable: false }, temperature: 20, conditionCode: "RAIN", retainedField: 42 }, unknown: { conditionCode: "untouched" } };
    replayGlobals({
        url: "https://weatherkit.apple.com/api/v3/weather/zh-Hans/22.54/114.06?country=CN&dataSets=currentWeather",
        body: new Uint8Array(),
        withProviders: true,
    });
    globalThis.$request.headers = { "User-Agent": "WeatherKit_Weather_macOS_Version_27.3", accept: "application/vnd.apple.flatbuffer" };
    const negotiated = await new Promise((resolve, reject) => {
        globalThis.$done = resolve;
        import(`${requestBundle.href}?replay=wk3-json-passive`).catch(reject);
    });
    assert.equal(negotiated.headers.Accept, undefined, "request bundle must not negotiate JSON");
    assert.equal(negotiated.headers.accept, "application/vnd.apple.flatbuffer");
    globalThis.$request = negotiated;
    globalThis.$response = { status: 200, headers: { "Content-Type": "application/json", ETag: "old" }, body: JSON.stringify(original) };
    const output = await new Promise((resolve, reject) => {
        globalThis.$done = resolve;
        import(`${responseBundle.href}?replay=wk3-json-response`).catch(reject);
    });
    assert.equal(typeof output.body, "string", "JSON response keeps a text body");
    const body = JSON.parse(output.body);
    assert.equal(body.currentWeather.temperature, 27);
    assert.equal(body.currentWeather.conditionCode, "CLEAR");
    assert.equal(body.currentWeather.metadata.providerName, "彩云天气");
    assert.equal(body.currentWeather.retainedField, 42);
    assert.deepEqual(body.unknown, original.unknown);
    assert.equal(output.headers.ETag, undefined);
    assert.equal(output.headers["Cache-Control"], "no-store");
});

for (const [storage, shouldReplace] of [
    [undefined, false],
    ["PersistentStore", false],
    ["Argument", true],
    ["database", true],
]) {
    test(`panel data sets and provider follow ${storage ?? "default"} precedence`, async () => {
        const original = { currentWeather: { metadata: { providerName: "Apple", temporarilyUnavailable: false }, temperature: 20, conditionCode: "RAIN" } };
        for (const [index, settings] of [{ DataSets: [] }, { Weather: { Provider: "WeatherKit" } }].entries()) {
            replayGlobals({
                url: "https://weatherkit.apple.com/api/v3/weather/zh-Hans/22.54/114.06?country=CN&dataSets=currentWeather",
                body: new Uint8Array(),
                withProviders: shouldReplace,
            });
            globalThis.$argument = { LogLevel: "OFF", DataSets: ["currentWeather"], Weather: { Provider: "ColorfulClouds" } };
            if (storage) globalThis.$argument.Storage = storage;
            globalThis.$persistentStore.read = key => (key === "iRingo" ? JSON.stringify({ WeatherKit: { Settings: settings }, TVKit: { Settings: { DataSets: [] } } }) : null);
            globalThis.$response = { status: 200, headers: { "Content-Type": "application/json" }, body: JSON.stringify(original) };
            const output = await new Promise((resolve, reject) => {
                globalThis.$done = resolve;
                import(`${responseBundle.href}?replay=panel-${storage}-${index}`).catch(reject);
            });
            const { currentWeather } = JSON.parse(output.body);
            assert.equal(currentWeather.temperature, shouldReplace ? 27 : 20);
            assert.equal(currentWeather.metadata.providerName, shouldReplace ? "彩云天气" : "Apple");
        }
    });
}
