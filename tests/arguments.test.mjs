import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ArgumentsBuilder } from "@nsnanocat/arguments-builder";
import dev from "../arguments-builder.dev.config.ts";
import release from "../arguments-builder.release.config.ts";
import database from "../src/function/database.mjs";

const products = ["airQuality", "currentWeather", "forecastDaily", "forecastHourly", "forecastNextHour", "weatherAlerts"];

test("release exposes only processed products while dev retains the full data sets", () => {
    assert.deepEqual(database.WeatherKit.Settings.DataSets, products);
    for (const config of [release, dev]) {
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

test("the generated panel matches its channel's BoxJs settings and omits Storage", async () => {
    const config = process.env.CHANNEL === "dev" ? dev : release;
    const settings = new ArgumentsBuilder(config).buildBoxJsSettings("@iRingo.WeatherKit.Settings");
    assert.equal(await readFile("dist/iRingo.WeatherKit.PreferencePanes.json", "utf8"), JSON.stringify(settings));
    assert.ok(settings.every(field => !field.id.endsWith(".Storage")));
    assert.ok(settings.every(field => field.type !== "text" || !Array.isArray(field.val)));
});

test("dev includes Weather.Replace and generates the complete type declarations", async () => {
    const builder = new ArgumentsBuilder(dev);
    const replace = builder.buildBoxJsSettings().find(field => field.id === "Weather.Replace");
    assert.equal(replace.type, "text");
    assert.equal(replace.val, "CN");
    assert.equal(await readFile("src/types.d.ts", "utf8"), builder.buildDtsArguments({ isExported: true }));
});
