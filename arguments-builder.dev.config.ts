import { type ArgumentItem, defineConfig } from "@nsnanocat/arguments-builder";
import { airQualityFull, api, calculateFull, dataSetsFull, logLevel, nextHour, storage, weatherAlerts, weatherFull } from "./arguments-builder.full.config.ts";

const devArgs: ArgumentItem[] = [...dataSetsFull, ...weatherFull, ...weatherAlerts, ...nextHour, ...airQualityFull, ...calculateFull, ...api, ...storage, ...logLevel];

export default defineConfig({
    output: {
        dts: { isExported: true, path: "./src/types.d.ts" },
        surge: {
            path: "./dist/iRingo.WeatherKit.dev.sgmodule",
            template: "./template/surge.dev.handlebars",
            transformEgern: { enable: true, path: "./dist/iRingo.WeatherKit.dev.yaml" },
        },
        loon: {
            path: "./dist/iRingo.WeatherKit.dev.lpx",
            template: "./template/loon.dev.handlebars",
        },
        customItems: [
            { path: "./dist/iRingo.WeatherKit.dev.srmodule", template: "./template/shadowrocket.dev.handlebars" },
            {
                path: "./dist/iRingo.WeatherKit.dev.snippet",
                template: "./template/quantumultx.dev.handlebars",
            },
            {
                path: "./dist/iRingo.WeatherKit.dev.stoverride",
                template: "./template/stash.dev.handlebars",
            },
        ],
        boxjsSettings: {
            path: "./dist/iRingo.WeatherKit.PreferencePanes.json",
            scope: "@iRingo.WeatherKit.Settings",
        },
    },
    args: devArgs,
});
