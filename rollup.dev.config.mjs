import path from "node:path";
import alias from "@rollup/plugin-alias";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import pkg from "./package.json" with { type: "json" };
import { configAsset } from "./rollup.config.mjs";

export default [
    ...["request", "response"].map(name => ({
        input: `./src/${name}.dev.js`,
        output: {
            file: `./dist/${name}.dev.bundle.js`,
            format: "es",
            banner: chunk => `console.log('Date: ${new Date().toLocaleString("zh-CN", { timeZone: "PRC" })}');\nconsole.log('Version: ${process.env.BUILD_VERSION || pkg.version || "dev"}');\nconsole.log('${chunk.fileName}');\nconsole.log('${pkg.displayName} β');\n/* ${pkg.homepage} */`,
        },
        plugins: [alias({ entries: [{ find: "@nsringo/weatherkit", replacement: path.resolve(import.meta.dirname, "node_modules/@nsringo/weatherkit/dist/index.js") }] }), nodeResolve()],
    })),
    { input: "config", output: { file: "./dist/config.dev.bundle.js", format: "es" }, plugins: [configAsset(".dev")] },
];
