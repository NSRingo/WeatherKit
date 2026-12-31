import { type ArgumentItem, defineConfig } from "@nsnanocat/arguments-builder";
import { airQuality, api, calculate, dataSets, logLevel, nextHour, storage, weather, weatherAlerts } from "./arguments-builder.full.config.ts";

const releaseArgs: ArgumentItem[] = [...dataSets, ...weather, ...weatherAlerts, ...nextHour, ...airQuality, ...calculate, ...api, ...storage, ...logLevel];

export default defineConfig({
    output: {
        surge: {
            path: "./dist/iRingo.WeatherKit.sgmodule",
            transformEgern: {
                path: "./dist/iRingo.WeatherKit.yaml",
            },
        },
        loon: {
            path: "./dist/iRingo.WeatherKit.lpx",
        },
        customItems: [
            { path: "./dist/iRingo.WeatherKit.srmodule", template: "./template/shadowrocket.handlebars" },
            { path: "./dist/iRingo.WeatherKit.snippet", template: "./template/quantumultx.handlebars" },
            { path: "./dist/iRingo.WeatherKit.stoverride", template: "./template/stash.handlebars" },
        ],
        preferencePanes: [{ path: "./dist/iRingo.WeatherKit.PreferencePanes.json", scope: "@iRingo.WeatherKit.Settings" }],
        boxjs: {
            path: "./dist/boxjs.settings.json",
            scope: "@iRingo.WeatherKit.Settings",
        },
    },
    args: releaseArgs,
});
