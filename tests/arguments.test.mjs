import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ArgumentsBuilder } from "@nsnanocat/arguments-builder";
import dev from "../arguments-builder.dev.config.ts";
import full from "../arguments-builder.full.config.ts";
import release from "../arguments-builder.release.config.ts";
import database from "../src/function/database.mjs";

const products = ["airQuality", "currentWeather", "forecastDaily", "forecastHourly", "forecastNextHour", "weatherAlerts"];

test("release exposes only processed products while dev and BoxJs retain the full data sets", () => {
    assert.deepEqual(database.WeatherKit.Settings.DataSets, products);
    for (const config of [release, full, dev]) {
        const fields = Object.fromEntries(config.args.map(field => [field.key, field]));
        const expected = config === release ? products : [...products.slice(0, 5), "news", "weatherAlerts", "weatherChange", "trendComparison", "locationInfo"];
        assert.deepEqual(fields.DataSets.defaultValue, expected);
        assert.deepEqual(
            fields.DataSets.options.map(item => item.key),
            expected,
        );
        assert.equal(fields["WeatherAlerts.Provider"].defaultValue, "QWeatherWeb");
        assert.deepEqual(
            fields["WeatherAlerts.Provider"].options.map(item => item.key),
            ["WeatherKit", "QWeatherWeb", "QWeather", "ColorfulClouds"],
        );
        assert.equal(fields.Storage.defaultValue, "PersistentStore");
        assert.deepEqual(
            fields.Storage.options.map(item => item.key),
            ["Argument", "PersistentStore", "database"],
        );
    }
});

test("BoxJs and declarations match the full settings without exposing Storage in BoxJs", async () => {
    const builder = new ArgumentsBuilder(full);
    const settings = JSON.parse(await readFile("template/boxjs.settings.json", "utf8"));
    assert.deepEqual(settings, JSON.parse(JSON.stringify(builder.buildBoxJsSettings("@iRingo.WeatherKit.Settings"))));
    assert.equal(new Set(settings.map(field => field.id)).size, 21);
    assert.equal(
        settings.some(field => field.id.endsWith(".Storage")),
        false,
    );
    const replace = settings.find(field => field.id === "@iRingo.WeatherKit.Settings.Weather.Replace");
    assert.equal(replace.type, "text");
    assert.equal(replace.val, "CN");
    assert.equal(
        settings.some(field => field.type === "text" && Array.isArray(field.val)),
        false,
    );
    assert.equal(await readFile("src/types.d.ts", "utf8"), builder.buildDtsArguments({ isExported: true }));
});
