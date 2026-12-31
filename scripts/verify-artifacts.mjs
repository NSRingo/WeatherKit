import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

const channel = process.argv[2];
assert.ok(["dev", "release"].includes(channel), "Usage: npm run verify:artifacts -- dev|release");
const dev = channel === "dev";
const suffix = dev ? ".dev" : "";
const version = dev ? `dev.${execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim()}` : process.env.BUILD_VERSION || "0.0.0-local";
const base = dev ? "https://gist.githubusercontent.com/VirgilClyne/862db28df04be7523476d10b61b128f2/raw/" : `https://github.com/NSRingo/WeatherKit/releases/download/v${version}/`;
const modules = ["sgmodule", "lpx", "srmodule", "snippet", "stoverride", "yaml"];
const bundles = ["request", "response", "config"].map(name => `${name}${suffix}.bundle.js`);
const panel = "iRingo.WeatherKit.PreferencePanes.json";
const rewrites = dev ? [] : ["sgmodule", "lpx", "srmodule", "stoverride", "yaml"].map(ext => `iRingo.WeatherKit.Rewrite.${ext}`);
const expected = [...modules.map(ext => `iRingo.WeatherKit${suffix}.${ext}`), ...bundles, ...rewrites, panel];
if (!dev) expected.push("boxjs.settings.json");
assert.deepEqual(readdirSync("dist").sort(), expected.sort());
const body = readFileSync(`dist/${panel}`);
if (!dev) assert.deepEqual(readFileSync("dist/boxjs.settings.json"), body, "BoxJs and PreferencePanes must be byte-identical");
const fields = JSON.parse(body);
assert.equal(fields.length, dev ? 21 : 11, panel);
assert.ok(
    fields.every(field => field.id.startsWith("@iRingo.WeatherKit.Settings.") && !field.id.endsWith(".Storage")),
    panel,
);
assert.equal(fields.find(field => field.id === "@iRingo.WeatherKit.Settings.DataSets").items.length, dev ? 10 : 6, panel);

for (const bundle of bundles) {
    const source = readFileSync(`dist/${bundle}`, "utf8");
    assert.ok(source.includes(version), bundle);
    assert.doesNotMatch(source, /^import\s/m, bundle);
    if (!bundle.startsWith("config")) assert.doesNotMatch(source, /X-PreferencePanes-Version/, bundle);
}

for (const ext of modules) {
    const name = `iRingo.WeatherKit${suffix}.${ext}`;
    const source = readFileSync(`dist/${name}`, "utf8");
    assert.ok(source.split("\n")[0].includes(" iRingo: 🌤 WeatherKit"), name);
    assert.equal(source.split("\n")[0].includes(" β"), dev, name);
    const config = ["stoverride", "srmodule"].includes(ext) ? bundles[2] : panel;
    for (const asset of [bundles[0], bundles[1], config]) assert.ok(source.includes(base + asset), `${name}: ${asset}`);
    assert.doesNotMatch(source, /(?<!\{)\{\{(?!\{)|undefined|boxjs\.com|\/preferences\/\.beta|NSRingo\/TVKit/i, name);
    assert.ok(source.includes("https://nsringo.github.io/preferences/"), name);
    assert.ok(source.includes("https://github.com/NSNanoCat/PreferencePanes/releases/latest/download/api.js"), name);
    assert.match(source, /(?:hostname = .*|^\s*-\s*["']?)nsringo\.github\.io/m, name);
    if (config === panel) {
        const header = source.split("\n").find(line => line.includes("X-PreferencePanes-Version"));
        assert.ok(header?.includes(version), name);
    }
    if (ext === "sgmodule") assert.match(source, /Storage:"PersistentStore"/);
    if (ext === "lpx") assert.match(source, /Storage = select,"PersistentStore"/);
    if (ext === "yaml") assert.match(source, /Storage: PersistentStore/);
    const rules = source.replaceAll("\\/", "/");
    for (const route of ["api/v1/airQualityScale/", "api/v2/weather/", "api/v3/weather/", "api/v1/weatherAlerts"]) assert.ok(rules.includes(route), `${name}: ${route}`);
    const lines = source.split("\n").filter(line => line.includes(String.raw`nsringo\.github\.io\/api\/`));
    assert.equal(lines.length, 2, name);
    for (const route of ["WeatherKit", "(?:get|set|delete)"]) {
        const pattern = String.raw`^https:\/\/nsringo\.github\.io\/api\/${route}(?:\?.*)?$`;
        const line = lines.filter(line => line.includes(pattern));
        assert.equal(line.length, 1, name);
        const regex = new RegExp(pattern);
        for (const endpoint of ["WeatherKit", "get", "set", "delete", "TVKit", "WeatherKit/", "get/"]) {
            const matches = route === "WeatherKit" ? endpoint === route : ["get", "set", "delete"].includes(endpoint);
            assert.equal(regex.test(`https://nsringo.github.io/api/${endpoint}?version=1`), matches, name);
        }
        for (const [url] of source.matchAll(/https:\/\/[^\s"',)]+/g)) assert.equal(regex.test(url), false, url);
    }
    const storage = lines.find(line => line.includes("get|set|delete"));
    if (ext === "snippet") assert.match(storage, /url script-analyze-echo-response/);
    else if (ext === "stoverride") assert.match(source, /name: PreferencePanes\.API\n\s+type: request\n\s+require-body: true/);
    else if (ext === "yaml") assert.match(source, /name: PreferencePanes\.API\n(?:.*\n){3}\s+body_required: true/);
    else assert.match(storage, /requires-body=1/);
}

for (const file of rewrites) {
    const normalize = source => source.replace(/^(?:#!date|date:).*\n/gm, "");
    const source = readFileSync(`dist/${file}`, "utf8");
    assert.doesNotMatch(source, /openUrl|open_url|PreferencePanes/);
    assert.equal(normalize(source), normalize(readFileSync(`modules/${file}`, "utf8")), file);
}
console.log(`Verified ${expected.length} ${channel} artifacts (${version})`);
