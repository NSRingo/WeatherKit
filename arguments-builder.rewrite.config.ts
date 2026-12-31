import { defineConfig } from "@nsnanocat/arguments-builder";
import { endpoint } from "./arguments-builder.full.config.ts";

export default defineConfig({
    args: [endpoint],
    output: {
        surge: {
            path: "./dist/iRingo.WeatherKit.Rewrite.sgmodule",
            template: "./template/surge.rewrite.handlebars",
            transformEgern: {
                path: "./dist/iRingo.WeatherKit.Rewrite.yaml",
            },
        },
        loon: {
            path: "./dist/iRingo.WeatherKit.Rewrite.lpx",
            template: "./template/loon.rewrite.handlebars",
        },
        customItems: [
            {
                path: "./dist/iRingo.WeatherKit.Rewrite.srmodule",
                template: "./template/shadowrocket.rewrite.handlebars",
            },
            {
                path: "./dist/iRingo.WeatherKit.Rewrite.stoverride",
                template: "./template/stash.rewrite.handlebars",
            },
        ],
    },
});
