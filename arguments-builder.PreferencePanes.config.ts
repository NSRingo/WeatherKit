import { defineConfig } from "@nsnanocat/arguments-builder";
import dev from "./arguments-builder.dev.config.ts";
import release from "./arguments-builder.release.config.ts";

export const panels = [{ id: "iRingo.WeatherKit", scope: "@iRingo.WeatherKit.Settings", args: release.args }];

export const devPanels = [{ id: "iRingo.WeatherKit", scope: "@iRingo.WeatherKit.Settings", args: dev.args }];

export default defineConfig({ args: panels[0].args });
