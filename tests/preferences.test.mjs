import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const dev = process.env.CHANNEL === "dev";
const suffix = dev ? ".dev" : "";
const version = dev ? `dev.${execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim()}` : process.env.BUILD_VERSION || "0.0.0-local";

test("WeatherKit HEAD reports the build and GET returns the channel panel", async () => {
    const body = await readFile(`dist/iRingo.WeatherKit${suffix}.PreferencePanes.json`, "utf8");
    const panel = JSON.parse(body);
    assert.equal(panel.id, "iRingo.WeatherKit");
    assert.deepEqual(panel.keys, ["@iRingo.WeatherKit.Settings", "@iRingo.WeatherKit.Caches"]);
    assert.equal(panel.name, dev ? " iRingo: 🌤 WeatherKit β" : " iRingo: 🌤 WeatherKit");
    assert.equal(panel.repo, dev ? "https://github.com/NSRingo/WeatherKit/tree/dev" : "https://github.com/NSRingo/WeatherKit");
    const keys = ["DataSets", "Weather.Provider", "WeatherAlerts.Provider", "NextHour.Provider", "AirQuality.Current.Pollutants.Provider", "AirQuality.Calculate.Algorithm", "API.ColorfulClouds.Token", "API.QWeather.Host", "API.QWeather.Token", "API.WAQI.Token", "LogLevel"];
    if (dev) {
        keys.push(
            "Weather.Replace",
            "AirQuality.Current.Pollutants.Units.Replace",
            "AirQuality.Current.Pollutants.Units.Mode",
            "AirQuality.Current.Index.Replace",
            "AirQuality.Current.Index.Provider",
            "AirQuality.Current.Index.ForceCNPrimaryPollutants",
            "AirQuality.Comparison.ReplaceWhenCurrentChange",
            "AirQuality.Comparison.Yesterday.PollutantsProvider",
            "AirQuality.Comparison.Yesterday.IndexProvider",
            "AirQuality.Calculate.AllowOverRange",
        );
    }
    assert.deepEqual(panel.settings.map(field => field.id).sort(), keys.map(key => `@iRingo.WeatherKit.Settings.${key}`).sort());
    const datasets = panel.settings.find(field => field.id === "@iRingo.WeatherKit.Settings.DataSets");
    const expected = ["airQuality", "currentWeather", "forecastDaily", "forecastHourly", "forecastNextHour", "weatherAlerts"];
    if (dev) expected.push("news", "weatherChange", "trendComparison", "locationInfo");
    assert.deepEqual(datasets.items.map(item => item.key).sort(), expected.sort());
    assert.deepEqual(datasets.val.sort(), expected);
    const script = await readFile(`dist/config${suffix}.bundle.js`, "utf8");
    for (const method of ["HEAD", "GET"]) {
        for (const quantumult of [true, false]) {
            let result;
            vm.runInNewContext(script, {
                $request: { method },
                ...(quantumult ? { $task: {} } : {}),
                $done(value) {
                    result = quantumult ? value : value.response;
                },
            });
            assert.equal(result.status, quantumult ? "HTTP/1.1 200 OK" : 200);
            assert.equal(result.headers["X-PreferencePanes-Version"], version);
            assert.equal(result.headers["Cache-Control"], "no-store");
            assert.equal(result.headers["Content-Type"], "application/json; charset=utf-8");
            assert.equal(result.body, method === "HEAD" ? "" : body);
        }
    }
});
