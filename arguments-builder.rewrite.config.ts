import { defineConfig } from "@nsnanocat/arguments-builder";
import { endpoint } from "./arguments-builder.full.config.ts";

export default defineConfig({
    args: [endpoint],
    output: {
        // 1.8.7 的 build 总会写入 BoxJs 文件，纯重写模块无需发布设置。
        boxjsSettings: { path: "/dev/null" },
        surge: {
            path: "./dist/iRingo.WeatherKit.Rewrite.sgmodule",
            template: "./template/surge.rewrite.handlebars",
            transformEgern: {
                enable: true,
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
